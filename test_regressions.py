"""Regression coverage for the pre-install multi-agent review findings."""
import json
import tempfile
import unittest
from pathlib import Path

from backend import Harness, JsonLines, engine, uid


class LinkedWriter:
    def generate(self, context):
        target = context["target"]
        if context["role"] == "写作":
            text = {"c1": "甲已死", "c2": "根据甲已死举行葬礼"}[target]
            return dict(report="写", changes=[dict(id=target, type="chapter", text=text)])
        if context["role"] == "编辑":
            return dict(report="润", changes=[dict(
                id=target, mode="range", span=[0, 1],
                text=context["rows"][target]["text"][0])])
        if context["role"] == "记忆管理":
            return dict(report="记", changes=[dict(
                id="s-" + target, type="summary", text="摘要",
                source=target, quote=context["rows"][target]["text"][0])])
        return dict(report=context["role"])


class Regression(unittest.TestCase):
    adapter = Harness

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.path = Path(tmp.name) / "novel.sqlite"
        self.app = engine(self.path)
        self.author = ("a", "*", "author")
        self.book = None
        self.book = self.call("create", title="雨")["book"]

    def call(self, op, base=0, key=None, book=None, confirm=True, who=None, **params):
        harness = self.adapter(self.app, who or self.author, confirm=confirm)
        request = dict(contract=1, op=op,
                       book=self.book if book is None else book,
                       base=base, key=key or uid(), params=params)
        if isinstance(harness, JsonLines):
            return json.loads(harness.line(json.dumps(request, ensure_ascii=False)))
        return harness.call(request)

    def save(self, *changes, base=0):
        draft = self.call("propose", base=base, changes=list(changes))
        self.assertEqual(draft["status"], "pending", draft)
        approved = self.call("approve", base=draft["base"], draft=draft["draft"],
                             preview=draft["preview"])
        self.assertEqual(approved["status"], "approved", approved)
        return approved["version"]

    def linked_draft(self, version):
        started = self.call("start", version, chapters=["c1", "c2"], stage="auto",
                            candidate_chain=True)
        done = self.adapter(self.app, self.author).run_task(
            self.book, started["task"], {"manual": LinkedWriter()})
        self.assertEqual(done["status"], "pending", done)
        return self.call("draft", draft=done["draft"])

    def test_dependency_rewrite_requires_rereview(self):
        version = self.save(
            dict(id="c1", type="chapter", order=1, text="一"),
            dict(id="c2", type="chapter", order=2, text="二"),
        )

        draft = self.linked_draft(version)
        self.assertTrue(draft["dependencies"])

        safe_changes = [dict(item["after"],
                             text="根据甲已死安排追悼会" if item["after"]["id"] == "c2"
                             else item["after"]["text"])
                        for item in draft["changes"]]
        replacement = self.call("rewrite", draft["base"], draft=draft["draft"],
                                preview=draft["preview"], changes=safe_changes)
        self.assertEqual(replacement["status"], "pending", replacement)
        self.assertTrue(replacement["dependencies"])
        draft = replacement

        changes = []
        for item in draft["changes"]:
            record = item["after"]
            if record["id"] == "c1":
                record = dict(record, text="甲未死")
            changes.append(record)
        rewritten = self.call("rewrite", draft["base"], draft=draft["draft"],
                              preview=draft["preview"], changes=changes)
        self.assertEqual(rewritten["code"], "DEPENDENCY_REVIEW")
        self.assertEqual(self.call("draft", draft=draft["draft"])["status"], "pending")
        self.assertEqual(self.call("open")["version"], version)

        approved = self.call("approve", draft["base"], draft=draft["draft"],
                             preview=draft["preview"])
        self.assertEqual(approved["status"], "approved")

    def test_dependency_survives_rebase(self):
        version = self.save(
            dict(id="c1", type="chapter", order=1, text="一"),
            dict(id="c2", type="chapter", order=2, text="二"),
        )
        draft = self.linked_draft(version)
        version = self.save(dict(id="note", type="note", text="独立修改"), base=version)
        rebased = self.call("rebase", version, draft=draft["draft"], preview=draft["preview"])
        self.assertEqual(rebased["status"], "pending", rebased)
        self.assertTrue(rebased["dependencies"])

        changes = [dict(item["after"],
                        text="甲未死" if item["after"]["id"] == "c1" else item["after"]["text"])
                   for item in rebased["changes"]]
        rewritten = self.call("rewrite", rebased["base"], draft=rebased["draft"],
                              preview=rebased["preview"], changes=changes)
        self.assertEqual(rewritten["code"], "DEPENDENCY_REVIEW")
        self.assertEqual(self.call("draft", draft=rebased["draft"])["status"], "pending")

    def test_budget_resume_requires_author_confirmation(self):
        started = self.call("start", target="c", edit=True, budget={"task": 10})
        paused = self.call("retry", task=started["task"], step=started["step"],
                           ticket=started["ticket"], reason="timeout",
                           usage={"total_tokens": 11})
        self.assertEqual((paused["status"], paused["failure"]), ("paused", "budget"))
        token = {k: paused[k] for k in ("task", "step", "ticket")}
        bypass = self.call("resume", confirm=False, budget={"task": None}, **token)
        self.assertEqual(bypass["code"], "CONFIRMATION_REQUIRED")
        still_paused = self.call("checkpoint", task=started["task"])
        self.assertEqual(still_paused["status"], "paused")
        token = {k: still_paused[k] for k in ("task", "step", "ticket")}
        resumed = self.call("resume", budget={"task": 20}, **token)
        self.assertEqual(resumed["status"], "running")
        self.assertEqual(resumed["budget"], {"task": 20})

    def test_zero_budget_is_rejected_before_model_dispatch(self):
        result = self.call("start", target="c", edit=True, budget={"task": 0})
        self.assertEqual(result["code"], "BUDGET")
        self.assertEqual(self.call("tasks")["total"], 0)
        result = self.call("start", target="c", edit=True, budget={"chapter": 0})
        self.assertEqual(result["code"], "BUDGET")
        self.assertEqual(self.call("tasks")["total"], 0)

    def test_private_wizard_and_global_style_review(self):
        wizard = self.call("wizard", draft={"pov": "未公开构思"})
        self.assertEqual(wizard["status"], "ok")
        reader = self.call("open", who=("r", [self.book], "reader"))
        self.assertNotIn("wizard", reader)
        author = self.call("open")
        self.assertEqual(author["wizard"]["draft"]["pov"], "未公开构思")

        self.app = engine(self.path, {"globalStyles": [
            dict(id="g", type="style", text="避免春字", ban=["春"]),
        ]})
        proposal = self.call("propose", changes=[
            dict(id="c", type="chapter", order=1, text="春雨"),
        ])
        self.assertEqual(proposal["status"], "pending", proposal)
        self.assertEqual(proposal["warnings"][0]["rule"], "global:g")
        self.assertTrue(proposal["warnings"][0]["verified"])
        reviewed = self.call("review", target="c", changes=[
            dict(id="c", type="chapter", order=1, text="春雨"),
        ])
        self.assertEqual(reviewed["status"], "ok", reviewed)
        self.assertEqual(reviewed["sources"], ["global:g"])

    def test_failure_usage_is_recorded(self):
        started = self.call("start", target="c", edit=True)
        failed = self.call("fail", task=started["task"], step=started["step"],
                           ticket=started["ticket"], reason="model",
                           usage={"total_tokens": 11})
        self.assertEqual(failed["status"], "paused")
        usage = self.call("usage", task=started["task"])
        self.assertEqual(usage["totals"], {"known": 11, "unknown": 0, "count": 1})
        self.assertEqual(usage["entries"][0]["kind"], "failure")

    def test_global_rule_is_not_duplicated_or_spoofed(self):
        self.app = engine(self.path, {"globalStyles": [
            dict(id="g", type="style", text="全局禁雪", ban=["雪"]),
        ]})
        version = self.save(dict(id="c", type="chapter", order=1, text="雪"))
        started = self.call("start", version, target="c", edit=True)
        hits = [warning for warning in started["warnings"]
                if warning.get("rule") == "global:g"]
        self.assertEqual(len(hits), 1, started["warnings"])
        self.assertTrue(hits[0]["verified"])
        self.assertEqual(started["rows"]["global:g"]["text"], "全局禁雪")

        spoof = self.call("propose", version, changes=[
            dict(id="global:g", type="style", text="伪造全局", ban=["火"]),
        ])
        self.assertEqual(spoof["code"], "RESERVED_ID")
        self.assertNotIn("global:g", self.call("open")["records"])

    def test_invalid_model_output_keeps_reported_usage(self):
        started = self.call("start", target="c")

        class InvalidModel:
            def generate(self, context):
                return dict(report="越权输出", changes=[
                    dict(id="c", type="chapter", order=1, text="不应写入"),
                ], usage={"total_tokens": 7})

        result = self.adapter(self.app, self.author).run_step(
            self.book, started["task"], {"manual": InvalidModel()})
        self.assertEqual((result["status"], result["code"]), ("error", "MODEL"))
        usage = self.call("usage", task=started["task"])
        self.assertEqual(usage["totals"], {"known": 7, "unknown": 0, "count": 1})
        self.assertEqual(usage["entries"][0]["kind"], "failure")

    def test_structural_failure_preserves_usage(self):
        for payload in (
            dict(report="", usage={"total_tokens": 9}),
            dict(report="含额外字段", illegal=True, usage={"total_tokens": 8}),
        ):
            with self.subTest(payload=payload):
                started = self.call("start", target="c")

                class InvalidModel:
                    def generate(self, context):
                        return payload

                result = self.adapter(self.app, self.author).run_step(
                    self.book, started["task"], {"manual": InvalidModel()})
                self.assertEqual((result["status"], result["code"]), ("error", "MODEL"))
                usage = self.call("usage", task=started["task"])
                self.assertEqual(usage["totals"]["known"], payload["usage"]["total_tokens"])
                self.assertEqual(usage["entries"][0]["kind"], "failure")

    def test_domain_rejection_pauses_and_preserves_usage(self):
        started = self.call("start", target="c", budget={"task": 3})

        class SequenceModel:
            def __init__(self):
                self.calls = 0

            def generate(self, context):
                self.calls += 1
                if self.calls == 1:
                    return dict(report="总编剧", usage={"total_tokens": 1})
                return dict(report="策划", changes=[
                    dict(id="global:x", type="style", text="伪造规则"),
                ], usage={"total_tokens": 5})

        model = SequenceModel()
        first = self.adapter(self.app, self.author).run_step(
            self.book, started["task"], {"manual": model})
        self.assertEqual(first["role"], "策划")
        second = self.adapter(self.app, self.author).run_step(
            self.book, started["task"], {"manual": model})
        self.assertEqual((second["status"], second["code"]), ("error", "MODEL"))
        self.assertEqual(second["failure"], "invalid")
        checkpoint = self.call("checkpoint", task=started["task"])
        self.assertEqual(checkpoint["status"], "paused")
        usage = self.call("usage", task=started["task"])
        self.assertEqual(usage["totals"], {"known": 6, "unknown": 0, "count": 2})
        self.assertEqual(model.calls, 2)


class JsonLinesRegression(Regression):
    adapter = JsonLines
