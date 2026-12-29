"""Shared contract scenarios for every local adapter entry.

The same request sequence runs through direct Harness, JsonLines, the DSH
process bridge, and the loopback Web author workspace. Capability differences
are asserted explicitly rather than skipped: an adapter without a trusted
author channel must fail closed, and an adapter without model/resume support
must reject creative tasks with a stable error code.
"""
import json
import os
import subprocess
import sys
import tempfile
import unittest
from http.client import HTTPConnection
from pathlib import Path
from threading import Thread

from backend import Harness, JsonLines, engine, uid
from web_server import make_server

ROOT = Path(__file__).resolve().parent
BRIDGE = ROOT / "dsh_bridge.py"
CHAPTER = dict(id="c", type="chapter", order=1, text="春雨")


class Adapter:
    decision = "allowed"
    decision_error = None
    tasks = "available"
    task_errors = {"CAPABILITY"}

    def __init__(self, root):
        self.root = root
        self.path = root / "novel.sqlite"

    def close(self):
        pass

    def raw(self, request):
        raise NotImplementedError

    def call(self, op, **fields):
        request = dict(contract=1, op=op)
        for key in ("book", "base", "key", "params"):
            if key in fields:
                request[key] = fields[key]
        return self.raw(request)


class LocalAdapter(Adapter):
    harness = Harness

    def __init__(self, root, confirm=True):
        super().__init__(root)
        self.app = engine(self.path)
        self.confirm = confirm
        self.decision = "allowed" if confirm else "confirmation_required"
        self.decision_error = "CONFIRMATION_REQUIRED"
        self.principal = ("a", "*", "author")

    def raw(self, request):
        harness = self.harness(self.app, self.principal, confirm=self.confirm)
        if isinstance(harness, JsonLines):
            return json.loads(harness.line(json.dumps(request, ensure_ascii=False)))
        return harness.call(request)

    def external_approve(self, book, draft, base):
        harness = Harness(self.app, self.principal, confirm=True)
        return harness.call(dict(contract=1, op="approve", book=book, base=base, key=uid(),
                                 params=dict(draft=draft["draft"], preview=draft["preview"])))


class JsonAdapter(LocalAdapter):
    harness = JsonLines

    def raw_payload(self, data):
        harness = self.harness(self.app, self.principal, confirm=self.confirm)
        return json.loads(harness.line(data))


class UnconfirmedAdapter(LocalAdapter):
    def __init__(self, root):
        super().__init__(root, confirm=False)


class DshBridgeAdapter(Adapter):
    decision = "denied"
    decision_error = "DENIED"

    def raw(self, request):
        return self.raw_payload(json.dumps(request, ensure_ascii=False).encode("utf-8"))

    def raw_payload(self, data):
        env = dict(os.environ, NOVEL_DB=str(self.path), HOME=str(self.root))
        proc = subprocess.run(
            [sys.executable, "-B", str(BRIDGE)],
            input=data,
            env=env, cwd=ROOT, timeout=10, capture_output=True, check=True,
        )
        assert proc.stderr == b"", proc.stderr
        assert proc.stdout.count(b"\n") == 1, proc.stdout
        return json.loads(proc.stdout.decode("utf-8"))

    def external_approve(self, book, draft, base):
        harness = Harness(engine(self.path), (str(os.getuid()), "*", "author"), confirm=True)
        return harness.call(dict(contract=1, op="approve", book=book, base=base, key=uid(),
                                 params=dict(draft=draft["draft"], preview=draft["preview"])))


class WebAdapter(Adapter):
    decision = "allowed"
    tasks = "unavailable"
    task_errors = {"DENIED", "CAPABILITY"}

    def __init__(self, root):
        super().__init__(root)
        (root / "web").mkdir(exist_ok=True)
        self.server = make_server(self.path, 0, root / "web")
        self.thread = Thread(target=self.server.serve_forever, args=(0.01,))
        self.thread.start()
        self.port = self.server.server_port
        self.headers = {
            "Origin": f"http://127.0.0.1:{self.port}",
            "Content-Type": "application/json",
            "X-Novel-Client": "workspace",
        }

    def close(self):
        self.server.shutdown()
        self.thread.join()
        self.server.server_close()

    def raw(self, request):
        return self.raw_payload(json.dumps(request, ensure_ascii=False).encode("utf-8"))

    def raw_payload(self, data):
        conn = HTTPConnection("127.0.0.1", self.port, timeout=5)
        try:
            conn.request("POST", "/api", data, self.headers)
            response = conn.getresponse()
            return json.loads(response.read().decode("utf-8"))
        finally:
            conn.close()


class ContractScenarios:
    adapter_cls = None

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.adapter = self.adapter_cls(Path(tmp.name))
        self.addCleanup(self.adapter.close)

    def create(self, title="雨"):
        result = self.adapter.call("create", base=0, key=uid(), params={"title": title})
        self.assertEqual(result["status"], "ok", result)
        return result["book"]

    def draft(self, book, changes, base=0):
        result = self.adapter.call("propose", book=book, base=base, key=uid(),
                                   params={"changes": changes})
        self.assertEqual(result["status"], "pending", result)
        return result

    def authorize(self, book, draft, base=0):
        if self.adapter.decision == "allowed":
            result = self.adapter.call("approve", book=book, base=base, key=uid(),
                                       params={"draft": draft["draft"], "preview": draft["preview"]})
        else:
            result = self.adapter.external_approve(book, draft, base)
        self.assertEqual(result["status"], "approved", result)
        self.assertEqual(result["version"], base + 1, result)
        return result

    def test_handshake_is_consistent(self):
        hello = self.adapter.raw({"contract": 1, "op": "hello"})
        self.assertEqual(hello["contract"], 1)
        self.assertEqual(hello["status"], "ok")
        self.assertEqual(hello["mode"], "poll")
        self.assertEqual(hello["scope"], "*")
        caps = hello["capabilities"]
        self.assertEqual(set(caps), {"confirm", "model", "resume", "stream"})
        self.assertIs(caps["stream"], False)
        self.assertEqual(set(hello["degraded"]), {k for k, v in caps.items() if not v})

        incompatible = self.adapter.raw({"contract": 2, "op": "hello"})
        self.assertEqual(incompatible["status"], "error")
        self.assertEqual(incompatible["code"], "CONTRACT")

    def test_books_are_isolated_and_drafts_cannot_cross_books(self):
        first = self.create("雨")
        second = self.create("雨")
        self.assertNotEqual(first, second)
        d1 = self.draft(first, [CHAPTER])
        d2 = self.draft(second, [dict(CHAPTER, text="雪")])
        self.assertNotEqual(d1["draft"], d2["draft"])
        first_drafts = self.adapter.call("drafts", book=first, params={"status": "pending"})
        second_drafts = self.adapter.call("drafts", book=second, params={"status": "pending"})
        self.assertEqual([item["draft"] for item in first_drafts["drafts"]], [d1["draft"]])
        self.assertEqual([item["draft"] for item in second_drafts["drafts"]], [d2["draft"]])
        comparison = self.adapter.call("compare", book=first, params={"drafts": [d1["draft"]]})
        self.assertTrue(comparison["same_base"])
        self.assertEqual(comparison["conflicts"], [])

        leaked = self.adapter.call("draft", book=first, params={"draft": d2["draft"]})
        self.assertEqual(leaked["status"], "error")
        self.assertIn(leaked["code"], {"DENIED", "INVALID"})

        self.authorize(first, d1)
        opened = self.adapter.call("open", book=first, params={})
        self.assertEqual(opened["version"], 1)
        self.assertEqual(opened["records"]["c"]["text"], "春雨")
        other = self.adapter.call("open", book=second, params={})
        self.assertEqual(other["version"], 0)
        self.assertEqual(other["records"], {})

        self.authorize(second, d2)
        self.assertEqual(self.adapter.call("open", book=second, params={})["records"]["c"]["text"], "雪")
        self.assertEqual(self.adapter.call("open", book=first, params={})["records"]["c"]["text"], "春雨")
        listed = self.adapter.call("list", params={})
        self.assertEqual({b["book"] for b in listed["books"]}, {first, second})

    def test_proposal_replay_stale_and_search(self):
        book = self.create()
        key = uid()
        params = {"changes": [CHAPTER]}
        first = self.adapter.call("propose", book=book, base=0, key=key, params=params)
        self.assertEqual(first["status"], "pending")
        self.assertEqual(self.adapter.call("propose", book=book, base=0, key=key, params=params), first)
        reused = self.adapter.call("propose", book=book, base=0, key=key,
                                   params={"changes": [dict(CHAPTER, text="雪")]})
        self.assertEqual(reused["status"], "error")
        self.assertEqual(reused["code"], "KEY_REUSED")

        draft = self.adapter.call("draft", book=book, params={"draft": first["draft"]})
        self.assertEqual(draft["status"], "pending")
        self.assertEqual(self.adapter.call("open", book=book, params={})["version"], 0)

        self.authorize(book, first)
        stale = self.adapter.call("propose", book=book, base=0, key=uid(),
                                  params={"changes": [dict(CHAPTER, id="d", order=2)]})
        self.assertEqual(stale["status"], "error")
        self.assertEqual(stale["code"], "STALE")

        found = self.adapter.call("search", book=book, params={"keyword": "春"})
        self.assertEqual(found["version"], 1)
        self.assertEqual(found["sources"], ["c"])
        self.assertEqual(found["records"], [CHAPTER])

    def test_author_decisions_fail_closed_or_apply(self):
        book = self.create()
        draft = self.draft(book, [
            CHAPTER,
            dict(id="m", type="thread", source="c", text="伏笔", quote="雨"),
        ])
        approve = self.adapter.call("approve", book=book, base=0, key=uid(),
                                    params={"draft": draft["draft"], "preview": draft["preview"]})
        if self.adapter.decision == "allowed":
            self.assertEqual(approve["status"], "approved")
            self.assertEqual(approve["version"], 1)
            version = 1
        else:
            self.assertEqual(approve["status"], "error")
            self.assertEqual(approve["code"], self.adapter.decision_error)
            version = 0

        next_chapter = dict(CHAPTER, id="d", order=2, text="雪")
        second = self.draft(book, [next_chapter], base=version)
        reject = self.adapter.call("reject", book=book, base=version, key=uid(),
                                   params={"draft": second["draft"], "preview": second["preview"]})
        if self.adapter.decision == "allowed":
            self.assertEqual(reject["status"], "rejected")
        else:
            self.assertEqual(reject["status"], "error")
            self.assertEqual(reject["code"], self.adapter.decision_error)
        self.assertEqual(self.adapter.call("open", book=book, params={})["version"], version)

        third = self.draft(book, [
            next_chapter,
            dict(id="n", type="note", text="作者备注"),
        ], base=version)
        rewrite = self.adapter.call(
            "rewrite", book=book, base=version, key=uid(),
            params={"draft": third["draft"], "preview": third["preview"], "changes": [next_chapter]},
        )
        if self.adapter.decision == "allowed":
            self.assertEqual(rewrite["status"], "pending")
            self.assertEqual(rewrite["parent"], third["draft"])
            self.assertEqual(len(rewrite["changes"]), 1)
        else:
            self.assertEqual(rewrite["status"], "error")
            self.assertEqual(rewrite["code"], self.adapter.decision_error)
            self.assertEqual(self.adapter.call("draft", book=book, params={"draft": third["draft"]})["status"], "pending")

    def test_task_lifecycle_or_explicit_capability_refusal(self):
        book = self.create()
        started = self.adapter.call("start", book=book, base=0, key=uid(), params={"target": "c"})
        if self.adapter.tasks != "available":
            self.assertEqual(started["status"], "error")
            self.assertIn(started["code"], self.adapter.task_errors)
            return

        self.assertEqual(started["status"], "running", started)
        tasks = self.adapter.call("tasks", book=book, params={})
        self.assertEqual(tasks["total"], 1)
        self.assertEqual(tasks["tasks"][0]["task"], started["task"])
        self.assertEqual(tasks["tasks"][0]["role"], started["role"])
        token = {k: started[k] for k in ("task", "step", "ticket")}
        paused = self.adapter.call("pause", book=book, base=0, key=uid(), params=token)
        self.assertEqual(paused["status"], "paused", paused)
        checkpoint = self.adapter.call("checkpoint", book=book, params={"task": started["task"]})
        self.assertEqual(checkpoint, paused)

        resumed = self.adapter.call("resume", book=book, base=0, key=uid(),
                                    params={k: checkpoint[k] for k in ("task", "step", "ticket")})
        self.assertEqual(resumed["status"], "running", resumed)
        late_ticket = self.adapter.call("submit", book=book, base=0, key=uid(),
                                        params={**token, "report": "迟到结果"})
        self.assertEqual(late_ticket["code"], "TICKET")

        current = {k: resumed[k] for k in ("task", "step", "ticket")}
        cancelled = self.adapter.call("cancel", book=book, base=0, key=uid(), params=current)
        self.assertEqual(cancelled["status"], "cancelled", cancelled)
        summary = self.adapter.call("tasks", book=book, params={})["tasks"][0]
        self.assertEqual((summary["status"], summary["next"]), ("cancelled", []))
        late = self.adapter.call("submit", book=book, base=0, key=uid(),
                                 params={**current, "report": "取消后结果"})
        self.assertEqual(late["code"], "TERMINAL")


class RawContractScenarios:
    adapter_cls = None

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.adapter = self.adapter_cls(Path(tmp.name))
        self.addCleanup(self.adapter.close)

    def test_malformed_json_corpus_is_rejected_consistently(self):
        corpus = [
            b'{"contract":1,"op":"hello","op":"list"}',
            b'{"contract":1,"op":"list","params":{"budget":NaN}}',
            b'{"contract":1,"op":"create","params":{"title":"\\ud800"}}',
            b'{',
            b'\xff',
        ]
        for data in corpus:
            with self.subTest(data=data):
                result = self.adapter.raw_payload(data)
                self.assertEqual(result["status"], "error")
                self.assertEqual(result["code"], "INVALID")
                self.assertEqual(result["contract"], 1)


class HarnessContract(ContractScenarios, unittest.TestCase):
    adapter_cls = LocalAdapter


class HarnessNoConfirmContract(ContractScenarios, unittest.TestCase):
    adapter_cls = UnconfirmedAdapter


class JsonLinesContract(ContractScenarios, unittest.TestCase):
    adapter_cls = JsonAdapter


class DshBridgeContract(ContractScenarios, unittest.TestCase):
    adapter_cls = DshBridgeAdapter


class WebContract(ContractScenarios, unittest.TestCase):
    adapter_cls = WebAdapter


class JsonLinesRawContract(RawContractScenarios, unittest.TestCase):
    adapter_cls = JsonAdapter


class DshBridgeRawContract(RawContractScenarios, unittest.TestCase):
    adapter_cls = DshBridgeAdapter


class WebRawContract(RawContractScenarios, unittest.TestCase):
    adapter_cls = WebAdapter
