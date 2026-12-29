import json
import os
import socket
import tempfile
import unittest
from http.client import HTTPConnection
from pathlib import Path
from threading import Thread

from web_server import (
    DEFAULT_HOST,
    DEFAULT_PORT,
    default_host,
    make_server,
    parse_args,
    startup_message,
    validate_host,
)
from backend import default_database, engine


class WebTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        root = Path(tmp.name)
        self.root = root
        self.web = root / "web"
        self.web.mkdir()
        server = make_server(root / "test.sqlite", 0, self.web)
        self.addCleanup(server.server_close)
        self.port = server.server_port
        self.headers = {"Origin": f"http://127.0.0.1:{self.port}",
                        "Content-Type": "application/json", "X-Novel-Client": "workspace"}
        thread = Thread(target=server.serve_forever, args=(0.02,))
        thread.start()
        self.addCleanup(thread.join)
        self.addCleanup(server.shutdown)

    def request(self, status, body=None, path="/api", headers=None):
        conn = HTTPConnection("127.0.0.1", self.port, timeout=3)
        try:
            conn.request("GET" if body is None else "POST", path, body, headers or {})
            response = conn.getresponse()
            data = response.read()
            self.assertEqual(response.status, status, data)
            self.assertIsNone(response.getheader("Access-Control-Allow-Origin"))
            return data
        finally:
            conn.close()

    def api(self, op, **kw):
        body = json.dumps(dict(contract=1, op=op, **kw))
        return json.loads(self.request(200, body, headers=self.headers))

    def test_boundary(self):
        for key, value, status in [("Host", "evil.test", 403), ("Origin", "null", 403),
                                   ("Origin", None, 403), ("X-Novel-Client", None, 403),
                                   ("Content-Type", "text/plain", 415)]:
            with self.subTest(key=key, value=value):
                headers = self.headers.copy()
                if value is None:
                    del headers[key]
                else:
                    headers[key] = value
                self.request(status, '{"contract":1,"op":"list"}', headers=headers)
        self.request(400, "{", headers=self.headers)
        self.request(403, '{"contract":1,"op":"run_step"}', headers=self.headers)
        self.request(404, "{}", "/other", self.headers)

    def test_static(self):
        (self.web / "index.html").write_text("OK")
        secret = self.web.parent / "private.js"
        secret.write_text("secret")
        (self.web / "link.js").symlink_to(secret)
        self.assertEqual(self.request(200, path="/"), b"OK")
        for path in ("/../private.js", "/%2e%2e/private.js", "/link.js", "/test.sqlite"):
            self.request(404, path=path)

    def test_pending_and_replay(self):
        book = self.api("create", base=0, key="new", params=dict(title="雨", genre="幻想"))["book"]
        self.assertEqual(self.api("list")["books"][0]["book"], book)
        def propose(key):
            changes = [dict(type="chapter", id="c", order=1, text="春雨")]
            d = self.api("propose", book=book, base=0, key=key, params=dict(changes=changes))
            self.assertEqual(d["status"], "pending")
            return dict(draft=d["draft"], preview=d["preview"])

        old, current, other = map(propose, ["a", "b", "c"])
        drafts = self.api("drafts", book=book, params={"limit": 100})
        self.assertEqual(drafts["total"], 3)
        self.assertEqual({item["draft"] for item in drafts["drafts"]},
                         {old["draft"], current["draft"], other["draft"]})
        self.assertEqual(self.api("tasks", book=book, params={})["total"], 0)
        self.assertEqual(self.api("reject", book=book, base=0, key="r", params=other)["status"], "rejected")
        rejected = self.api("drafts", book=book, params={"status": "rejected"})
        self.assertEqual((rejected["total"], rejected["drafts"][0]["status"]), (1, "rejected"))
        self.assertEqual(self.api("open", book=book)["version"], 0)
        args = dict(book=book, base=0, key="ok", params=current)
        bad = dict(args, params=dict(current, preview="wrong"))
        self.assertEqual(self.api("approve", **bad)["code"], "STALE")
        approved = self.api("approve", **args)
        self.assertEqual(approved["status"], "approved")
        self.assertEqual(self.api("approve", **args), approved)
        self.assertEqual(self.api("approve", book=book, base=0, key="late", params=old)["code"], "STALE")
        self.assertEqual(self.api("search", book=book, params=dict(keyword="春"))["sources"], ["c"])

    def test_shared_default_database_and_config(self):
        previous = dict(os.environ)
        try:
            os.environ.pop("NOVEL_DB", None)
            os.environ["HOME"] = str(self.root)
            expected = self.root / ".novel-engine" / "novel.sqlite"
            self.assertEqual(default_database(), str(expected))
            self.assertFalse(expected.parent.exists())
            with make_server(port=0, web=self.web):
                pass
            self.assertTrue(expected.is_file())
            self.assertEqual(expected.parent.stat().st_mode & 0o077, 0)
            engine(default_database())
            os.environ["NOVEL_DB"] = str(self.root / "shared.sqlite")
            self.assertEqual(default_database(), str(self.root / "shared.sqlite"))
        finally:
            os.environ.clear()
            os.environ.update(previous)

        with make_server(self.root / "configured.sqlite", 0, self.web,
                         config={"写作": {"name": "配置执笔"}}) as server:
            staff = server.harness.app.book_staff("book", "写作")
            self.assertEqual(staff["name"], "配置执笔")

    def test_author_workflow_operations(self):
        book = self.api("create", base=0, key="new", params=dict(title="雨", genre="幻想"))["book"]
        chapter = dict(type="chapter", id="c", order=1, text="春雨")
        draft = self.api("propose", book=book, base=0, key="p1",
                         params=dict(changes=[chapter, dict(type="note", id="n", text="备注")]))
        self.assertEqual(draft["status"], "pending")
        rewritten = self.api("rewrite", book=book, base=0, key="rw",
                             params=dict(draft=draft["draft"], preview=draft["preview"],
                                         changes=[chapter]))
        self.assertEqual(rewritten["status"], "pending")
        self.assertEqual(rewritten["parent"], draft["draft"])
        self.assertEqual(len(rewritten["changes"]), 1)
        approved = self.api("approve", book=book, base=0, key="ok",
                            params=dict(draft=rewritten["draft"], preview=rewritten["preview"]))
        self.assertEqual(approved["version"], 1)

        old = self.api("propose", book=book, base=1, key="p2",
                       params=dict(changes=[dict(id="c", mode="append", text="落")]))
        self.assertEqual(self.api("approve", book=book, base=1, key="ok2",
                                  params=dict(draft=old["draft"], preview=old["preview"]))["version"], 2)
        rollback = self.api("rollback", book=book, base=2, key="rb", params=dict(version=1))
        self.assertEqual(rollback["status"], "pending")
        self.assertEqual(self.api("compare", book=book, params={"from": 1})["version"], 2)
        self.assertTrue(self.api("render", book=book, params={})["text"])
        self.assertTrue(self.api("audit", book=book, params={})["events"])
        package = self.api("export", book=book, params=dict(version=2))
        self.assertEqual(package["status"], "ok")
        self.assertEqual(package["package"]["schema"], 1)
        imported = self.api("import", base=0, key="imp",
                            params=dict(package=package["package"], checksum=package["checksum"]))
        self.assertEqual(imported["status"], "pending")

    def test_stale_draft_rebase(self):
        book = self.api("create", base=0, key="new", params={"title": "雨"})["book"]
        first = self.api("propose", book=book, base=0, key="p1", params={"changes": [
            {"id": "c", "type": "chapter", "order": 1, "text": "春雨"},
        ]})
        second = self.api("propose", book=book, base=0, key="p2", params={"changes": [
            {"id": "c", "type": "chapter", "order": 1, "text": "夏雨"},
        ]})
        approved = self.api("approve", book=book, base=0, key="a1", params={
            "draft": first["draft"], "preview": first["preview"],
        })
        self.assertEqual(approved["version"], 1)
        stale = self.api("draft", book=book, params={"draft": second["draft"]})
        self.assertTrue(stale["stale"])
        self.assertEqual(stale["next"], ["rebase"])

        rebased = self.api("rebase", book=book, base=1, key="rb", params={
            "draft": second["draft"], "preview": second["preview"],
        })
        self.assertEqual(rebased["status"], "pending")
        self.assertEqual(rebased["parent"], second["draft"])
        self.assertEqual(rebased["base"], 1)
        self.assertEqual(rebased["changes"][0]["before"]["text"], "春雨")
        self.assertEqual(rebased["changes"][0]["after"]["text"], "夏雨")
        self.assertEqual(self.api("draft", book=book,
                                  params={"draft": second["draft"]})["status"], "superseded")
        approved = self.api("approve", book=book, base=1, key="a2", params={
            "draft": rebased["draft"], "preview": rebased["preview"],
        })
        self.assertEqual(approved["version"], 2)
        self.assertEqual(self.api("open", book=book)["records"]["c"]["text"], "夏雨")

    def test_default_bind_and_env_override(self):
        self.assertEqual(DEFAULT_HOST, "0.0.0.0")
        self.assertEqual(DEFAULT_PORT, 8765)
        previous = dict(os.environ)
        try:
            os.environ.pop("NOVEL_HOST", None)
            os.environ.pop("NOVEL_PORT", None)
            self.assertEqual(default_host(), "0.0.0.0")
            with make_server(self.root / "default.sqlite", 0, self.web) as server:
                self.assertEqual(server.bind_host, "0.0.0.0")
                self.assertEqual(server.server_address[0], "0.0.0.0")

            os.environ["NOVEL_HOST"] = "127.0.0.1"
            self.assertEqual(default_host(), "127.0.0.1")
            with make_server(self.root / "loopback-env.sqlite", 0, self.web) as server:
                self.assertEqual(server.bind_host, "127.0.0.1")
                self.assertEqual(server.server_address[0], "127.0.0.1")
        finally:
            os.environ.clear()
            os.environ.update(previous)

        args = parse_args(["db.sqlite", "cfg.json", "--host", "127.0.0.1", "--port", "9000"])
        self.assertEqual((args.database, args.config, args.host, args.port),
                         ("db.sqlite", "cfg.json", "127.0.0.1", 9000))

        msg = startup_message("0.0.0.0", 8765, "192.168.1.96")
        self.assertIn("http://0.0.0.0:8765/", msg)
        self.assertIn("http://192.168.1.96:8765/", msg)
        self.assertIn("trusted-network", msg)

        loopback_msg = startup_message("127.0.0.1", 8765)
        self.assertIn("http://127.0.0.1:8765/", loopback_msg)
        self.assertNotIn("LAN:", loopback_msg)
        self.assertIn("trusted-network", loopback_msg)

    def test_lan_host_and_origin_validation(self):
        (self.web / "index.html").write_text("LAN_OK")
        with make_server(self.root / "lan.sqlite", 0, self.web, host="0.0.0.0") as server:
            port = server.server_port
            thread = Thread(target=server.serve_forever, args=(0.02,))
            thread.start()
            try:
                def send(method, path, body, headers):
                    conn = HTTPConnection("127.0.0.1", port, timeout=3)
                    try:
                        conn.request(method, path, body, headers)
                        response = conn.getresponse()
                        data = response.read()
                        self.assertIsNone(response.getheader("Access-Control-Allow-Origin"))
                        self.assertEqual(response.getheader("X-Content-Type-Options"), "nosniff")
                        self.assertIn("default-src 'self'", response.getheader("Content-Security-Policy", ""))
                        return response.status, data
                    finally:
                        conn.close()

                payload = '{"contract":1,"op":"list"}'
                for host, scheme in [
                    (f"127.0.0.1:{port}", "http"),
                    (f"localhost:{port}", "http"),
                    (f"[::1]:{port}", "http"),
                    (f"192.168.1.96:{port}", "http"),
                    (f"192.168.1.96:{port}", "https"),
                    (f"novel-box.local:{port}", "http"),
                ]:
                    with self.subTest(valid_host=host, scheme=scheme):
                        status, data = send("POST", "/api", payload, {
                            "Host": host,
                            "Origin": f"{scheme}://{host}",
                            "Content-Type": "application/json",
                            "X-Novel-Client": "workspace",
                        })
                        self.assertEqual(status, 200, data)
                        self.assertEqual(json.loads(data)["status"], "ok")

                status, data = send("GET", "/", None, {"Host": f"192.168.1.96:{port}"})
                self.assertEqual((status, data), (200, b"LAN_OK"))

                # Reject mismatched Origin and missing X-Novel-Client
                for case, headers in [
                    ("evil_origin", {
                        "Host": f"192.168.1.96:{port}",
                        "Origin": "http://evil.example",
                        "Content-Type": "application/json",
                        "X-Novel-Client": "workspace",
                    }),
                    ("cross_host_origin", {
                        "Host": f"192.168.1.96:{port}",
                        "Origin": f"http://127.0.0.1:{port}",
                        "Content-Type": "application/json",
                        "X-Novel-Client": "workspace",
                    }),
                    ("missing_client_header", {
                        "Host": f"192.168.1.96:{port}",
                        "Origin": f"http://192.168.1.96:{port}",
                        "Content-Type": "application/json",
                    }),
                    ("missing_origin_post", {
                        "Host": f"192.168.1.96:{port}",
                        "Content-Type": "application/json",
                        "X-Novel-Client": "workspace",
                    }),
                ]:
                    with self.subTest(rejected_case=case):
                        status, _ = send("POST", "/api", payload, headers)
                        self.assertEqual(status, 403)

                # Reject malformed / spoofed Host headers
                wrong_port = port + 1 if port < 65535 else port - 1
                for bad_host in [
                    f"192.168.1.96:{wrong_port}",
                    "192.168.1.96",
                    f"192.168.1.96:{port}/api",
                    f"user@192.168.1.96:{port}",
                    f"192.168.1.96 :{port}",
                    f"192.168.1.96:{port} extra",
                    f"192.168.1.999:{port}",
                ]:
                    with self.subTest(bad_host=bad_host):
                        status, _ = send("POST", "/api", payload, {
                            "Host": bad_host,
                            "Origin": f"http://{bad_host}",
                            "Content-Type": "application/json",
                            "X-Novel-Client": "workspace",
                        })
                        self.assertEqual(status, 403)

                # Reject CRLF in Host via validator and raw socket (duplicate Host)
                self.assertFalse(validate_host(f"192.168.1.96:{port}\r\nX-Evil: 1", port, "0.0.0.0"))
                self.assertFalse(validate_host(f"192.168.1.96:{port}\n", port, "0.0.0.0"))
                with socket.create_connection(("127.0.0.1", port), timeout=3) as raw_sock:
                    raw_req = (
                        f"GET / HTTP/1.1\r\n"
                        f"Host: 192.168.1.96:{port}\r\n"
                        f"Host: evil.example:{port}\r\n"
                        f"Connection: close\r\n\r\n"
                    ).encode()
                    raw_sock.sendall(raw_req)
                    raw_resp = raw_sock.recv(4096)
                self.assertTrue(raw_resp.startswith(b"HTTP/1.0 403"), raw_resp)
            finally:
                server.shutdown()
                thread.join()

    def test_explicit_loopback_bind_rejects_non_loopback_host(self):
        (self.web / "index.html").write_text("LOOP_OK")
        with make_server(self.root / "loop.sqlite", 0, self.web, host="127.0.0.1") as server:
            port = server.server_port
            self.assertEqual(server.bind_host, "127.0.0.1")
            thread = Thread(target=server.serve_forever, args=(0.02,))
            thread.start()
            try:
                def send(method, path, body, headers):
                    conn = HTTPConnection("127.0.0.1", port, timeout=3)
                    try:
                        conn.request(method, path, body, headers)
                        response = conn.getresponse()
                        return response.status, response.read()
                    finally:
                        conn.close()

                payload = '{"contract":1,"op":"list"}'
                for host in (f"127.0.0.1:{port}", f"localhost:{port}", f"[::1]:{port}"):
                    status, data = send("POST", "/api", payload, {
                        "Host": host,
                        "Origin": f"http://{host}",
                        "Content-Type": "application/json",
                        "X-Novel-Client": "workspace",
                    })
                    self.assertEqual(status, 200, data)

                for host in (f"192.168.1.96:{port}", f"novel-box.local:{port}", f"0.0.0.0:{port}"):
                    with self.subTest(loopback_reject=host):
                        status, _ = send("GET", "/", None, {"Host": host})
                        self.assertEqual(status, 403)
                        status, _ = send("POST", "/api", payload, {
                            "Host": host,
                            "Origin": f"http://{host}",
                            "Content-Type": "application/json",
                            "X-Novel-Client": "workspace",
                        })
                        self.assertEqual(status, 403)
            finally:
                server.shutdown()
                thread.join()
