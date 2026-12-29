"""HTTP adapter for a trusted, single-author workstation (loopback or trusted LAN)."""
import argparse
import ipaddress
import json
import os
import re
import socket
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from backend import Harness, default_database, engine, load_config
from application import decode_json

WEB = Path(__file__).resolve().parent / "web"
DEFAULT_HOST = "0.0.0.0"
DEFAULT_PORT = 8765
OPS = {"hello", "list", "create", "open", "propose", "draft", "drafts", "tasks",
       "checkpoint", "approve", "reject",
       "rewrite", "rebase", "rollback", "search", "review", "compare", "render", "beats",
       "export", "import", "audit", "reference_import", "research", "wizard", "impact",
       "legacy_preview", "legacy_import", "legacy_extract", "legacy_commit", "usage",
       "style_test", "interview_context", "interviews", "interview", "interview_adopt",
       "short_plan", "short_segment", "short_review", "short_export", "short_derive",
       "plugins", "plugin_toggle", "plugin_run"}
TYPES = {".html": "text/html", ".css": "text/css", ".js": "text/javascript",
         ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon"}
LIMIT = 2 * 1024 * 1024
_LABEL_RE = re.compile(r"^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$")
_PORT_RE = re.compile(r"^[1-9][0-9]{0,4}$")
_IPV6_CHARS = frozenset("0123456789abcdefABCDEF:.")


class IPv6ThreadingHTTPServer(ThreadingHTTPServer):
    address_family = socket.AF_INET6


def default_host():
    value = os.environ.get("NOVEL_HOST", "").strip()
    return value or DEFAULT_HOST


def default_port():
    raw = os.environ.get("NOVEL_PORT", "").strip()
    if not raw:
        return DEFAULT_PORT
    if not re.fullmatch(r"[0-9]+", raw):
        raise ValueError(f"Invalid NOVEL_PORT: {raw!r}")
    port = int(raw)
    if not (0 <= port <= 65535):
        raise ValueError(f"Invalid NOVEL_PORT: {raw!r}")
    return port


def _parse_host_header(raw_host, expected_port):
    if not isinstance(raw_host, str) or not raw_host or len(raw_host) > 260:
        return None
    if any(ord(ch) <= 0x20 or ord(ch) >= 0x7F for ch in raw_host):
        return None
    if raw_host.startswith("["):
        inner, sep, rest = raw_host[1:].partition("]")
        if not sep or not inner or any(ch not in _IPV6_CHARS for ch in inner):
            return None
        try:
            ip_obj = ipaddress.IPv6Address(inner)
        except ValueError:
            return None
        if rest == "":
            port_str = None
        elif rest.startswith(":"):
            port_str = rest[1:]
        else:
            return None
        hostname = inner.lower()
    else:
        if "[" in raw_host or "]" in raw_host or raw_host.count(":") > 1:
            return None
        if ":" in raw_host:
            hostname, port_str = raw_host.split(":", 1)
        else:
            hostname, port_str = raw_host, None
        if not hostname or len(hostname) > 253:
            return None
        labels = hostname.split(".")
        if any(not label for label in labels):
            return None
        if labels[-1].isascii() and labels[-1].isdigit():
            if len(labels) != 4 or not all(label.isascii() and label.isdigit() for label in labels):
                return None
            try:
                ip_obj = ipaddress.IPv4Address(hostname)
            except ValueError:
                return None
        else:
            if not all(_LABEL_RE.fullmatch(label) for label in labels):
                return None
            ip_obj = None
        hostname = hostname.lower()

    if port_str is None:
        if expected_port not in (80, 443):
            return None
    else:
        if not _PORT_RE.fullmatch(port_str):
            return None
        port_num = int(port_str)
        if not (1 <= port_num <= 65535) or port_num != expected_port:
            return None

    return hostname, ip_obj


def _is_loopback_host(hostname, ip_obj):
    if ip_obj is not None:
        return ip_obj.is_loopback
    return hostname == "localhost"


def _host_allowed_for_bind(hostname, ip_obj, bind_host):
    bind = (bind_host or "").strip().lower()
    if bind.startswith("[") and bind.endswith("]"):
        bind = bind[1:-1]
    if bind in ("0.0.0.0", "", "::"):
        return True
    try:
        bind_ip = ipaddress.ip_address(bind)
    except ValueError:
        bind_ip = None
    if bind == "localhost" or (bind_ip is not None and bind_ip.is_loopback):
        return _is_loopback_host(hostname, ip_obj)
    if bind_ip is not None and ip_obj is not None:
        return ip_obj == bind_ip
    return hostname == bind


def validate_host(raw_host, expected_port, bind_host=DEFAULT_HOST):
    parsed = _parse_host_header(raw_host, expected_port)
    if parsed is None:
        return False
    hostname, ip_obj = parsed
    return _host_allowed_for_bind(hostname, ip_obj, bind_host)


def detect_lan_ip():
    for target in (("192.0.2.1", 80), ("10.255.255.255", 1)):
        try:
            with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:
                sock.settimeout(0.2)
                sock.connect(target)
                ip = sock.getsockname()[0]
                if ip and not ip.startswith("127.") and ip != "0.0.0.0":
                    return ip
        except OSError:
            continue
    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            ip = info[4][0]
            if ip and not ip.startswith("127.") and ip != "0.0.0.0":
                return ip
    except OSError:
        pass
    return None


def startup_message(bind_host, port, lan_ip=None):
    host = (bind_host or DEFAULT_HOST).strip() or DEFAULT_HOST
    display_host = f"[{host}]" if ":" in host and not host.startswith("[") else host
    lines = [f"Listening on http://{display_host}:{port}/"]
    if host in ("0.0.0.0", "", "::", "[::]"):
        lines.append(f"Local: http://127.0.0.1:{port}/")
        if lan_ip:
            lines.append(f"LAN: http://{lan_ip}:{port}/")
        lines.append("Boundary: single-user trusted-network only; set NOVEL_HOST=127.0.0.1 for loopback-only access.")
    else:
        lines.append("Boundary: single-user trusted-network only.")
    return "\n".join(lines)


class Handler(BaseHTTPRequestHandler):
    timeout = 10

    def log_message(self, *args):
        pass  # Avoid recording manuscript data in URLs.

    def reply(self, status, data, mime="application/json"):
        if not isinstance(data, bytes):
            data = json.dumps(data, allow_nan=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Cross-Origin-Resource-Policy", "same-origin")
        self.send_header("Content-Security-Policy",
                         "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'")
        self.end_headers()
        self.wfile.write(data)

    def fail(self, status, code):
        self.reply(status, dict(contract=1, status="error", code=code, reason=code,
                                retryable=False, version=None, warnings=[], sources=[], next=[]))

    def local(self):
        hosts = self.headers.get_all("Host")
        if not hosts or len(hosts) != 1:
            return False
        raw_host = hosts[0]
        bind_host = getattr(self.server, "bind_host", self.server.server_address[0])
        if not validate_host(raw_host, self.server.server_port, bind_host):
            return False
        origins = self.headers.get_all("Origin")
        if origins is None:
            return self.command == "GET"
        if len(origins) != 1:
            return False
        lower_host = raw_host.lower()
        return origins[0] in (
            f"http://{raw_host}",
            f"https://{raw_host}",
            f"http://{lower_host}",
            f"https://{lower_host}",
        )

    def do_GET(self):
        if not self.local():
            return self.fail(403, "ORIGIN")
        path = self.path.partition("?")[0]
        if path == "/":
            path = "/index.html"
        if not re.fullmatch(r"/(?:[\w-]+/)*[\w-]+(?:\.[\w-]+)+", path):
            return self.fail(404, "NOT_FOUND")
        root = self.server.web
        file = root / path[1:]
        try:
            if (file.suffix not in TYPES or file.resolve() != file or
                    not file.is_file() or file.stat().st_nlink != 1):
                return self.fail(404, "NOT_FOUND")
            data = file.read_bytes()
        except (OSError, RuntimeError):
            return self.fail(404, "NOT_FOUND")
        self.reply(200, data, TYPES[file.suffix])

    def do_POST(self):
        if self.path != "/api":
            return self.fail(404, "NOT_FOUND")
        h = self.headers
        if not self.local() or h.get_all("X-Novel-Client") != ["workspace"]:
            return self.fail(403, "ORIGIN")
        if len(h.get_all("Content-Type", [])) != 1 or not re.fullmatch(
                r'application/json(?:\s*;\s*charset="?utf-8"?)?', h["Content-Type"], re.I):
            return self.fail(415, "CONTENT_TYPE")
        lengths = h.get_all("Content-Length", [])
        if "Transfer-Encoding" in h or len(lengths) != 1 or not re.fullmatch("[0-9]+", lengths[0]):
            return self.fail(400, "LENGTH")
        if len(lengths[0]) > 8 or int(lengths[0]) > LIMIT:
            return self.fail(413, "TOO_LARGE")
        try:
            body = self.rfile.read(int(lengths[0]))
            if len(body) != int(lengths[0]):
                return self.fail(400, "LENGTH")
            request = decode_json(body)
            if not isinstance(request, dict) or not isinstance(request.get("op"), str):
                return self.fail(400, "INVALID")
            if request["op"] not in OPS:
                return self.fail(403, "DENIED")
            result = self.server.harness.call(request)
        except (ValueError, RecursionError):
            return self.fail(400, "INVALID")
        self.reply(200, result)


def make_server(database=None, port=None, web=WEB, config=None, host=None):
    app = engine(str(database if database is not None else default_database()),
                 load_config(config))
    bind_host = default_host() if host is None else host
    bind_port = default_port() if port is None else port
    normalized = bind_host.strip()
    if normalized.startswith("[") and normalized.endswith("]"):
        normalized = normalized[1:-1]
    server_cls = IPv6ThreadingHTTPServer if ":" in normalized else ThreadingHTTPServer
    server = server_cls((normalized, bind_port), Handler)
    server.bind_host = normalized or DEFAULT_HOST
    server.web = Path(web).absolute()
    server.harness = Harness(app, (str(os.getuid()), "*", "author"),
                             confirm=True, resume=False, model=False)
    return server


def parse_args(argv=None):
    parser = argparse.ArgumentParser(description="Novel-Engine author workbench HTTP server.")
    parser.add_argument("database", nargs="?", default=None, help="SQLite database path")
    parser.add_argument("config", nargs="?", default=None, help="Staff/Skill JSON config path")
    parser.add_argument("--host", default=None, help="Bind host (default: NOVEL_HOST or 0.0.0.0)")
    parser.add_argument("--port", type=int, default=None, help="Bind port (default: NOVEL_PORT or 8765)")
    return parser.parse_args(argv)


if __name__ == "__main__":
    os.umask(0o077)
    args = parse_args()
    with make_server(args.database or None,
                     port=args.port,
                     config=args.config or None,
                     host=args.host) as server:
        lan_ip = detect_lan_ip() if server.bind_host in ("0.0.0.0", "", "::") else None
        print(startup_message(server.bind_host, server.server_port, lan_ip), flush=True)
        server.serve_forever()
