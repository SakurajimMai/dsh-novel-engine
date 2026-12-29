"""Pure record and approval policy."""
import math
import re


def check_secrets(value, code="SECRET"):
    if isinstance(value, dict):
        for field, item in value.items():
            name = re.sub(r"[^a-z0-9]", "", field.casefold())
            check(not name.endswith(("apikey", "password", "token", "secret", "privatekey",
                                     "authorization", "credentials", "accesskey")), code)
            check_secrets(field, code)
            check_secrets(item, code)
    elif isinstance(value, list):
        for item in value:
            check_secrets(item, code)
    elif isinstance(value, str):
        check(not re.search(r"""(?ix)sk-[\w-]{8,}|bearer\s+\S+|private\s+key|
              (?:token|password|api[ _-]?key|secret|密钥|密码)["']?\s*[:=：]""", value), code)
MEMORY = {"summary", "event", "fact", "state", "thread"}
ROLES = {
    "总编剧": set(), "策划": {"idea", "brief"},
    "世界观": {"rule", "place", "faction", "ability"},
    "人物": {"character", "relation"},
    "规划": {"volume", "outline", "scene", "plan", "beat"},
    "写作": {"chapter"}, "审稿": set(), "记忆管理": MEMORY,
}
TYPES = set.union(*ROLES.values(), {"style", "note"})
PLUGIN_ROLES = {"策划", "世界观", "人物", "规划"}
RESERVED_FIELDS = {
    "id", "type", "text", "delete", "mode", "span", "refs", "source", "quote",
    "locked", "enabled", "resolved", "protected", "order", "volume",
}
FIELD_TYPES = {"string", "integer", "number", "boolean", "array", "object"}
EDIT = ["写作", "审稿", "编辑", "审稿", "记忆管理"]
DUTIES = {
    "总编剧": "只报告目标、视角、禁写项和验收标准。",
    "策划": "提出创意、卖点与核心冲突，标注推测。",
    "世界观": "明确规则、地点、势力、能力边界和代价。",
    "人物": "维护人物档案、关系、动机和认知边界。",
    "规划": "安排卷章、场景、伏笔计划和悬念，计划不得作为事实。",
    "写作": "保留章节标识和顺序，提交候选正文并报告偏离章纲之处。",
    "编辑": "只润色指定片段，不增添事实或道具。",
    "审稿": "只报告问题、证据记录 ID、章节、段落和建议，无依据标待核实。",
    "记忆管理": "从当前正文提取摘要、事件、事实、状态和伏笔，逐条给出来源章和原文，排除推测和计划。",
}


class Fault(Exception):
    pass


def check(ok, code="INVALID", detail=""):
    if not ok:
        raise Fault(code, detail or code)


def string(s):
    return isinstance(s, str) and bool(s.strip())


def links(r):
    return r.get("refs", []) + ([r["source"]] if "source" in r else [])


def check_field_rule(rule, depth=0):
    check(depth <= 8 and isinstance(rule, dict), "TYPE")
    kind = rule.get("type", "string")
    check(kind in FIELD_TYPES, "TYPE")
    if "required" in rule:
        check(type(rule["required"]) is bool, "TYPE")
    if "enum" in rule:
        check(isinstance(rule["enum"], list) and len(rule["enum"]) > 0, "TYPE")
    for key in ("min", "max"):
        if key in rule:
            check(type(rule[key]) in (int, float) and math.isfinite(rule[key]), "TYPE")
    if "min" in rule and "max" in rule:
        check(rule["min"] <= rule["max"], "TYPE")
    for key in ("minLength", "maxLength", "minItems", "maxItems"):
        if key in rule:
            check(type(rule[key]) is int and rule[key] >= 0, "TYPE")
    if "minLength" in rule and "maxLength" in rule:
        check(rule["minLength"] <= rule["maxLength"], "TYPE")
    if "minItems" in rule and "maxItems" in rule:
        check(rule["minItems"] <= rule["maxItems"], "TYPE")
    if "items" in rule:
        check(kind == "array", "TYPE")
        check_field_rule(rule["items"], depth + 1)


def register_type_plugins(specs):
    plugins, errors = {}, []
    if specs is None:
        return plugins, errors
    if not isinstance(specs, list):
        return plugins, [{"type": None, "code": "TYPE", "reason": "typePlugins"}]
    for spec in specs:
        try:
            check(isinstance(spec, dict), "TYPE")
            name = spec.get("type")
            check(string(name), "TYPE")
            check(name not in TYPES and name not in plugins, "TYPE")
            enabled = spec.get("enabled", True)
            check(type(enabled) is bool, "TYPE")
            roles = spec.get("roles", [])
            check(isinstance(roles, list) and all(string(role) for role in roles), "DENIED")
            check(set(roles) <= PLUGIN_ROLES, "DENIED")
            fields = spec.get("fields", {})
            check(isinstance(fields, dict), "TYPE")
            for field, rule in fields.items():
                check(string(field) and field not in RESERVED_FIELDS, "TYPE")
                check_field_rule(rule)
            plugins[name] = dict(type=name, enabled=enabled, roles=tuple(roles), fields=fields)
        except Fault as error:
            errors.append(dict(
                type=spec.get("type") if isinstance(spec, dict) and isinstance(spec.get("type"), str) else None,
                code=error.args[0], reason=error.args[1],
            ))
    return plugins, errors


def register_global_styles(specs):
    styles, errors = {}, []
    if specs is None:
        return styles, errors
    if not isinstance(specs, list):
        return styles, [{"id": None, "code": "STYLE", "reason": "globalStyles"}]
    for spec in specs:
        try:
            check(isinstance(spec, dict), "STYLE")
            raw_id = spec.get("id")
            check(string(raw_id) and "global:" + raw_id not in styles, "STYLE")
            check(spec.get("type") in ("style", "rule"), "STYLE")
            check(string(spec.get("text")), "STYLE")
            check("source" not in spec, "STYLE")
            if "enabled" in spec:
                check(type(spec["enabled"]) is bool, "STYLE")
            if "ban" in spec:
                check(isinstance(spec["ban"], list)
                      and all(string(item) for item in spec["ban"]), "STYLE")
            if "preferences" in spec:
                check(isinstance(spec["preferences"], dict), "STYLE")
            if "contradictions" in spec:
                check(isinstance(spec["contradictions"], list)
                      and all(string(item) for item in spec["contradictions"]), "STYLE")
            if "scene" in spec:
                check(isinstance(spec["scene"], str), "STYLE")
            if "version" in spec:
                check(type(spec["version"]) in (int, str), "STYLE")
            record = dict(spec)
            record["id"] = "global:" + raw_id
            record["scope"] = "global"
            styles[record["id"]] = record
        except Fault as error:
            errors.append(dict(
                id=spec.get("id") if isinstance(spec, dict) else None,
                code=error.args[0], reason=error.args[1],
            ))
    return styles, errors


PLUGIN_KINDS = {"reviewer", "searcher", "exporter"}
PLUGIN_CAPABILITIES = {"read:official"}


def register_plugins(specs):
    plugins, errors = {}, []
    if specs is None:
        return plugins, errors
    if not isinstance(specs, list):
        return plugins, [{"id": None, "code": "PLUGIN", "reason": "plugins"}]
    for spec in specs:
        try:
            check(isinstance(spec, dict), "PLUGIN")
            plugin_id = spec.get("id")
            check(string(plugin_id) and plugin_id not in plugins, "PLUGIN")
            check(string(spec.get("version")), "PLUGIN")
            check(spec.get("kind") in PLUGIN_KINDS, "PLUGIN")
            command = spec.get("command")
            check(isinstance(command, list) and command
                  and all(string(part) for part in command), "PLUGIN")
            capabilities = spec.get("capabilities", [])
            check(isinstance(capabilities, list)
                  and all(string(capability) for capability in capabilities), "PLUGIN")
            check(set(capabilities) <= PLUGIN_CAPABILITIES, "DENIED")
            books = spec.get("books", [])
            check(isinstance(books, list) and all(string(book) for book in books), "PLUGIN")
            timeout = spec.get("timeout", 5)
            check(type(timeout) in (int, float) and 0 < timeout <= 30, "PLUGIN")
            plugins[plugin_id] = dict(
                id=plugin_id, version=spec["version"], kind=spec["kind"],
                command=list(command), capabilities=list(dict.fromkeys(capabilities)),
                books=list(books), timeout=timeout,
            )
        except Fault as error:
            errors.append(dict(
                id=spec.get("id") if isinstance(spec, dict) else None,
                code=error.args[0], reason=error.args[1],
            ))
    return plugins, errors


def check_field_value(value, rule, name):
    kind = rule.get("type", "string")
    if kind == "string":
        check(isinstance(value, str), "FIELD", name)
        if "minLength" in rule:
            check(len(value) >= rule["minLength"], "FIELD", name)
        if "maxLength" in rule:
            check(len(value) <= rule["maxLength"], "FIELD", name)
    elif kind == "integer":
        check(type(value) is int, "FIELD", name)
    elif kind == "number":
        check(type(value) in (int, float) and math.isfinite(value), "FIELD", name)
    elif kind == "boolean":
        check(type(value) is bool, "FIELD", name)
    elif kind == "array":
        check(isinstance(value, list), "FIELD", name)
        if "minItems" in rule:
            check(len(value) >= rule["minItems"], "FIELD", name)
        if "maxItems" in rule:
            check(len(value) <= rule["maxItems"], "FIELD", name)
        if "items" in rule:
            for item in value:
                check_field_value(item, rule["items"], name)
    elif kind == "object":
        check(isinstance(value, dict), "FIELD", name)
    if kind in ("integer", "number"):
        if "min" in rule:
            check(value >= rule["min"], "FIELD", name)
        if "max" in rule:
            check(value <= rule["max"], "FIELD", name)
    if "enum" in rule:
        check(any(type(value) is type(item) and value == item for item in rule["enum"]), "FIELD", name)


def check_type_fields(record, spec):
    for name, rule in spec.get("fields", {}).items():
        if name not in record:
            check(not rule.get("required", False), "FIELD", name)
            continue
        check_field_value(record[name], rule, name)


def validate(rows, history, plugins=None):
    registered = plugins or {}
    orders = set()
    for key, r in rows.items():
        kind = r["type"]
        check(not {"delete", "mode", "span"} & r.keys())
        check(isinstance(r.get("preferences", {}), dict))
        check(isinstance(r.get("title", ""), str))
        if "scene" in r:
            check(isinstance(r["scene"], str), "INVALID")
        if "secret" in r:
            check(type(r["secret"]) is bool, "INVALID")
        if "reveal" in r:
            check(string(r["reveal"]), "INVALID")
        if "known_by" in r:
            check(isinstance(r["known_by"], list)
                  and all(string(item) for item in r["known_by"]), "INVALID")
        if "known_from" in r:
            check(string(r["known_from"]), "INVALID")
        check(isinstance(r.get("contradictions", []), list)
              and all(map(string, r.get("contradictions", []))))
        if kind in ("rule", "style"):
            check(isinstance(r.get("ban", []), list) and all(map(string, r.get("ban", []))))
            check(isinstance(r.get("preferences", {}), dict))
        if kind == "style" and "source" in r:
            check(rows.get(r["source"], {}).get("type") == "chapter", "DEPENDENCY", key)
        if kind == "beat":
            for field in ("setup", "goal", "actual"):
                if field in r:
                    check(r[field] in links(r) and rows[r[field]]["type"] == "chapter", "DEPENDENCY", key)
        check(string(key) and r["id"] == key
              and (kind in TYPES or history.get(key) == kind or kind in registered), "INVALID")
        check(not key.startswith("global:"), "RESERVED_ID", key)
        check(history.get(key, kind) == kind, "TYPE")
        check(string(r["text"]) and isinstance(r.get("refs", []), list))
        for ref in links(r):
            check(ref in rows, "DEPENDENCY", key)
        if kind == "relation":
            check(len(set(r["refs"])) == 2 and len(r["refs"]) == 2 and
                  all(rows[i]["type"] == "character" for i in r["refs"]))
        if kind in ("chapter", "outline", "volume"):
            slot = (kind, r.get("volume", 1), r["order"])
            check(all(type(n) is int and n > 0 for n in slot[1:]) and slot not in orders, "ORDER")
            orders.add(slot)
        if kind in MEMORY:
            check(not any(r.get(flag) is True for flag in ("plan", "suggestion", "review")),
                  "EVIDENCE", key)
            chapter = rows[r["source"]]
            check(chapter["type"] == "chapter" and string(r["quote"])
                  and r["quote"] in chapter["text"], "EVIDENCE", key)
        for flag in ("locked", "enabled", "resolved"):
            check(type(r.get(flag, False)) is bool)
        for start, end in r.get("protected", []):
            check(0 <= start < end <= len(r["text"]))
        if kind in registered:
            check_type_fields(r, registered[kind])


def diff(old, new):
    return [{"id": k, "before": old.get(k), "after": new.get(k),
             "memory": (old.get(k) or new[k])["type"] in MEMORY}
            for k in sorted(old.keys() | new.keys()) if old.get(k) != new.get(k)]


def change(old, patches, history, role=None, target=None, plugins=None):
    registered = plugins or {}
    rows, seen = old.copy(), set()
    if role == "编辑":
        allowed = {"chapter"}
    elif role is None:
        allowed = TYPES | {name for name, spec in registered.items() if spec.get("enabled", True)}
    else:
        allowed = set(ROLES.get(role, TYPES))
        for name, spec in registered.items():
            if spec.get("enabled", True) and role in spec.get("roles", ()):
                allowed.add(name)
    for patch in patches:
        key = patch["id"]
        check(key not in seen, "DUPLICATE")
        seen.add(key)
        prev = old.get(key, {})
        r = prev | patch
        if r.get("type") in ("idea", "brief") and "text" not in r:
            fields = ("genre", "audience", "length", "pov", "ban")
            r["text"] = "\n".join(f"{f}={r[f]}" for f in fields
                                  if r.get(f) and str(r[f]).strip())
        kind = r["type"]
        check(not prev or kind == prev["type"], "TYPE")
        check(kind in allowed, "DENIED")
        if role:
            check(not {"delete", "locked", "protected"} & patch.keys(), "DENIED")
            if kind == "chapter":
                check(key == target and (not prev or prev["order"] == r["order"]
                      and prev.get("volume", 1) == r.get("volume", 1)), "DENIED")
            if kind in MEMORY:
                check(r["source"] == target, "EVIDENCE")
            if kind in ("idea", "brief"):
                r["suggestion"] = True
        if prev.get("locked"):
            check(not role and r == prev | {"locked": False}, "LOCKED")
        if "delete" in r:
            check(not prev.get("protected"), "LOCKED")
            check(r["delete"] is True)
            check(prev and prev["type"] == kind)
            del rows[key]
            continue
        mode = r.pop("mode", "replace")
        if role == "写作" and prev:
            check(patch.keys() <= {"id", "type", "text", "mode", "span", "order", "volume"}, "DENIED")
            check(prev.get("volume", 1) == r.get("volume", 1), "ORDER")
        if role == "编辑":
            check(mode == "range" and patch.keys() <= {"id", "text", "mode", "span"}, "DENIED")
        if mode != "replace":
            check(isinstance(patch.get("text"), str))
            if mode == "append":
                check(string(patch["text"]))
            else:
                check(patch["text"] == "" or string(patch["text"]))
            text = prev["text"]
            a, b = (len(text), len(text)) if mode == "append" else r.pop("span")
            check(mode in ("append", "range") and type(a) is type(b) is int and 0 <= a <= b <= len(text))
            r["text"] = text[:a] + patch["text"] + text[b:]
        if prev.get("protected"):
            check(all(prev["text"][a:b] == r["text"][a:b] for a, b in prev["protected"]), "LOCKED")
        rows[key] = r
    removed = old.keys() - rows.keys()
    impacted = sorted(k for k, r in rows.items() if removed.intersection(links(r)))
    check(not impacted, "DEPENDENCY", ", ".join(impacted))
    validate(rows, history, registered)
    return rows


def style_issues(text, rules, key):
    issues = []
    prefs, owners = {}, {}
    for rule in rules:
        for field, value in rule.get("preferences", {}).items():
            if field in prefs and prefs[field] != value:
                issues.append(dict(chapter=key, conflict=field, rule=rule["id"],
                                   previous=owners[field]))
            prefs[field] = value
            owners[field] = rule["id"]
        for n, line in enumerate(text.splitlines(), 1):
            for word in rule.get("contradictions", []) + (
                    rule.get("ban", []) if rule["type"] in ("style", "rule") else []):
                if word in line:
                    issues.append(dict(chapter=key, paragraph=n, sentence=line,
                                       fragment=word, rule=rule["id"], advice=rule["text"]))
    return issues


def review(rows, target=None, official=None, extra_rules=None):
    official = rows if official is None else official
    issues, rules = [], []
    for r in rows.values():
        if r["type"] in ("style", "rule", "event", "state", "thread", "fact", "character") and r.get("enabled", True):
            rules.append(r)
    for r in extra_rules or []:
        if (r.get("enabled", True) and r.get("type") in ("style", "rule")
                and all(r is not existing for existing in rules)):
            rules.append(r)
    extra_by_id = {r["id"]: r for r in extra_rules or []}
    for key, chapter in rows.items():
        if chapter["type"] != "chapter" or target and key != target:
            continue
        active = [r for r in rules
                  if (r["type"] != "style" or r.get("source", key) == key)
                  and ("scene" not in r or r.get("scene") == chapter.get("scene"))]
        issues.extend(style_issues(chapter["text"], active, key))
    for issue in issues:
        ids = [issue["rule"]]
        if "previous" in issue:
            ids.append(issue["previous"])
        issue["sources"] = [
            i for i in ids
            if (i in extra_by_id and (i not in rows or rows.get(i) is extra_by_id[i]))
            or (i in rows and official.get(i) == rows[i])
        ]
        issue["verified"] = len(issue["sources"]) == len(ids)
        issue["assessment"] = "有正式依据" if issue["verified"] else "待核实"
    return issues
