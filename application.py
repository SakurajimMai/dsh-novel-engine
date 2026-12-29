import hashlib
import json
import re
import secrets
from typing import Protocol

from domain import (
    EDIT, ROLES, change, check, check_secrets, diff, links, review, string, style_issues,
    validate,
)

READ = {"list", "open", "search", "review", "compare", "export", "render", "beats"}
READ.add("research")
READ.add("legacy_preview")
READ.add("style_test")
READ.add("impact")
PRIVATE = {"draft", "drafts", "checkpoint", "tasks", "audit", "usage",
           "interview_context", "interviews", "short_review", "short_export", "plugins"}
DECIDE = {"approve", "reject", "rewrite", "rollback", "import", "rebase"}
RESEARCH_DIMENSIONS = ("character", "pacing", "structure")
LEGACY_TYPES = {"character", "rule", "event", "thread"}
HEADING_RE = re.compile(
    r"^(?:第[0-9一二三四五六七八九十百千零两]+[章节卷回](?:[\s:：].*)?|#{1,3}\s+.+)$"
)


class Repository(Protocol):
    def transaction(self, write): ...


class Model(Protocol):
    def generate(self, context): ...


class Search(Protocol):
    def __call__(self, index, params): ...


class Audit(Protocol):
    def __call__(self, book, event): ...


def encode(data):
    return json.dumps(data, sort_keys=True, ensure_ascii=False, allow_nan=False)


def decode_json(data):
    def unique_fields(pairs):
        fields = dict(pairs)
        if len(fields) != len(pairs):
            raise ValueError("Duplicate field")
        return fields

    value = json.loads(data, object_pairs_hook=unique_fields)
    encode(value).encode("utf-8")
    return value


def digest(data):
    return hashlib.sha256(encode(data).encode()).hexdigest()


def uid():
    return secrets.token_hex(16)


def _paragraphs(text):
    return [line.strip() for line in text.splitlines() if line.strip()]


def _reference_characters(raw):
    if raw is None:
        return []
    check(isinstance(raw, list), "INVALID")
    characters, seen = [], set()
    for entry in raw:
        if isinstance(entry, str):
            name, aliases = entry.strip(), []
        else:
            check(isinstance(entry, dict) and string(entry.get("name")), "INVALID")
            name = entry["name"].strip()
            aliases = entry.get("aliases", [])
            check(isinstance(aliases, list) and all(string(alias) for alias in aliases), "INVALID")
            aliases = [alias.strip() for alias in aliases]
        check(string(name) and name not in seen, "INVALID")
        seen.add(name)
        characters.append(dict(name=name, aliases=aliases))
    return characters


def build_reference(p):
    check(isinstance(p, dict), "INVALID")
    title = p.get("title")
    check(string(title), "INVALID")
    genre = p.get("genre", "参考")
    check(string(genre), "INVALID")
    characters = _reference_characters(p.get("characters", []))
    if "chapters" in p:
        raw_chapters = p["chapters"]
        check(isinstance(raw_chapters, list) and raw_chapters, "INVALID")
    else:
        check(string(p.get("text")), "INVALID")
        raw_chapters = [dict(title=p.get("chapter_title", title), text=p["text"])]
    chapters, ids = [], set()
    for index, raw in enumerate(raw_chapters, 1):
        check(isinstance(raw, dict), "INVALID")
        chapter_id = raw.get("id", f"c{index}")
        check(string(chapter_id) and chapter_id not in ids, "INVALID")
        ids.add(chapter_id)
        chapter_title = raw.get("title", f"第{index}章")
        check(isinstance(chapter_title, str), "INVALID")
        if "paragraphs" in raw:
            paragraphs = raw["paragraphs"]
            check(isinstance(paragraphs, list) and paragraphs
                  and all(isinstance(item, str) and item.strip() for item in paragraphs), "INVALID")
            paragraphs = [item.strip() for item in paragraphs]
        else:
            check(string(raw.get("text")), "INVALID")
            paragraphs = _paragraphs(raw["text"])
            check(paragraphs, "INVALID")
        chapters.append(dict(id=chapter_id, title=chapter_title or f"第{index}章",
                             paragraphs=paragraphs))
    return dict(title=title.strip(), genre=genre, characters=characters, chapters=chapters)


def citation(reference, chapter, index):
    return dict(reference=reference["reference"], chapter=chapter["id"],
                chapter_title=chapter["title"], paragraph=index + 1,
                quote=chapter["paragraphs"][index][:160])


def count_terms(text, terms):
    pattern = "|".join(re.escape(term) for term in sorted(set(terms), key=len, reverse=True))
    return len(re.findall(pattern, text)) if pattern else 0


def usage_cost(usage):
    if not isinstance(usage, dict):
        return None
    total = usage.get("total_tokens")
    if type(total) is int and total >= 0:
        return total
    prompt = usage.get("input_tokens", usage.get("prompt_tokens"))
    completion = usage.get("output_tokens", usage.get("completion_tokens"))
    if type(prompt) is int and prompt >= 0 and type(completion) is int and completion >= 0:
        return prompt + completion
    return None


def task_budget(raw, existing=None):
    check(isinstance(raw, dict), "INVALID")
    check(set(raw) <= {"chapter", "task"}, "INVALID")
    result = dict(existing or {})
    for key in ("chapter", "task"):
        if key in raw:
            value = raw[key]
            check(value is None or (type(value) is int and value >= 0), "INVALID")
            if value is None:
                result.pop(key, None)
            else:
                result[key] = value
    return result


INTERVIEW_SKIP_TYPES = {"style", "outline", "scene", "plan", "brief", "idea", "beat", "note"}


def chapter_key(chapter):
    return (chapter.get("volume", 1), chapter["order"])


def interview_context_rows(rows, character, at):
    chapters = {rid: record for rid, record in rows.items() if record["type"] == "chapter"}
    check(character in rows and rows[character]["type"] == "character", "INVALID")
    check(at in chapters, "INVALID")
    at_key = chapter_key(chapters[at])
    visible, hidden = [], []
    for rid, record in rows.items():
        kind = record["type"]
        if kind in INTERVIEW_SKIP_TYPES:
            continue
        if rid == character or rid == at:
            visible.append(record)
            continue
        known = True
        if kind == "chapter":
            if chapter_key(record) > at_key:
                known = False
        else:
            source = record.get("source")
            if source is not None:
                chapter = chapters.get(source)
                if chapter is None or chapter_key(chapter) > at_key:
                    known = False
        if known and record.get("secret") is True:
            reveal = record.get("reveal")
            known_by = record.get("known_by", [])
            known_from = record.get("known_from")
            revealed = (isinstance(reveal, str) and reveal in chapters
                        and chapter_key(chapters[reveal]) <= at_key)
            if not revealed and character in known_by:
                revealed = (known_from is None
                            or (isinstance(known_from, str) and known_from in chapters
                                and chapter_key(chapters[known_from]) <= at_key))
            if not revealed:
                known = False
        if known:
            visible.append(record)
        else:
            hidden.append(record)
    return visible, hidden, chapters[at]


def _legacy_chapter(raw, index, body, title):
    volume = raw.get("volume", 1)
    order = raw.get("order", index)
    check(type(volume) is int and volume > 0 and type(order) is int and order > 0, "INVALID")
    chapter_id = raw.get("id", f"legacy-c{index}")
    check(string(chapter_id), "INVALID")
    check(title is None or isinstance(title, str), "INVALID")
    check(isinstance(body, list) and body
          and all(isinstance(item, str) and item.strip() for item in body), "INVALID")
    return dict(id=chapter_id, title=(title or "").strip() or f"第{index}章",
                volume=volume, order=order, paragraphs=[item.strip() for item in body])


def _legacy_unique(chapters):
    ids, slots = set(), set()
    for chapter in chapters:
        check(chapter["id"] not in ids, "DUPLICATE")
        ids.add(chapter["id"])
        slot = (chapter["volume"], chapter["order"])
        check(slot not in slots, "ORDER")
        slots.add(slot)
    return chapters


def _legacy_direct(raw_chapters):
    check(isinstance(raw_chapters, list) and raw_chapters, "INVALID")
    chapters = []
    for index, raw in enumerate(raw_chapters, 1):
        check(isinstance(raw, dict), "INVALID")
        if "paragraphs" in raw:
            body = raw["paragraphs"]
            check(isinstance(body, list) and body
                  and all(isinstance(item, str) and item.strip() for item in body), "INVALID")
        else:
            check(string(raw.get("text")), "INVALID")
            body = _paragraphs(raw["text"])
        chapters.append(_legacy_chapter(raw, index, body, raw.get("title")))
    return _legacy_unique(chapters)


def _legacy_auto(lines):
    chapters, title, body = [], None, []
    for line in lines:
        if HEADING_RE.match(line):
            if body:
                chapters.append(_legacy_chapter({}, len(chapters) + 1, body, title))
            title, body = line.lstrip("#").strip(), []
        else:
            if title is None:
                title = f"第{len(chapters) + 1}章"
            body.append(line)
    if body:
        chapters.append(_legacy_chapter({}, len(chapters) + 1, body, title))
    if not chapters:
        chapters = [_legacy_chapter({}, 1, lines, "第1章")]
    return chapters


def _legacy_boundaries(lines, raw_chapters):
    check(isinstance(raw_chapters, list) and raw_chapters, "INVALID")
    chapters = []
    for index, raw in enumerate(raw_chapters, 1):
        check(isinstance(raw, dict), "INVALID")
        start, end = raw.get("start"), raw.get("end")
        if start is not None or end is not None:
            check(lines is not None, "INVALID")
            check(type(start) is int and type(end) is int and 1 <= start <= end <= len(lines),
                  "INVALID")
            selected = list(lines[start - 1:end])
            title = raw.get("title")
            if HEADING_RE.match(selected[0]):
                heading = selected[0].lstrip("#").strip()
                if not (isinstance(title, str) and title.strip()):
                    title = heading
                else:
                    title = title.strip()
                selected = selected[1:]
            elif isinstance(title, str) and title.strip():
                title = title.strip()
            check(selected, "INVALID")
        elif "paragraphs" in raw:
            selected = raw["paragraphs"]
            check(isinstance(selected, list) and selected
                  and all(isinstance(item, str) and item.strip() for item in selected), "INVALID")
            title = raw.get("title")
        else:
            check(string(raw.get("text")), "INVALID")
            selected = _paragraphs(raw["text"])
            title = raw.get("title")
        chapter = _legacy_chapter(raw, index, selected, title)
        if start is not None:
            chapter.update(start=start, end=end)
        chapters.append(chapter)
    return _legacy_unique(chapters)


def legacy_chapters(p):
    if "text" in p:
        check(isinstance(p["text"], str), "INVALID")
        lines = _paragraphs(p["text"])
        check(lines, "INVALID")
        if "chapters" in p:
            return _legacy_boundaries(lines, p["chapters"])
        return _legacy_auto(lines)
    check("chapters" in p, "INVALID")
    return _legacy_direct(p["chapters"])


def legacy_view(chapters):
    result = []
    for chapter in chapters:
        item = dict(id=chapter["id"], title=chapter["title"], volume=chapter["volume"],
                    order=chapter["order"], paragraphs=len(chapter["paragraphs"]),
                    text="\n\n".join(chapter["paragraphs"]))
        if "start" in chapter:
            item.update(start=chapter["start"], end=chapter["end"])
        result.append(item)
    return result


def snapshot(rows):
    return dict(rows=rows, index={k: r["text"].casefold() for k, r in rows.items()})


def propose(b, rows, parent=None, rules=None, dependencies=None, source_task=None):
    base = len(b["versions"]) - 1
    old = b["versions"][base]["rows"]
    changes = diff(old, rows)
    check(changes, "EMPTY")
    touched = {item["id"] for item in changes}
    while True:
        more = {k for k, r in old.items() if touched.intersection(links(r))} - touched
        if not more:
            break
        touched.update(more)
    draft = dict(book=b["id"], draft=uid(), seq=len(b["drafts"]) + 1,
                 base=base, parent=parent, source_task=source_task,
                 dependencies=dependencies or [],
                 changes=changes, affected=sorted(touched),
                 warnings=review(rows, official=old, extra_rules=rules))
    draft.update(preview=digest(draft), status="pending", next=["approve", "reject", "rewrite"])
    b["drafts"][draft["draft"]] = draft
    return draft


def check_draft_dependencies(draft, rows):
    for dependency in draft.get("dependencies", []):
        for record_id, expected in dependency.get("snapshot", {}).items():
            check(rows.get(record_id) == expected,
                  "DEPENDENCY_REVIEW", dependency.get("chapter", record_id))


def decide(b, op, p, base, plugins=None, rules=None):
    d = b["drafts"][p["draft"]]
    check(d["status"] == "pending", "TERMINAL")
    check(d["base"] == base and d["preview"] == p["preview"], "STALE")
    def sync_task(status):
        for task in b["tasks"].values():
            if task.get("draft") == d["draft"]:
                task["status"] = status

    if op == "reject":
        d.update(status="rejected", next=[])
        sync_task("rejected")
        return d
    old = b["versions"][-1]["rows"]
    if op == "rewrite":
        rows = change(old, p["changes"], b["types"], plugins=plugins)
        check_draft_dependencies(d, rows)
        d.update(status="superseded", next=[])
        sync_task("superseded")
        return propose(b, rows, d["draft"], rules=rules,
                       dependencies=d.get("dependencies", []),
                       source_task=d.get("source_task"))
    patches = []
    for item in d["changes"]:
        if not item["after"] and item["before"]["type"] == "chapter":
            check(item["id"] in p.get("confirm_delete", []), "CONFIRM_DELETE")
        patches.append(item["after"] or dict(id=item["id"], delete=True))
    rows = change(old, patches, b["types"], plugins=plugins)
    for item in d["changes"]:
        if item["after"]:
            rows[item["id"]] = item["after"]
    validate(rows, b["types"], plugins)
    check_draft_dependencies(d, rows)
    check(diff(old, rows) == d["changes"], "STALE")
    b["types"].update({k: r["type"] for k, r in rows.items()})
    b["versions"].append(snapshot(rows))
    d.update(status="approved", next=["open"])
    sync_task("completed")
    return dict(status="approved", draft=d["draft"])


def assemble(snap, p, search):
    rows = snap["rows"]
    budget = p.get("budget", 10000)
    check(type(budget) is int and budget >= 0)
    if "recent" in p:
        check(type(p["recent"]) is int and p["recent"] >= 0)

    matches = []
    for key in search(snap["index"], p):
        r = rows[key]
        if "source" in p and p["source"] != r.get("source"):
            continue
        if p.get("unresolved") and (r["type"] != "thread" or r.get("resolved")):
            continue
        if "recent" not in p or r["type"] == "summary":
            matches.append(r)

    if "recent" in p:
        def newest_first(summary):
            chapter = rows[summary["source"]]
            return -chapter.get("volume", 1), -chapter["order"], summary["id"]

        matches.sort(key=newest_first)
        matches = matches[:p["recent"]]

    found, omitted = [], []
    for r in matches:
        cost = len(encode(r))
        if cost > budget:
            omitted.append(r["id"])
        else:
            budget -= cost
            found.append(r)
    return dict(records=found, omitted=omitted, sources=[r["id"] for r in found])


def read(b, version, op, p, search, plugins=None, global_styles=None,
         include_workspace=False):
    snap = b["versions"][version]
    rows = snap["rows"]
    if op == "open":
        ordered = sorted((r for r in rows.values() if r["type"] in ("chapter", "outline", "volume")),
                         key=lambda r: (r.get("volume", 1), r["order"], r["id"]))
        result = dict(title=b["title"], genre=b["genre"], records=rows,
                      order=[r["id"] for r in ordered])
        if include_workspace and "wizard" in b:
            result["wizard"] = b["wizard"]
        return result
    if op == "audit":
        return dict(events=b["audit"])
    if op == "draft":
        draft = b["drafts"][p["draft"]]
        if draft["status"] == "pending" and draft["base"] != len(b["versions"]) - 1:
            return dict(draft, stale=True, next=["rebase"])
        return draft
    if op == "drafts":
        status = p.get("status")
        check(status is None or status in ("pending", "approved", "rejected", "superseded"),
              "INVALID")
        limit = p.get("limit", 50)
        check(type(limit) is int and 1 <= limit <= 100, "INVALID")
        drafts = sorted((draft for draft in b["drafts"].values()
                         if status is None or draft["status"] == status),
                        key=lambda draft: (draft.get("seq", 0), draft["draft"]))
        total = len(drafts)
        return dict(drafts=[dict(
            book=b["id"], draft=draft["draft"], base=draft["base"],
            status=draft["status"], parent=draft.get("parent"),
            preview=draft["preview"], changes=len(draft["changes"]),
            affected=len(draft.get("affected", [])),
            warnings=len(draft.get("warnings", [])),
            stale=draft["status"] == "pending" and draft["base"] != len(b["versions"]) - 1,
            next=(["rebase"] if draft["status"] == "pending"
                  and draft["base"] != len(b["versions"]) - 1 else draft.get("next", [])),
        ) for draft in reversed(drafts[-limit:])], total=total)
    if op == "tasks":
        limit = p.get("limit", 50)
        check(type(limit) is int and 1 <= limit <= 100, "INVALID")
        tasks = sorted(b["tasks"].values(),
                       key=lambda task: (task.get("seq", 0), task["task"]))
        result = []
        for task in reversed(tasks[-limit:]):
            targets = task.get("targets") or [task["target"]] * len(task["route"])
            target = targets[min(task["step"], len(targets) - 1)]
            role = task["route"][task["step"]] if task["step"] < len(task["route"]) else None
            status = task["status"]
            if (task["base"] != len(b["versions"]) - 1
                    and status in ("running", "paused", "pending")):
                status = "stale"
            if status == "stale":
                next_actions = ["rebase"] if task["status"] == "pending" else ["cancel", "start"]
            elif status == "running":
                next_actions = ["submit", "pause", "cancel"]
            elif status == "paused":
                next_actions = ["resume", "cancel"]
            elif status == "pending":
                next_actions = ["draft"]
            elif status == "completed":
                next_actions = ["open"]
            elif status in ("rejected", "superseded"):
                next_actions = ["draft"]
            else:
                next_actions = []
            result.append(dict(
                task=task["task"], base=task["base"], status=status,
                step=task["step"], total_steps=len(task["route"]), role=role,
                target=target, targets=task.get("chapters"),
                goal=task["goal"], stage=task.get("stage"),
                failure=task.get("failure"), draft=task.get("draft"),
                attempts=task.get("attempts", 0),
                next=next_actions,
            ))
        return dict(tasks=result, total=len(tasks))
    if op == "usage":
        entries = list(b.get("usage", []))
        for key in ("task", "role", "chapter"):
            if key in p:
                check(isinstance(p[key], str), "INVALID")
                entries = [entry for entry in entries if entry.get(key) == p[key]]
        if "step" in p:
            check(type(p["step"]) is int and p["step"] >= 0, "INVALID")
            entries = [entry for entry in entries if entry["step"] == p["step"]]
        return dict(entries=entries,
                    totals=dict(known=sum(entry["cost"] for entry in entries
                                          if entry["cost"] is not None),
                                unknown=sum(1 for entry in entries if entry["cost"] is None),
                                count=len(entries)))
    if op == "interview_context":
        character, at = p.get("character"), p.get("at")
        check(string(character) and string(at), "INVALID")
        visible, hidden, at_record = interview_context_rows(rows, character, at)
        return dict(character=rows[character], at=at_record, records=visible,
                    hidden=len(hidden))
    if op == "interviews":
        turns = []
        for turn in b.get("interviews", []):
            refs = [turn["at"], turn["character"]]
            for suggestion in turn.get("suggestions", []):
                if suggestion["id"] in turn.get("selected", []):
                    refs.extend(suggestion.get("refs", []))
            missing = []
            for ref in refs:
                if ref not in rows and ref not in missing:
                    missing.append(ref)
            warnings = []
            if missing:
                warnings.append(dict(code="EVIDENCE_INVALID", interview=turn["id"],
                                     missing=missing))
            item = dict(turn)
            item["evidence_valid"] = not missing
            item["warnings"] = warnings
            turns.append(item)
        return dict(interviews=turns,
                    warnings=[warning for turn in turns for warning in turn["warnings"]])
    if op == "compare":
        if "drafts" in p:
            draft_ids = p["drafts"]
            check(isinstance(draft_ids, list) and draft_ids
                  and all(string(item) for item in draft_ids)
                  and len(set(draft_ids)) == len(draft_ids), "INVALID")
            summaries, records, bases = [], {}, set()
            for draft_id in draft_ids:
                draft = b["drafts"].get(draft_id)
                check(draft is not None, "INVALID")
                bases.add(draft["base"])
                summaries.append(dict(
                    draft=draft["draft"], base=draft["base"], status=draft["status"],
                    preview=draft["preview"], parent=draft.get("parent"),
                    changes=len(draft["changes"]), warnings=draft["warnings"],
                ))
                for item in draft["changes"]:
                    records.setdefault(item["id"], {})[draft_id] = dict(
                        before=item["before"], after=item["after"], memory=item["memory"],
                    )
            conflicts = sorted(
                record_id for record_id, options in records.items()
                if len({encode(option["after"]) for option in options.values()}) > 1
            )
            return dict(drafts=summaries, records=records, conflicts=conflicts,
                        same_base=len(bases) == 1, base=next(iter(bases)) if len(bases) == 1 else None)
        start = p["from"]
        check(type(start) is int and 0 <= start < len(b["versions"]))
        return dict(changes=diff(b["versions"][start]["rows"], rows))
    if op == "review":
        candidate = change(rows, p["changes"], b["types"], plugins=plugins) if "changes" in p else rows
        warnings = review(candidate, p.get("target"), rows, global_styles)
        return dict(warnings=warnings, sources=sorted({i for w in warnings for i in w["sources"]}))
    if op == "impact":
        ids = p.get("ids")
        check(isinstance(ids, list) and ids and all(string(item) for item in ids)
              and len(set(ids)) == len(ids), "INVALID")
        check(all(item in rows for item in ids), "INVALID")
        impacted, frontier = {}, set(ids)
        while frontier:
            found = {key for key, record in rows.items()
                     if key not in impacted and frontier.intersection(links(record))}
            found -= set(ids) | set(impacted)
            if not found:
                break
            for key in found:
                record = rows[key]
                impacted[key] = dict(
                    id=key, type=record["type"], title=record.get("title", ""),
                    text=record["text"][:120],
                    depends_on=sorted(frontier.intersection(links(record))),
                )
            frontier = found
        affected = [impacted[key] for key in sorted(impacted)]
        return dict(ids=ids, baseline=version, affected=affected,
                    preview=digest([version, ids, affected]))
    if op == "export":
        data = dict(schema=1, title=b["title"], genre=b["genre"], records=rows)
        check_secrets(data)
        return dict(package=data, checksum=digest(data))
    if op == "search":
        return assemble(snap, p, search)
    chapters = sorted((r for r in rows.values() if r["type"] == "chapter"
                       and p.get("volume", r.get("volume", 1)) == r.get("volume", 1)),
                      key=lambda r: (r.get("volume", 1), r["order"]))
    if op == "beats":
        positions = {r["id"]: i for i, r in enumerate(chapters)}
        latest = max(chapters, key=lambda r: (r.get("volume", 1), r["order"]),
                     default=None)
        beats, warnings = [], []

        def chapter_meta(chapter_id):
            if chapter_id not in positions:
                return None
            chapter = chapters[positions[chapter_id]]
            return dict(id=chapter_id, title=chapter.get("title", ""),
                        volume=chapter.get("volume", 1), order=chapter["order"])

        for record in sorted((r for r in rows.values() if r["type"] == "beat"),
                             key=lambda r: r["id"]):
            refs = [record.get(field) for field in ("setup", "goal", "actual")
                    if record.get(field) in positions]
            if "volume" in p and not refs:
                continue
            setup = chapter_meta(record.get("setup"))
            goal = chapter_meta(record.get("goal"))
            actual = chapter_meta(record.get("actual"))
            planned_gap = (positions[goal["id"]] - positions[setup["id"]]
                           if setup and goal else None)
            actual_gap = (positions[actual["id"]] - positions[goal["id"]]
                          if actual and goal else None)
            if actual is not None:
                status = "fulfilled"
                if actual_gap is not None and actual_gap > 0:
                    warnings.append(dict(code="LATE", beat=record["id"], gap=actual_gap))
            elif goal is not None and latest is not None:
                goal_key = (goal["volume"], goal["order"])
                latest_key = (latest.get("volume", 1), latest["order"])
                if goal_key < latest_key:
                    status = "overdue"
                    warnings.append(dict(code="UNFULFILLED", beat=record["id"],
                                         volume=goal["volume"], goal=goal["id"]))
                else:
                    status = "planned"
            elif goal is not None:
                status = "planned"
            else:
                status = "unscheduled"
            volume = (goal or setup or actual or {"volume": 1})["volume"]
            beats.append(dict(
                record=record, volume=volume, status=status,
                plan=dict(setup=setup, goal=goal, gap=planned_gap),
                actual=dict(chapter=actual, gap=actual_gap) if actual else None,
                planned_gap=planned_gap, actual_gap=actual_gap, delay=actual_gap,
            ))

        volumes = []
        for volume in sorted({c.get("volume", 1) for c in chapters}
                             | {beat["volume"] for beat in beats}):
            selected = [beat for beat in beats if beat["volume"] == volume]
            volumes.append(dict(
                volume=volume,
                chapters=[c["id"] for c in chapters if c.get("volume", 1) == volume],
                beats=[beat["record"]["id"] for beat in selected],
                planned=[beat["record"]["id"] for beat in selected if beat["status"] == "planned"],
                overdue=[beat["record"]["id"] for beat in selected if beat["status"] == "overdue"],
                fulfilled=[beat["record"]["id"] for beat in selected if beat["status"] == "fulfilled"],
                unscheduled=[beat["record"]["id"] for beat in selected
                             if beat["status"] == "unscheduled"],
            ))
        return dict(beats=beats, volumes=volumes, warnings=warnings)
    start = p.get("start", 1)
    end = p.get("end", max((r["order"] for r in chapters), default=0))
    markdown = p.get("markdown", False)
    include_notes = p.get("notes", False)
    check(type(markdown) is bool and type(include_notes) is bool, "INVALID")
    check(type(start) is int and start >= 1 and type(end) is int and end >= 0, "INVALID")
    heading = "## " if markdown else ""
    parts, warnings, last = [], [], {}
    for r in chapters:
        volume, n = r.get("volume", 1), r["order"]
        if start <= n <= end:
            if n != last.get(volume, start-1) + 1:
                warnings.append([volume, n])
            last[volume] = n
            parts.append(heading + (r.get("title") or f"第{n}章") + "\n" + r["text"])
    if not parts or "end" in p and any(n < end for n in last.values()):
        warnings.append("MISSING")
    selected_ids = {r["id"] for r in chapters if start <= r["order"] <= end}
    notes = []
    if include_notes:
        for record in sorted((r for r in rows.values() if r["type"] == "note"),
                             key=lambda r: r["id"]):
            refs = record.get("refs", [])
            if refs and not selected_ids.intersection(refs):
                continue
            notes.append(dict(id=record["id"], text=record["text"], refs=refs))
    notes_text = ""
    if notes:
        prefix = "## 作者笔记\n\n" if markdown else "作者笔记\n\n"
        notes_text = prefix + "\n\n".join(note["text"] for note in notes)
    return dict(text="\n\n".join(parts), notes=notes, notes_text=notes_text, warnings=warnings)


class Engine:
    def __init__(self, store: Repository, search: Search, audit: Audit, staff,
                 type_plugins=None, global_styles=None, executable_plugins=None,
                 plugin_runner=None):
        self.store, self.search, self.audit, self.staff = store, search, audit, staff
        self.type_plugins = type_plugins or {}
        self.global_styles = (list(global_styles.values()) if isinstance(global_styles, dict)
                              else list(global_styles or []))
        self.plugins = executable_plugins or {}
        self.plugin_runner = plugin_runner
        self.plugin_errors = []
        self.book_staff = lambda book, role: self.staff(role)

    def execute(self, principal, caps, q):
        op, book, p = q["op"], q.get("book"), q.get("params", {})
        user, scope, access = principal
        check(string(user) and access in ("author", "reader"), "DENIED")
        check(scope == "*" or isinstance(scope, (list, tuple)), "DENIED")
        write = op not in READ | PRIVATE
        if op in ("start", "submit", "retry", "resume"):
            check(caps["resume"] and caps["model"], "CAPABILITY")
        if op in DECIDE:
            check(caps["confirm"], "CONFIRMATION_REQUIRED")
        if op not in READ:
            check(access == "author", "DENIED")
        if op == "compare" and "drafts" in p:
            check(access == "author", "DENIED")
        with self.store.transaction(write) as db:
            if op == "reference_import":
                return self.reference_import(db, principal, q)
            books = db["books"]

            def visible(k):
                return (scope == "*" or k in scope) and (access == "reader" or books[k]["owner"] == user)

            if op == "list":
                return dict(books=[dict(book=k, title=b["title"], genre=b["genre"],
                                        version=len(b["versions"])-1)
                                   for k, b in books.items() if visible(k)],
                            references=[dict(reference=r["reference"], title=r["title"],
                                             chapters=len(r["chapters"]),
                                             paragraphs=sum(len(c["paragraphs"]) for c in r["chapters"]))
                                        for r in db.get("references", {}).values()
                                        if scope == "*" and r["owner"] == user])
            creating = op in ("create", "import")
            if creating:
                check(scope == "*" and not book, "DENIED")
            else:
                check(book in books and visible(book), "DENIED")
            if write:
                check(string(q["key"]) and type(q["base"]) is int)
                token = digest([user, book, q["key"]])
                prior = db["requests"].get(token)
                if prior:
                    check(prior[0] == digest(q), "KEY_REUSED")
                    return prior[1]
            if creating:
                data = p if op == "create" else p["package"]
                check(string(data["title"]) and string(data.get("genre", "其他")))
                book = uid()
                books[book] = dict(id=book, owner=user, title=data["title"],
                                   genre=data.get("genre", "其他"), versions=[snapshot({})],
                                   types={}, drafts={}, tasks={}, audit=[])
            b = books[book]
            base = len(b["versions"]) - 1
            if write:
                check(q["base"] == base, "STALE")
            else:
                base = p.get("version", base)
                check(type(base) is int and 0 <= base < len(b["versions"]))
            if op == "create":
                result = dict(title=b["title"], genre=b["genre"], next=["open", "propose"])
            elif op == "import":
                check(data["schema"] == 1 and digest(data) == p["checksum"], "CORRUPT")
                check_secrets(data)
                validate(data["records"], {}, self.type_plugins)
                result = (propose(b, data["records"], rules=self.global_styles) if data["records"] else
                          dict(title=b["title"], genre=b["genre"], next=["open", "propose"]))
            elif op == "research":
                result = self.research(db, p, user)
            elif op == "legacy_preview":
                result = dict(chapters=legacy_view(legacy_chapters(p)),
                              next=["legacy_import"])
            elif op == "style_test":
                result = self.style_test(b, base, p)
            elif op == "short_review":
                result = self.short_review(b)
            elif op == "short_export":
                result = self.short_export(b, p)
            elif op == "plugins":
                result = self.plugins_view(b)
            elif op in READ | (PRIVATE - {"checkpoint"}):
                result = read(b, base, op, p, self.search, self.type_plugins,
                              self.global_styles, include_workspace=access == "author")
            elif op in ("approve", "reject", "rewrite"):
                result = decide(b, op, p, base, self.type_plugins, self.global_styles)
            elif op == "rebase":
                result = self.rebase(b, p)
            elif op == "wizard":
                result = self.wizard(db, b, p, user)
            elif op == "legacy_import":
                result = self.legacy_import(b, p)
            elif op == "legacy_extract":
                result = self.legacy_extract(b, p)
            elif op == "legacy_commit":
                result = self.legacy_commit(b, p)
            elif op == "interview":
                result = self.interview(b, base, p)
            elif op == "interview_adopt":
                result = self.interview_adopt(b, p)
            elif op == "short_plan":
                result = self.short_plan(b, p)
            elif op == "short_segment":
                result = self.short_segment(b, p)
            elif op == "short_derive":
                result = self.short_derive(db, b, user, p)
            elif op == "plugin_toggle":
                result = self.plugin_toggle(b, p)
            elif op == "plugin_run":
                result = self.plugin_run(b, base, p)
            elif op in ("propose", "rollback"):
                old = b["versions"][-1]["rows"]
                if op == "rollback":
                    check(type(p["version"]) is int and 0 <= p["version"] < base)
                    rows = b["versions"][p["version"]]["rows"]
                    for k, r in old.items():
                        check(not (r.get("locked") or r.get("protected")) or rows.get(k) == r, "LOCKED")
                else:
                    rows = change(old, p["changes"], b["types"], plugins=self.type_plugins)
                result = propose(b, rows, rules=self.global_styles)
            else:
                result = self.task(b, op, p, base, caps)
            if write:
                base = len(b["versions"]) - 1
                self.audit(b, dict(seq=len(b["audit"])+1, actor=user, op=op, version=base,
                                   draft=result.get("draft"), task=result.get("task"), request=digest(q)))
            out = dict(book=book, version=base,
                       **{k: v for k, v in result.items() if k not in ("book", "derived_book")})
            if op == "short_derive" and "derived_book" in result:
                out["book"] = result["derived_book"]
                out["source_book"] = book
                out["source_version"] = base
                out["version"] = 0
            if write:
                db["requests"][token] = [digest(q), out]
            return out

    def reference_import(self, db, principal, q):
        user, scope, _ = principal
        check(scope == "*" and not q.get("book"), "DENIED")
        check(string(q.get("key")) and type(q.get("base")) is int, "INVALID")
        check(q["base"] == 0, "STALE")
        token = digest([user, None, q["key"]])
        prior = db["requests"].get(token)
        if prior:
            check(prior[0] == digest(q), "KEY_REUSED")
            return prior[1]
        reference = build_reference(q.get("params", {}))
        reference_id = uid()
        reference.update(reference=reference_id, owner=user)
        db.setdefault("references", {})[reference_id] = reference
        out = dict(book=None, version=None, reference=reference_id,
                   title=reference["title"], chapters=len(reference["chapters"]),
                   paragraphs=sum(len(c["paragraphs"]) for c in reference["chapters"]),
                   next=["research"])
        db["requests"][token] = [digest(q), out]
        return out

    def rebase(self, b, p):
        draft = b["drafts"].get(p.get("draft"))
        check(draft is not None, "INVALID")
        check(draft["status"] == "pending", "TERMINAL")
        check(draft["preview"] == p.get("preview"), "STALE")
        old = b["versions"][-1]["rows"]
        patches = [item["after"] or dict(id=item["id"], delete=True)
                   for item in draft["changes"]]
        rows = change(old, patches, b["types"], plugins=self.type_plugins)
        check_draft_dependencies(draft, rows)
        draft.update(status="superseded", next=[])
        for task in b["tasks"].values():
            if task.get("draft") == draft["draft"]:
                task["status"] = "superseded"
        return propose(b, rows, draft["draft"], rules=self.global_styles,
                       dependencies=draft.get("dependencies", []),
                       source_task=draft.get("source_task"))

    def wizard(self, db, b, p, user):
        state = dict(b.get("wizard") or {})
        state.setdefault("mode", "guided")
        state.setdefault("candidates", [])
        state.setdefault("draft", {})
        if "mode" in p:
            check(p["mode"] in ("guided", "free"), "INVALID")
            state["mode"] = p["mode"]
        if "step" in p:
            check(type(p["step"]) is int and p["step"] >= 0, "INVALID")
            state["step"] = p["step"]
        if "inspiration" in p:
            check(isinstance(p["inspiration"], str), "INVALID")
            state["inspiration"] = p["inspiration"]
        if "references" in p:
            ids = p["references"]
            check(isinstance(ids, list) and all(string(item) for item in ids), "INVALID")
            references = db.get("references", {})
            for reference_id in ids:
                reference = references.get(reference_id)
                check(reference is not None and reference.get("owner") == user, "DENIED")
            state["references"] = list(ids)
        if "candidates" in p:
            candidates = p["candidates"]
            check(isinstance(candidates, list) and candidates, "INVALID")
            clean, seen = [], set()
            for candidate in candidates:
                check(isinstance(candidate, dict), "INVALID")
                candidate_id = candidate.get("id")
                check(string(candidate_id) and candidate_id not in seen, "INVALID")
                seen.add(candidate_id)
                for field in ("title", "conflict", "audience"):
                    check(string(candidate.get(field)), "INVALID")
                clean.append(dict(candidate))
            state["candidates"] = clean
            if state.get("selected") not in seen:
                state.pop("selected", None)
        if "selected" in p:
            selected = p["selected"]
            check(string(selected)
                  and any(item["id"] == selected for item in state["candidates"]), "INVALID")
            state["selected"] = selected
        if "draft" in p:
            check(isinstance(p["draft"], dict), "INVALID")
            merged = dict(state.get("draft", {}))
            merged.update(p["draft"])
            state["draft"] = merged
        b["wizard"] = state
        return dict(wizard=state, next=["propose"] if state.get("selected") else ["wizard"])

    def legacy_import(self, b, p):
        chapters = legacy_chapters(p)
        session = dict(chapters=chapters, candidates={}, batches={}, draft=None)
        b["legacy"] = session
        return self.legacy_state(session, ["legacy_extract", "legacy_commit"])

    def legacy_state(self, session, next_steps):
        return dict(chapters=legacy_view(session["chapters"]),
                    candidates=sorted(session.get("candidates", {})),
                    candidate_count=len(session.get("candidates", {})),
                    batches=sorted(session.get("batches", {})),
                    draft=session.get("draft"), next=next_steps)

    def legacy_extract(self, b, p):
        session = b.get("legacy")
        check(isinstance(session, dict) and session.get("chapters"), "INVALID")
        batch = p.get("batch")
        check(string(batch), "INVALID")
        candidates = p.get("candidates")
        check(isinstance(candidates, list), "INVALID")
        payload = digest(candidates)
        batches = session.setdefault("batches", {})
        if batch in batches:
            check(batches[batch] == payload, "KEY_REUSED")
            return self.legacy_state(session, ["legacy_commit"])
        chapters = {chapter["id"]: chapter for chapter in session["chapters"]}
        existing = session.setdefault("candidates", {})
        for candidate in candidates:
            check(isinstance(candidate, dict), "INVALID")
            candidate_id = candidate.get("id")
            check(string(candidate_id) and candidate_id not in existing, "DUPLICATE")
            check(candidate.get("type") in LEGACY_TYPES, "INVALID")
            check(string(candidate.get("text")), "INVALID")
            source = candidate.get("source")
            chapter = chapters.get(source)
            check(chapter is not None, "INVALID")
            paragraph = candidate.get("paragraph")
            check(type(paragraph) is int and 1 <= paragraph <= len(chapter["paragraphs"]),
                  "INVALID")
            quote = candidate.get("quote", chapter["paragraphs"][paragraph - 1])
            check(string(quote) and quote in chapter["paragraphs"][paragraph - 1], "EVIDENCE")
            record = dict(candidate)
            record.update(source=source, quote=quote)
            existing[candidate_id] = record
        batches[batch] = payload
        return self.legacy_state(session, ["legacy_commit"])

    def legacy_commit(self, b, p):
        session = b.get("legacy")
        check(isinstance(session, dict) and session.get("chapters"), "INVALID")
        existing = session.get("draft")
        if existing and existing in b["drafts"]:
            return b["drafts"][existing]
        old = b["versions"][-1]["rows"]
        patches = []
        for chapter in session["chapters"]:
            patches.append(dict(id=chapter["id"], type="chapter", volume=chapter["volume"],
                                order=chapter["order"], title=chapter["title"],
                                text="\n\n".join(chapter["paragraphs"])))
        patches.extend(dict(record) for record in session.get("candidates", {}).values())
        rows = change(old, patches, b["types"], plugins=self.type_plugins)
        draft = propose(b, rows, rules=self.global_styles)
        session["draft"] = draft["draft"]
        return draft

    def research(self, db, p, user):
        references = db.get("references", {})
        ids = p.get("references")
        check(isinstance(ids, list) and ids and all(string(item) for item in ids), "INVALID")
        check(len(set(ids)) == len(ids), "INVALID")
        selected = []
        for reference_id in ids:
            reference = references.get(reference_id)
            check(reference is not None and reference.get("owner") == user, "DENIED")
            selected.append(reference)
        dimensions = p.get("dimensions", list(RESEARCH_DIMENSIONS))
        check(isinstance(dimensions, list)
              and all(item in RESEARCH_DIMENSIONS for item in dimensions), "INVALID")
        dimensions = list(dict.fromkeys(dimensions))
        names = p.get("characters")
        if names is not None:
            check(isinstance(names, list) and all(string(name) for name in names), "INVALID")
            names = [name.strip() for name in names]

        notes, sources, omitted = [], [], []
        if "character" in dimensions:
            for reference in selected:
                roster = {item["name"]: [item["name"]] + list(item.get("aliases", []))
                          for item in reference.get("characters", [])}
                requested = names if names is not None else list(roster)
                for name in requested:
                    terms = roster.get(name, [name])
                    total, chapter_counts, first, last = 0, [], None, None
                    for chapter in reference["chapters"]:
                        count = 0
                        for index, paragraph in enumerate(chapter["paragraphs"]):
                            hits = count_terms(paragraph, terms)
                            if hits:
                                count += hits
                                cite = citation(reference, chapter, index)
                                if first is None:
                                    first = cite
                                last = cite
                        if count:
                            chapter_counts.append(dict(chapter=chapter["id"], count=count))
                        total += count
                    if total:
                        cites = [first] + ([last] if last != first else [])
                        notes.append(dict(
                            dimension="character", reference=reference["reference"],
                            reference_title=reference["title"], character=name, count=total,
                            chapters=chapter_counts, sources=cites,
                            text=f"{reference['title']}中「{name}」出现 {total} 次。",
                        ))
                        for cite in cites:
                            if cite not in sources:
                                sources.append(cite)
                    else:
                        omitted.append(dict(dimension="character", reference=reference["reference"],
                                            character=name, reason="not_found"))
        if "pacing" in dimensions:
            for reference in selected:
                stats, chapter_cites = [], []
                total_paragraphs = total_chars = dialogue_paragraphs = 0
                for chapter in reference["chapters"]:
                    paragraphs = chapter["paragraphs"]
                    chars = sum(len(item.strip()) for item in paragraphs)
                    dialogue = sum(1 for item in paragraphs
                                   if any(mark in item for mark in ("“", "”", "「", "」", '"')))
                    total_paragraphs += len(paragraphs)
                    total_chars += chars
                    dialogue_paragraphs += dialogue
                    stats.append(dict(chapter=chapter["id"], title=chapter["title"],
                                      paragraphs=len(paragraphs),
                                      average_chars=round(chars / len(paragraphs), 1),
                                      dialogue_ratio=round(dialogue / len(paragraphs), 3)))
                    cite = citation(reference, chapter, 0)
                    chapter_cites.append(cite)
                    if cite not in sources:
                        sources.append(cite)
                average = round(total_chars / total_paragraphs, 1) if total_paragraphs else 0
                ratio = round(dialogue_paragraphs / total_paragraphs, 3) if total_paragraphs else 0
                notes.append(dict(
                    dimension="pacing", reference=reference["reference"],
                    reference_title=reference["title"], chapters=stats,
                    paragraph_count=total_paragraphs, average_chars=average,
                    dialogue_ratio=ratio, sources=chapter_cites,
                    text=(f"{reference['title']}共 {len(reference['chapters'])} 章、"
                          f"{total_paragraphs} 段，平均段落 {average} 字，对白段占比 {ratio}。"),
                ))
        if "structure" in dimensions:
            for reference in selected:
                chapters, cites = [], []
                for chapter in reference["chapters"]:
                    paragraphs = chapter["paragraphs"]
                    chapters.append(dict(chapter=chapter["id"], title=chapter["title"],
                                         paragraphs=len(paragraphs),
                                         chars=sum(len(item) for item in paragraphs)))
                    for index in sorted({0, len(paragraphs) - 1}):
                        cite = citation(reference, chapter, index)
                        if cite not in cites:
                            cites.append(cite)
                        if cite not in sources:
                            sources.append(cite)
                notes.append(dict(
                    dimension="structure", reference=reference["reference"],
                    reference_title=reference["title"], chapters=chapters, sources=cites,
                    text=(f"{reference['title']}共 {len(reference['chapters'])} 章：" +
                          "、".join(chapter["title"] for chapter in reference["chapters"]) + "。"),
                ))
        return dict(
            references=[dict(reference=reference["reference"], title=reference["title"],
                             chapters=len(reference["chapters"]),
                             paragraphs=sum(len(c["paragraphs"]) for c in reference["chapters"]))
                        for reference in selected],
            notes=notes, sources=sources, omitted=omitted, warnings=[],
        )

    def interview(self, b, base, p):
        character, at = p.get("character"), p.get("at")
        check(string(character) and string(at), "INVALID")
        question = p.get("question", "")
        answer = p.get("answer")
        check(isinstance(question, str) and string(answer), "INVALID")
        rows = b["versions"][-1]["rows"]
        visible, hidden, _ = interview_context_rows(rows, character, at)
        check(character in {record["id"] for record in visible}, "INVALID")
        tokens = set()
        for record in hidden:
            tokens.add(record["id"])
            for field in ("text", "quote"):
                value = record.get(field)
                if isinstance(value, str) and len(value) >= 2:
                    tokens.add(value)
        raw = p.get("suggestions", [])
        check(isinstance(raw, list), "INVALID")
        suggestions, seen = [], set()
        for entry in raw:
            check(isinstance(entry, dict) and string(entry.get("id"))
                  and string(entry.get("text")), "INVALID")
            check(entry["id"] not in seen, "DUPLICATE")
            seen.add(entry["id"])
            refs = entry.get("refs", [])
            check(isinstance(refs, list) and all(string(item) for item in refs), "INVALID")
            check(all(item in rows for item in refs), "INVALID")
            suggestions.append(dict(entry, refs=list(refs)))
        selected = p.get("selected", [])
        check(isinstance(selected, list) and all(string(item) for item in selected), "INVALID")
        check(set(selected) <= seen, "INVALID")
        for text in [answer] + [entry["text"] for entry in suggestions]:
            check(not any(token in text for token in tokens), "EVIDENCE")
        turn = dict(id=uid(), character=character, at=at, question=question, answer=answer,
                    suggestions=suggestions, selected=list(dict.fromkeys(selected)),
                    version=base)
        b.setdefault("interviews", []).append(turn)
        return dict(interview=turn, next=["interviews", "interview_adopt"])

    def interview_adopt(self, b, p):
        turn = next((item for item in b.get("interviews", [])
                     if item["id"] == p.get("interview")), None)
        check(turn is not None, "INVALID")
        selected = p.get("selected", turn.get("selected", []))
        check(isinstance(selected, list) and selected
              and all(string(item) for item in selected), "INVALID")
        available = {item["id"]: item for item in turn.get("suggestions", [])}
        check(set(selected) <= set(available), "INVALID")
        if turn.get("draft") and turn["draft"] in b["drafts"]:
            return b["drafts"][turn["draft"]]
        current = b["versions"][-1]["rows"]
        patches = []
        for suggestion_id in dict.fromkeys(selected):
            suggestion = available[suggestion_id]
            refs = list(suggestion.get("refs", []))
            check(all(ref in current for ref in refs), "EVIDENCE")
            if turn["at"] in current and turn["at"] not in refs:
                refs.append(turn["at"])
            patches.append(dict(id=f"interview-{turn['id']}-{suggestion_id}",
                                type="plan", text=suggestion["text"], refs=refs))
        rows = change(current, patches, b["types"], plugins=self.type_plugins)
        draft = propose(b, rows, rules=self.global_styles)
        turn["draft"] = draft["draft"]
        turn["adopted"] = list(dict.fromkeys(selected))
        return draft

    def short_plan(self, b, p):
        workspace = b.setdefault("short", {})
        plan = dict(workspace.get("plan") or {})
        changed = False
        if "segments" in p:
            check(type(p["segments"]) is int and p["segments"] > 0, "INVALID")
            changed = changed or plan.get("segments") != p["segments"]
            plan["segments"] = p["segments"]
        if "length" in p:
            check(type(p["length"]) is int and p["length"] > 0, "INVALID")
            changed = changed or plan.get("length") != p["length"]
            plan["length"] = p["length"]
        if "ending" in p:
            check(isinstance(p["ending"], str), "INVALID")
            changed = changed or plan.get("ending") != p["ending"]
            plan["ending"] = p["ending"]
        if "confirm" in p:
            check(type(p["confirm"]) is bool, "INVALID")
        if changed:
            plan["confirmed"] = False
        if p.get("confirm") is True:
            check("segments" in plan and "length" in plan and string(plan.get("ending")),
                  "INVALID")
            plan["confirmed"] = True
        elif p.get("confirm") is False:
            plan["confirmed"] = False
        check(plan, "INVALID")
        workspace["plan"] = plan
        workspace.setdefault("segments", {})
        b["short"] = workspace
        return dict(plan=plan, next=["short_segment", "short_review"])

    def short_segment(self, b, p):
        workspace = b.get("short") or {}
        plan = workspace.get("plan")
        check(isinstance(plan, dict) and plan.get("confirmed") is True, "PLAN")
        index, text = p.get("index"), p.get("text")
        check(type(index) is int and 1 <= index <= plan["segments"], "INVALID")
        check(string(text), "INVALID")
        segments = workspace.setdefault("segments", {})
        segments[str(index)] = text
        return dict(plan=plan, present=sorted(int(key) for key in segments),
                    missing=[item for item in range(1, plan["segments"] + 1)
                             if str(item) not in segments],
                    next=["short_segment", "short_review"])

    def short_review(self, b):
        workspace = b.get("short")
        check(isinstance(workspace, dict) and workspace.get("plan"), "INVALID")
        plan = workspace["plan"]
        segments = workspace.get("segments", {})
        missing = [item for item in range(1, plan["segments"] + 1)
                   if not string(segments.get(str(item)))]
        included = [(item, segments[str(item)])
                    for item in range(1, plan["segments"] + 1)
                    if string(segments.get(str(item)))]
        text = "\n\n".join(value for _, value in included)
        warnings = []
        if not plan.get("confirmed", False):
            warnings.append(dict(code="PLAN_UNCONFIRMED"))
        if missing:
            warnings.append(dict(code="MISSING_SEGMENTS", segments=missing))
        if "length" in plan and len(text) != plan["length"]:
            warnings.append(dict(code="LENGTH_MISMATCH", target=plan["length"],
                                 actual=len(text)))
        return dict(plan=plan,
                    segments=[dict(index=index, text=value) for index, value in included],
                    missing=missing, complete=not missing,
                    ready=bool(plan.get("confirmed")) and not missing,
                    text=text, warnings=warnings)

    def short_export(self, b, p):
        result = self.short_review(b)
        check(result["ready"], "PLAN")
        markdown = p.get("markdown", False)
        check(type(markdown) is bool, "INVALID")
        text = result["text"]
        if markdown:
            text = f"# {b['title']}\n\n{text}"
        return dict(text=text, plan=result["plan"], ready=True)

    def short_derive(self, db, b, user, p):
        review = self.short_review(b)
        check(review["ready"], "PLAN")
        title = p.get("title", b["title"] + "·长篇衍生")
        genre = p.get("genre", b["genre"])
        check(string(title) and string(genre), "INVALID")
        new_id = uid()
        new_book = dict(id=new_id, owner=user, title=title, genre=genre,
                        versions=[snapshot({})], types={}, drafts={}, tasks={}, audit=[])
        db["books"][new_id] = new_book
        patches = [dict(id=f"ch-{index}", type="chapter", order=index, volume=1,
                        title=f"第{index}章", text=item["text"])
                   for index, item in enumerate(review["segments"], 1)]
        rows = change({}, patches, {}, plugins=self.type_plugins)
        draft = propose(new_book, rows, rules=self.global_styles)
        return dict(derived_book=new_id, title=title, genre=genre, draft=draft["draft"],
                    preview=draft["preview"], status=draft["status"],
                    next=["draft", "open"])

    def plugins_view(self, b):
        state = b.get("plugin_state", {})
        return dict(
            plugins=[dict(id=plugin["id"], version=plugin["version"], kind=plugin["kind"],
                          capabilities=plugin["capabilities"], books=plugin["books"],
                          enabled=bool(state.get(plugin["id"], False)))
                     for plugin in self.plugins.values()],
            diagnostics=b.get("plugin_log", [])[-50:],
            errors=list(self.plugin_errors),
        )

    def plugin_toggle(self, b, p):
        plugin_id, enabled = p.get("plugin"), p.get("enabled")
        check(plugin_id in self.plugins, "INVALID")
        check(type(enabled) is bool, "INVALID")
        state = b.setdefault("plugin_state", {})
        state[plugin_id] = enabled
        return dict(plugin=plugin_id, enabled=enabled, next=["plugin_run"])

    def plugin_failure(self, b, plugin, base, code, detail):
        log = b.setdefault("plugin_log", [])
        entry = dict(seq=len(log) + 1, plugin=plugin["id"], kind=plugin["kind"],
                     status="error", code=code, detail=str(detail)[:500],
                     book=b["id"], version=base)
        log.append(entry)
        if len(log) > 200:
            del log[:-200]
        return dict(status="error", code=code, reason=str(detail)[:500],
                    retryable=False, plugin=plugin["id"], next=["plugins"])

    def plugin_run(self, b, base, p):
        plugin_id = p.get("plugin")
        check(plugin_id in self.plugins, "INVALID")
        plugin = self.plugins[plugin_id]
        state = b.get("plugin_state", {})
        if not state.get(plugin_id, False):
            return self.plugin_failure(b, plugin, base, "DENIED", "Plugin is disabled")
        if "*" not in plugin["books"] and b["id"] not in plugin["books"]:
            return self.plugin_failure(b, plugin, base, "DENIED",
                                       "Plugin is not authorized for this book")
        query = p.get("query", "")
        check(isinstance(query, str), "INVALID")
        context = dict(contract=1, plugin=plugin["id"], plugin_version=plugin["version"],
                       kind=plugin["kind"], capabilities=plugin["capabilities"],
                       book=b["id"], book_version=base, query=query)
        if "read:official" in plugin["capabilities"]:
            context["records"] = b["versions"][base]["rows"]
        if self.plugin_runner is None:
            return self.plugin_failure(b, plugin, base, "PLUGIN_UNAVAILABLE",
                                       "No plugin runner is configured")
        result = self.plugin_runner(plugin, context)
        if not result.get("ok"):
            return self.plugin_failure(b, plugin, base,
                                       result.get("code", "PLUGIN_CRASH"),
                                       result.get("detail", ""))
        output = result.get("output")
        allowed = {"report", "results", "warnings", "text", "changes", "usage"}
        if not isinstance(output, dict) or not set(output) <= allowed:
            return self.plugin_failure(b, plugin, base, "PLUGIN_OUTPUT",
                                       "Invalid plugin output fields")
        try:
            check_secrets(output, "SECRET")
        except Fault as error:
            return self.plugin_failure(b, plugin, base, error.args[0], error.args[1])
        log = b.setdefault("plugin_log", [])
        log.append(dict(seq=len(log) + 1, plugin=plugin["id"], kind=plugin["kind"],
                        status="ok", code=None, detail="", book=b["id"], version=base))
        if len(log) > 200:
            del log[:-200]
        return dict(plugin=plugin["id"], kind=plugin["kind"], output=output,
                    next=["plugin_run"])

    def rule_version(self, b, base, record_id):
        current = b["versions"][base]["rows"].get(record_id)
        for index in range(base, 0, -1):
            if b["versions"][index - 1]["rows"].get(record_id) != current:
                return index
        return 0

    def style_test(self, b, base, p):
        text = p.get("text")
        check(isinstance(text, str) and text.strip(), "INVALID")
        revision = p.get("revision")
        check(revision is None or isinstance(revision, str), "INVALID")
        target = p.get("target")
        check(target is None or string(target), "INVALID")
        scene = p.get("scene")
        check(scene is None or isinstance(scene, str), "INVALID")
        rows = b["versions"][base]["rows"]
        rules = []
        for record in rows.values():
            if record["type"] not in ("style", "rule") or not record.get("enabled", True):
                continue
            if "scene" in record and record.get("scene") != scene:
                continue
            if target is not None:
                if record["type"] == "style" and record.get("source", target) != target:
                    continue
            elif record["type"] == "style" and "source" in record:
                continue
            rules.append(record)
        for record in self.global_styles:
            if not record.get("enabled", True):
                continue
            if "scene" in record and record.get("scene") != scene:
                continue
            rules.append(record)
        known_ids = {record["id"] for record in rules}

        def issues_for(value):
            issues = style_issues(value, rules, target or "__sample__")
            for issue in issues:
                ids = [issue["rule"]]
                if "previous" in issue:
                    ids.append(issue["previous"])
                issue["sources"] = [item for item in ids if item in rows or item in known_ids]
                issue["verified"] = len(issue["sources"]) == len(ids)
                issue["assessment"] = "有正式依据" if issue["verified"] else "待核实"
            return issues

        hits = issues_for(text)
        result = dict(
            rules=[dict(id=record["id"], type=record["type"],
                        scope=record.get("scope") or ("chapter" if "source" in record else "book"),
                        version=(record.get("version", 0) if record.get("scope") == "global"
                                 else self.rule_version(b, base, record["id"])),
                        preferences=record.get("preferences", {}),
                        ban=record.get("ban", []),
                        contradictions=record.get("contradictions", []),
                        scene=record.get("scene"),
                        text=record["text"]) for record in rules],
            hits=hits, warnings=hits,
            sources=sorted({item for issue in hits for item in issue["sources"]}),
        )
        if revision is not None:
            after = issues_for(revision)
            def issue_key(issue):
                return (issue.get("paragraph"), issue.get("fragment"),
                        issue.get("conflict"), issue.get("rule"))
            after_keys = {issue_key(issue) for issue in after}
            before_keys = {issue_key(issue) for issue in hits}
            result.update(
                revision_hits=after,
                comparison=dict(
                    resolved=[issue for issue in hits if issue_key(issue) not in after_keys],
                    remaining=[issue for issue in hits if issue_key(issue) in after_keys],
                    introduced=[issue for issue in after if issue_key(issue) not in before_keys],
                ),
            )
        return result

    def record_usage(self, b, t, role, target, config, usage, kind):
        ledger = b.setdefault("usage", [])
        entry = dict(
            task=t["task"], step=t["step"], role=role, assistant=config["name"],
            model=config["model"], chapter=target,
            usage=usage if isinstance(usage, dict) else None,
            cost=usage_cost(usage), kind=kind, attempt=t.get("attempts", 0),
        )
        entry["seq"] = len(ledger) + 1
        ledger.append(entry)
        return entry

    def budget_exceeded(self, b, t, target):
        budget = t.get("budget") or {}
        entries = [entry for entry in b.get("usage", []) if entry["task"] == t["task"]]
        task_costs = [entry["cost"] for entry in entries if entry["cost"] is not None]
        chapter_costs = [entry["cost"] for entry in entries
                         if entry["chapter"] == target and entry["cost"] is not None]
        exceeded = {}
        if budget.get("chapter") is not None and sum(chapter_costs) >= budget["chapter"]:
            exceeded["chapter"] = dict(limit=budget["chapter"], used=sum(chapter_costs))
        if budget.get("task") is not None and sum(task_costs) >= budget["task"]:
            exceeded["task"] = dict(limit=budget["task"], used=sum(task_costs))
        return exceeded

    def usage_summary(self, b, task, target):
        entries = [entry for entry in b.get("usage", []) if entry["task"] == task]
        return dict(
            task_known=sum(entry["cost"] for entry in entries if entry["cost"] is not None),
            chapter_known=sum(entry["cost"] for entry in entries
                              if entry["chapter"] == target and entry["cost"] is not None),
            unknown=sum(1 for entry in entries if entry["cost"] is None),
        )

    def task(self, b, op, p, base, caps=None):
        def target_at(task):
            targets = task.get("targets")
            if targets:
                return targets[min(task["step"], len(targets) - 1)]
            return task["target"]

        if op == "start":
            old = b["versions"][-1]["rows"]
            stage = p.get("stage", "staged")
            check(stage in ("auto", "staged"), "INVALID")
            chapters = p.get("chapters")
            if chapters is not None:
                check(isinstance(chapters, list) and chapters
                      and all(string(chapter) for chapter in chapters)
                      and len(set(chapters)) == len(chapters), "INVALID")
                check("mode" not in p and "span" not in p, "INVALID")
                check(all(chapter in old and old[chapter]["type"] == "chapter"
                          for chapter in chapters), "INVALID")
                if "target" in p:
                    check(p["target"] == chapters[0], "INVALID")
                target = chapters[0]
                route = EDIT * len(chapters)
                targets = [chapter for chapter in chapters for _ in EDIT]
            else:
                target = p.get("target")
                check(string(target), "INVALID")
                route = EDIT if p.get("edit") else list(ROLES)
                targets = [target] * len(route)
            candidate_chain = p.get("candidate_chain", False)
            check(type(candidate_chain) is bool, "INVALID")
            if chapters is None:
                check(candidate_chain is False, "INVALID")
            t = dict(task=uid(), seq=len(b["tasks"]) + 1,
                     base=base, route=route, targets=targets, stage=stage, step=0,
                     status="running", ticket=uid(), reports=[], target=target, attempts=0,
                     staff={role:self.book_staff(b["id"], role) for role in dict.fromkeys(route)},
                     rows=old, goal=p.get("goal", ""),
                     chapters=list(chapters) if chapters is not None else None,
                     candidate_chain=candidate_chain, candidate_dependencies=[])
            if chapters is not None:
                t["context_rows"] = old
            check(string(t["target"]) and isinstance(t["goal"], str))
            if "budget" in p:
                t["budget"] = task_budget(p["budget"])
            else:
                t["budget"] = {}
            check(not any(value == 0 for value in t["budget"].values()), "BUDGET")
            if "mode" in p:
                mode = p["mode"]
                chapter = t["rows"].get(t["target"])
                check(mode in ("new", "append", "range", "replace"))
                check(chapter is None if mode == "new" else chapter and chapter["type"] == "chapter")
                t["mode"] = mode
                if mode == "range":
                    a, end = p["span"]
                    check(type(a) is type(end) is int and 0 <= a <= end <= len(chapter["text"]))
                    t["span"] = [a, end]
                else:
                    check("span" not in p)
            else:
                check("span" not in p)
            b["tasks"][t["task"]] = t
        else:
            check(op in ("checkpoint", "submit", "retry", "cancel", "pause", "resume", "fail"), "OP")
            t = b["tasks"][p["task"]]
            if op != "checkpoint":
                check(op == "cancel" or t["base"] == base, "STALE")
                check(t["status"] in ("running", "paused"), "TERMINAL")
                check(t["step"] == p["step"] and secrets.compare_digest(t["ticket"], p["ticket"]), "TICKET")
                t["ticket"] = uid()
                if op == "fail":
                    check(t["status"] == "running" and p["reason"] in ("timeout", "model", "invalid"))
                    role = t["route"][t["step"]]
                    target = target_at(t)
                    self.record_usage(b, t, role, target, t["staff"][role],
                                      p.get("usage"), "failure")
                    exceeded = self.budget_exceeded(b, t, target)
                    t.update(status="paused", failure=p["reason"])
                    if exceeded:
                        t["budget_exceeded"] = exceeded
                elif op in ("cancel", "pause", "resume"):
                    check(op == "cancel" or (op == "resume") == (t["status"] == "paused"))
                    if op == "resume":
                        if t.get("failure") == "budget" or t.get("budget_exceeded") or "budget" in p:
                            check(caps is not None and caps.get("confirm") is True,
                                  "CONFIRMATION_REQUIRED")
                        if "budget" in p:
                            t["budget"] = task_budget(p["budget"], t.get("budget"))
                        elif t.get("failure") == "budget":
                            check(False, "BUDGET")
                        check(not self.budget_exceeded(b, t, target_at(t)), "BUDGET")
                        if t.get("failure") == "budget":
                            t["failure"] = None
                        if t.get("budget_exceeded"):
                            t.pop("budget_exceeded", None)
                    t["status"] = {"cancel":"cancelled", "pause":"paused", "resume":"running"}[op]
                else:
                    check(t["status"] == "running", "PAUSED")
                    role = t["route"][t["step"]]
                    target = target_at(t)
                    config = t["staff"][role]
                    if op == "retry":
                        check(t["attempts"] < 2 and p["reason"] in ("timeout", "busy"), "RETRY")
                        t["attempts"] += 1
                        t["failure"] = p["reason"]
                        self.record_usage(b, t, role, target, config, p.get("usage"), "retry")
                        exceeded = self.budget_exceeded(b, t, target)
                        if exceeded:
                            t.update(status="paused", failure="budget", budget_exceeded=exceeded)
                    else:
                        check("error" not in p and string(p["report"]), "EMPTY")
                        patches = p.get("changes", [])
                        check(isinstance(patches, list) and (not patches or config["write"]), "DENIED")
                        work = t.get("context_rows", t["rows"])
                        if role in ("写作", "编辑"):
                            check(len(patches) == 1 and isinstance(patches[0].get("text"), str), "EMPTY")
                            check(string(patches[0]["text"])
                                  or (patches[0].get("mode") == "range" and patches[0]["text"] == ""),
                                  "EMPTY")
                            check(patches[0].get("type", "chapter") == "chapter", "DENIED")
                            if role == "写作" and "mode" in t:
                                expected = "replace" if t["mode"] == "new" else t["mode"]
                                check(patches[0].get("mode", "replace") == expected and
                                      patches[0].get("span") == t.get("span"), "DENIED")
                            if role == "编辑" and "editable" in t:
                                left, right = patches[0].get("span", (None, None))
                                check(type(left) is type(right) is int and
                                      t["editable"][0] <= left <= right <= t["editable"][1], "DENIED")
                        if role == "写作" and t.get("mode") in ("append", "range"):
                            start = t["span"][0] if "span" in t else len(work[target]["text"])
                            t["editable"] = [start, start + len(patches[0]["text"])]
                        if "context_rows" in t:
                            t["context_rows"] = change(
                                work, patches, b["types"], role, target, self.type_plugins)
                        t["rows"] = change(t["rows"], patches, b["types"], role, target, self.type_plugins)
                        t["reports"].append(dict(role=role, report=p["report"], verified=False,
                                                 assessment="待核实", assistant=config["name"],
                                                 model=config["model"], usage=p.get("usage"),
                                                 chapter=target))
                        self.record_usage(b, t, role, target, config, p.get("usage"), "report")
                        t.update(step=t["step"]+1, attempts=0, failure=None)
                        t.pop("budget_exceeded", None)
                        next_target = target_at(t)
                        if "context_rows" in t and next_target != target:
                            if t["candidate_chain"]:
                                t["candidate_dependencies"].append(dict(
                                    chapter=next_target, depends_on=sorted(set(t["targets"][:t["step"]])),
                                ))
                                t["context_rows"] = t["rows"]
                            else:
                                t["context_rows"] = b["versions"][t["base"]]["rows"]
                            t.pop("editable", None)
                        exceeded = self.budget_exceeded(b, t, target)
                        if exceeded and t["step"] < len(t["route"]):
                            t.update(status="paused", failure="budget", budget_exceeded=exceeded)
                        elif t["step"] == len(t["route"]):
                            dependencies = []
                            for dependency in t["candidate_dependencies"]:
                                dependencies.append(dict(
                                    chapter=dependency["chapter"],
                                    depends_on=dependency["depends_on"],
                                    snapshot={record_id: t["rows"][record_id]
                                              for record_id in dependency["depends_on"]},
                                ))
                            d = propose(b, t["rows"], rules=self.global_styles,
                                        dependencies=dependencies, source_task=t["task"])
                            t.update(status="pending", draft=d["draft"])
                            if exceeded:
                                t["budget_exceeded"] = exceeded
        role = t["route"][t["step"]] if t["step"] < len(t["route"]) else None
        target = target_at(t)
        out = {k:v for k,v in t.items() if k not in ("staff", "context_rows")}
        if t.get("chapters") and not t["candidate_chain"]:
            out["reports"] = [report for report in t["reports"]
                              if report.get("chapter") == target]
        out["rows"] = {
            k: r for k, r in t.get("context_rows", t["rows"]).items()
            if (r["type"] not in ("style", "rule") or r.get("enabled", True))
            and (r["type"] != "style" or r.get("source", target) == target)
        }
        official = b["versions"][t["base"]]["rows"]
        target_record = out["rows"].get(target, {})
        for rule in self.global_styles:
            if (rule.get("enabled", True)
                    and ("scene" not in rule or rule.get("scene") == target_record.get("scene"))):
                out["rows"][rule["id"]] = rule
        out.update(target=target, role=role, event=digest([t["task"], t["ticket"]]),
                   defaults={k:r for k,r in official.items() if r["type"] in ("brief", "idea")},
                   style_version=t["base"],
                   styles=[k for k,r in out["rows"].items() if r["type"] in ("style", "rule")],
                   warnings=review(out["rows"], target, official, self.global_styles),
                   usage=self.usage_summary(b, t["task"], target))
        if t.get("budget_exceeded"):
            out["warnings"] = list(out["warnings"]) + [
                dict(code="BUDGET", exceeded=t["budget_exceeded"]),
            ]
        if t["base"] != len(b["versions"])-1 and t["status"] in ("running", "paused"):
            out.update(status="stale", next=["cancel", "start"])
        elif t["status"] == "running":
            out.update(assistant=t["staff"][role], next=["submit", "pause", "cancel"])
            if t["attempts"] < 2:
                out["next"].append("retry")
        elif t["status"] == "paused":
            out.update(next=["resume", "cancel"])
        elif t["status"] == "pending":
            if t["base"] != len(b["versions"]) - 1:
                out.update(status="stale", next=["rebase"])
            else:
                out.update(next=["draft"])
        elif t["status"] == "completed":
            out.update(next=["open"])
        elif t["status"] in ("rejected", "superseded"):
            out.update(next=["draft"])
        return out
