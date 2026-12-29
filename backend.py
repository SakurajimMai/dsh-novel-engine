"""Trusted local composition root. No network transport."""
import json
import os
import sqlite3
import subprocess
import sys
import tempfile
from contextlib import closing, contextmanager
from pathlib import Path

from application import Engine, Model, decode_json, digest, encode, snapshot, uid
from domain import (
    DUTIES, ROLES, Fault, check, check_secrets, register_global_styles,
    register_plugins, register_type_plugins, string, validate,
)

SCHEMA = 3
SUPPORTED_SCHEMAS = tuple(range(1, SCHEMA + 1))


def empty_store():
    return dict(schema=SCHEMA, books={}, requests={}, migrations=[], references={})


def validate_store(data):
    check(isinstance(data, dict) and type(data.get("schema")) is int
          and data["schema"] in SUPPORTED_SCHEMAS, "CORRUPT")
    check(isinstance(data.get("books"), dict) and isinstance(data.get("requests"), dict), "CORRUPT")
    if data["schema"] >= 2:
        check(isinstance(data.get("migrations"), list), "CORRUPT")
    if data["schema"] >= 3:
        check(isinstance(data.get("references"), dict), "CORRUPT")
        for reference_id, reference in data["references"].items():
            check(string(reference_id) and reference.get("reference") == reference_id, "CORRUPT")
            check(isinstance(reference.get("owner"), str) and string(reference.get("title")), "CORRUPT")
            check(isinstance(reference.get("chapters"), list) and reference["chapters"], "CORRUPT")
            check(isinstance(reference.get("characters", []), list), "CORRUPT")
            for chapter in reference["chapters"]:
                check(isinstance(chapter, dict) and string(chapter.get("id"))
                      and isinstance(chapter.get("paragraphs"), list)
                      and all(isinstance(p, str) and p for p in chapter["paragraphs"]), "CORRUPT")
    for book_id, book in data["books"].items():
        check(string(book_id) and book.get("id") == book_id, "CORRUPT")
        check(isinstance(book.get("versions"), list) and book["versions"], "CORRUPT")
        for version in book["versions"]:
            check(isinstance(version, dict) and isinstance(version.get("rows"), dict), "CORRUPT")
            validate(version["rows"], book["types"])
            check(snapshot(version["rows"]) == version, "CORRUPT")


def migrate_store(data):
    check(isinstance(data, dict) and type(data.get("schema")) is int
          and data["schema"] in SUPPORTED_SCHEMAS, "SCHEMA")
    migrated = data
    while migrated["schema"] < SCHEMA:
        old = migrated["schema"]
        if old == 1:
            migrated = dict(migrated)
            migrated["migrations"] = list(migrated.get("migrations", [])) + [
                {"from": old, "to": old + 1},
            ]
            migrated["schema"] = old + 1
        elif old == 2:
            migrated = dict(migrated)
            migrated["references"] = dict(migrated.get("references", {}))
            migrated["migrations"] = list(migrated.get("migrations", [])) + [
                {"from": old, "to": old + 1},
            ]
            migrated["schema"] = old + 1
        else:
            check(False, "SCHEMA")
        validate_store(migrated)
    return migrated


class SQLite:
    def __init__(self, path):
        self.path = path
        Path(path).parent.mkdir(mode=0o700, parents=True, exist_ok=True)
        with closing(sqlite3.connect(path)) as conn, conn:
            conn.execute("CREATE TABLE IF NOT EXISTS library(id INTEGER PRIMARY KEY, data TEXT)")
            row = conn.execute("SELECT data FROM library WHERE id=1").fetchone()
            if row is None:
                conn.execute("INSERT INTO library VALUES(1, ?)", (encode(empty_store()),))
                return
            try:
                data = json.loads(row[0])
            except (TypeError, ValueError):
                return
            version = data.get("schema") if isinstance(data, dict) else None
            if type(version) is not int or version not in SUPPORTED_SCHEMAS or version == SCHEMA:
                return
            conn.execute("BEGIN IMMEDIATE")
            row = conn.execute("SELECT data FROM library WHERE id=1").fetchone()
            try:
                data = json.loads(row[0])
            except (TypeError, ValueError):
                return
            version = data.get("schema") if isinstance(data, dict) else None
            if type(version) is not int or version not in SUPPORTED_SCHEMAS or version >= SCHEMA:
                return
            backup = self._next_migration_backup(version)
            self._write_backup(data, backup)
            check(self._read_backup(backup) == data, "CORRUPT")
            migrated = migrate_store(data)
            validate_store(migrated)
            conn.execute("UPDATE library SET data=? WHERE id=1", (encode(migrated),))

    @contextmanager
    def transaction(self, write):
        with closing(sqlite3.connect(self.path)) as conn, conn:
            conn.execute("BEGIN IMMEDIATE" if write else "BEGIN")
            db = json.loads(conn.execute("SELECT data FROM library WHERE id=1").fetchone()[0])
            check(db["schema"] == SCHEMA, "SCHEMA")
            yield db
            if write:
                conn.execute("UPDATE library SET data=? WHERE id=1", (encode(db),))

    def _next_migration_backup(self, version):
        base = Path(f"{self.path}.pre-v{version}.bak")
        dest, suffix = base, 1
        while dest.exists():
            dest = base.with_name(f"{base.name}.{suffix}")
            suffix += 1
        return dest

    @staticmethod
    def _write_backup(data, dest):
        package = encode(dict(data=data, checksum=digest(data)))
        fd = os.open(dest, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        with os.fdopen(fd, "w", encoding="utf8") as f:
            f.write(package)

    @staticmethod
    def _read_backup(dest):
        package = json.loads(Path(dest).read_text(encoding="utf8"))
        check(isinstance(package, dict) and "checksum" in package, "CORRUPT")
        data = package.get("data")
        check(digest(data) == package["checksum"], "CORRUPT")
        validate_store(data)
        return data

    def backup(self, dest):
        with self.transaction(False) as data:
            self._write_backup(data, dest)

    @classmethod
    def restore(cls, src, dest):
        package = json.loads(Path(src).read_text(encoding="utf8"))
        data = package["data"]
        check(digest(data) == package["checksum"], "CORRUPT")
        validate_store(data)
        restored = migrate_store(data)
        validate_store(restored)
        Path(dest).touch(exist_ok=False)
        store = cls(dest)
        with store.transaction(True) as db:
            db.clear()
            db.update(restored)
        return store


def assemble(config, role, tested=None):
    cfg = config.get(role, {})
    prompts = []
    for item in cfg.get("skills", []):
        check(type(item.get("enabled", True)) is bool, "SKILL_PATH")
        if not item.get("enabled", True):
            continue
        check(("file" in item) != ("inline" in item), "SKILL_PATH")
        if "file" in item:
            path = Path(item["file"])
            check(path.is_absolute() and path.name == "SKILL.md" and path.resolve() == path, "SKILL_PATH")
            check(path.is_file(), "SKILL_MISSING", str(path))
            prompts.append(path.read_text(encoding="utf8"))
        else:
            prompts.append(item["inline"])
    for prompt in prompts:
        check(string(prompt), "SKILL_EMPTY")
        check_secrets(prompt, "SKILL_SECRET")
    check(all(string(cfg.get(k, role)) for k in ("name", "model", "duty")))
    model = cfg.get("model", "manual")
    if tested is not None:
        check(isinstance(tested, list) and all(string(item) for item in tested), "MODEL")
        check(model in tested, "MODEL")
    return dict(name=cfg.get("name", role), duty=cfg.get("duty", DUTIES[role]),
                model=model, skills=prompts,
                write=bool(ROLES.get(role, role == "编辑")) and cfg.get("write", True) is True)


def search(index, params):
    return [key for key, text in index.items() if params.get("id", key) == key
            and params.get("keyword", "").casefold() in text]


def run_plugin(plugin, context):
    output_limit = 1024 * 1024

    with tempfile.TemporaryDirectory(prefix="novel-plugin-") as tmp:
        env = {
            "PATH": os.environ.get("PATH", ""),
            "HOME": tmp,
            "PYTHONIOENCODING": "utf-8",
            "PYTHONUTF8": "1",
        }
        try:
            proc = subprocess.run(
                plugin["command"],
                input=encode(context).encode("utf-8"),
                capture_output=True, timeout=plugin["timeout"], env=env, cwd=tmp,
            )
        except subprocess.TimeoutExpired:
            return dict(ok=False, code="PLUGIN_TIMEOUT",
                        detail=f"timed out after {plugin['timeout']}s")
        except OSError as error:
            return dict(ok=False, code="PLUGIN_CRASH", detail=str(error))
        if proc.returncode != 0:
            detail = proc.stderr.decode("utf-8", "replace")[:500]
            return dict(ok=False, code="PLUGIN_CRASH",
                        detail=f"exit code {proc.returncode}: {detail}")
        if len(proc.stdout) > output_limit:
            return dict(ok=False, code="PLUGIN_OUTPUT", detail="output exceeded 1 MiB")
        try:
            output = json.loads(proc.stdout.decode("utf-8"))
        except (ValueError, UnicodeDecodeError):
            return dict(ok=False, code="PLUGIN_CRASH", detail="plugin returned invalid JSON")
        if not isinstance(output, dict):
            return dict(ok=False, code="PLUGIN_OUTPUT",
                        detail="plugin output must be a JSON object")
        return dict(ok=True, output=output)


def engine(path, config=None):
    config = {} if config is None else config
    plugins, errors = register_type_plugins(config.get("typePlugins", []))
    global_styles, style_errors = register_global_styles(config.get("globalStyles", []))
    executable_plugins, plugin_errors = register_plugins(config.get("plugins", []))
    tested = config.get("testedModels")
    app = Engine(SQLite(path), search, lambda b, event:b["audit"].append(event),
                 lambda role:assemble(config, role, tested), plugins, global_styles,
                 executable_plugins, run_plugin)
    app.type_errors = errors
    app.style_errors = style_errors
    app.plugin_errors = plugin_errors
    app.book_staff = lambda book, role: assemble(
        config.get("books", {}).get(book, config), role, tested)
    return app


def default_database():
    location = os.environ.get("NOVEL_DB")
    if location:
        path = Path(location)
        check(path.is_absolute(), "INVALID", "NOVEL_DB must be an absolute path")
        return str(path)
    return str(Path.home() / ".novel-engine" / "novel.sqlite")


def load_config(path=None):
    location = path if path is not None else os.environ.get("NOVEL_CONFIG")
    if not location:
        return {}
    if isinstance(location, dict):
        return location
    config = decode_json(Path(location).read_bytes())
    check(isinstance(config, dict), "INVALID")
    return config


class Harness:
    def __init__(self, app, principal, *, confirm=False, resume=True, model=True):
        self.app, self.principal = app, principal
        self.caps = dict(confirm=confirm, model=model, resume=resume, stream=False)

    def call(self, q):
        out = dict(contract=1, status="ok", version=None, warnings=[], sources=[], next=[])
        try:
            check(isinstance(q, dict) and type(q.get("contract")) is int and q["contract"] == 1, "CONTRACT")
            check(isinstance(q.get("params", {}), dict))
            if q["op"] == "hello":
                out.update(capabilities=self.caps, mode="poll", scope=self.principal[1],
                           degraded=[k for k,v in self.caps.items() if not v])
            else:
                out.update(self.app.execute(self.principal, self.caps, q))
        except Fault as e:
            out.update(status="error", code=e.args[0], reason=e.args[1], retryable=False)
        except sqlite3.Error:
            out.update(status="error", code="STORE", reason="Storage unavailable", retryable=True)
        except (KeyError, ValueError, IndexError, TypeError, AttributeError, OSError, OverflowError):
            out.update(status="error", code="INVALID", reason="Invalid request or configuration", retryable=False)
        return out

    def run_step(self, book, task, models: dict[str, Model]):
        t = self.call(dict(contract=1, op="checkpoint", book=book, params=dict(task=task)))
        if t["status"] != "running":
            return t
        if not self.caps["model"] or not self.caps["resume"] or t["base"] != t["version"]:
            return dict(t, status="error", code="STALE" if t["base"] != t["version"] else "CAPABILITY",
                        reason="Cannot dispatch", retryable=False)
        name = t["assistant"]["model"]
        if name not in models:
            return dict(t, status="error", code="MODEL", reason="Model not registered", retryable=False)
        params = {k:t[k] for k in ("task", "step", "ticket")}
        failure = "model"
        reported_usage = None
        try:
            result = models[name].generate({k:t[k] for k in
                ("assistant","role","goal","target","rows","reports","warnings","defaults",
                  "styles","style_version","mode","span","editable") if k in t})
            if isinstance(result, dict):
                reported_usage = result.get("usage")
                try:
                    encode(reported_usage)
                except (ValueError, TypeError, RecursionError):
                    reported_usage = None
            failure = "invalid"
            check(isinstance(result, dict) and result.keys() <= {"report","changes","usage"}, "MODEL")
            check(string(result.get("report")), "MODEL")
            encode(result)
            params.update(result)
            op = "submit"
        except TimeoutError:
            params.update(reason="timeout")
            op = "retry" if t["attempts"] < 2 else "fail"
        except Exception:
            params.update(reason=failure)
            op = "fail"
        if op in ("fail", "retry") and reported_usage is not None:
            params["usage"] = reported_usage
        request = dict(contract=1, op=op, book=book, base=t["base"], key=uid(), params=params)
        response = self.call(request)
        if (op == "submit" and response.get("status") == "error"
                and response.get("code") not in {
                    "TICKET", "STALE", "PAUSED", "TERMINAL", "STORE",
                    "CAPABILITY", "CONFIRMATION_REQUIRED", "KEY_REUSED", "BUDGET",
                }):
            params = {k: params[k] for k in ("task", "step", "ticket", "usage") if k in params}
            response = self.call(dict(request, op="fail", params=dict(params, reason="invalid")))
        if response.get("status") == "paused" and response.get("failure") in ("model", "invalid"):
            return dict(response, status="error", code="MODEL", retryable=False,
                        reason="Invalid model output" if response["failure"] == "invalid" else "Model failed")
        return response

    def run_task(self, book, task, models: dict[str, Model], max_steps=None):
        result = self.call(dict(contract=1, op="checkpoint", book=book, params=dict(task=task)))
        steps = 0
        while result.get("status") == "running":
            if max_steps is not None and steps >= max_steps:
                break
            previous_target = result.get("target")
            result = self.run_step(book, task, models)
            steps += 1
            if result.get("status") in ("paused", "error", "stale", "cancelled", "pending"):
                break
            if (result.get("stage") == "staged" and result.get("status") == "running"
                    and result.get("target") != previous_target):
                break
        return result


class JsonLines(Harness):
    def line(self, line):
        try:
            q = decode_json(line)
        except (ValueError, RecursionError):
            return encode(dict(contract=1, status="error", code="INVALID",
                               reason="Invalid JSON request", retryable=False,
                               version=None, warnings=[], sources=[], next=[]))
        return encode(self.call(q))


def main():
    os.umask(0o077)
    cfg = load_config(sys.argv[2] if len(sys.argv) > 2 else None)
    app = engine(sys.argv[1] if len(sys.argv) > 1 else default_database(), cfg)
    local = JsonLines(app, (str(os.getuid()), "*", "author"), confirm=True)
    for line in sys.stdin:
        print(local.line(line), flush=True)


if __name__ == "__main__":
    main()
