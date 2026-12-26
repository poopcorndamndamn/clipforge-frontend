"""Hilitr on-device bridge: lets the website in THIS computer's browser use the helper directly.

The slow way to import a YouTube link is: this computer downloads it, uploads it to the server far away, and the browser then pulls
it back to analyse it. The fast way (this file) keeps the video where it already is: the helper downloads it here and the website
in the browser on this same computer reads it from ``http://127.0.0.1:<port>`` and processes it exactly like a file picked from disk
("On this device"). Nothing is uploaded, nothing waits for a server, and nobody needs the owner's secret: whoever runs the helper
on their own computer gets their own free, private downloader.

Because any web page can try to call a local port, this server is deliberately strict:

* It listens on 127.0.0.1 only, and on Windows it does not allow another program to share its port.
* Every request must carry an ``Origin`` that is on the allow-list (the Hilitr website, plus localhost for development).
  A browser always sets ``Origin`` on cross-site requests and a web page cannot change it, so other sites are refused.
* The ``Host`` header must be 127.0.0.1 or localhost with this port, which stops DNS-rebinding tricks.
* It only downloads plain YouTube watch links (the same pattern the rest of the helper uses). The client never chooses a path,
  a command or a file name: file names are made here from the video title.
* Download ids are 128 random bits; one download runs at a time; finished downloads are deleted after a week.
"""

from __future__ import annotations

import json
import logging
import mimetypes
import re
import secrets
import shutil
import threading
import time
import unicodedata
from collections.abc import Callable
from dataclasses import dataclass, field
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any
from urllib.parse import urlsplit

log = logging.getLogger("clipforge.bridge")

DEFAULT_PORT = 47831
DEFAULT_ORIGINS = ("https://clipforge-frontend-woad.vercel.app", "http://localhost:3000", "http://127.0.0.1:3000")
DOWNLOAD_ID = re.compile(r"^[0-9a-f]{32}$")
KEEP_DOWNLOADS_S = 7 * 24 * 3600
KEEP_LEFTOVERS_S = 24 * 3600  # temporary folders of the server-queue mode that a crash left behind
MAX_BODY = 4096
BLOCK = 1024 * 1024
ACTIVE = ("queued", "reading", "downloading")
WINDOWS_DEVICE_NAMES = {"CON", "PRN", "AUX", "NUL", *(f"COM{i}" for i in range(1, 10)), *(f"LPT{i}" for i in range(1, 10))}


class Cancelled(Exception):
    """The browser asked to stop this download."""


class Busy(Exception):
    """Another download is already running."""


class BadLink(Exception):
    """Not a plain YouTube watch link."""


@dataclass
class Download:
    id: str
    url: str
    dir: Path
    status: str = "queued"  # queued | reading | downloading | ready | failed | cancelled
    progress: float = 0.0
    message: str = "Waiting to start"
    title: str = ""
    duration_s: float | None = None
    size_bytes: int = 0
    filename: str = ""
    error: str = ""
    created: float = field(default_factory=time.time)
    cancel: threading.Event = field(default_factory=threading.Event)
    path: Path | None = None

    def public(self) -> dict[str, Any]:
        return {
            "id": self.id, "status": self.status, "progress": round(self.progress, 4), "message": self.message,
            "title": self.title, "duration_s": self.duration_s, "size_bytes": self.size_bytes, "filename": self.filename, "error": self.error,
        }


def friendly_error(exc: BaseException) -> str:
    """A short plain-language reason. This runs on the user's own computer, so a trimmed detail is shown for unknown problems."""
    text = str(exc)
    low = text.lower()
    if "sign in to confirm" in low or "not a bot" in low:
        return "YouTube asked this computer to prove it is not a robot. Open YouTube in your browser, watch a few seconds of any video, then try again."
    if "private video" in low:
        return "That video is private."
    if "members-only" in low or "members only" in low:
        return "That video is for channel members only."
    if "unavailable" in low or "not available" in low or "removed" in low:
        return "That video is not available (removed, region-locked or age-restricted)."
    if "too long" in low:
        return text
    if "ffmpeg" in low:
        return "The helper could not find ffmpeg to join the video and audio."
    if "no space left" in low:
        return "This computer is out of disk space. Free some space and try again."
    if "unable to download" in low or "getaddrinfo" in low or "timed out" in low or "connection" in low:
        return "The download was interrupted by the network. Check the connection and try again."
    return ("The download failed: " + text.replace("\n", " "))[:240]


def safe_filename(title: str, suffix: str) -> str:
    """A file name made from the video title: letters, digits, spaces and a few marks only, never a path."""
    # keep letters, marks (vowel signs, accents) and digits of any language; everything else, including / \ : * ? " < > |, becomes a space
    kept = "".join(ch if ch in " .()-_" or unicodedata.category(ch)[0] in "LMN" else " " for ch in title)
    cleaned = re.sub(r"\s+", " ", kept).strip(" .-_")[:80].strip(" .-_") or "YouTube video"
    if cleaned.split(".")[0].upper() in WINDOWS_DEVICE_NAMES:
        cleaned = f"Video {cleaned}"
    ext = suffix.lower() if re.fullmatch(r"\.[a-z0-9]{2,5}", suffix.lower()) else ".mp4"
    return f"{cleaned}{ext}"


def parse_range(header: str, size: int) -> tuple[int, int] | None:
    """Inclusive (start, end) byte range for a single-range ``Range`` header, or None when it cannot be satisfied."""
    m = re.fullmatch(r"bytes=(\d*)-(\d*)", header.strip())
    if not m or (not m[1] and not m[2]) or size <= 0:
        return None
    if not m[1]:  # the last N bytes
        n = int(m[2])
        return (max(size - n, 0), size - 1) if n > 0 else None
    start = int(m[1])
    end = min(int(m[2]), size - 1) if m[2] else size - 1
    return (start, end) if start <= end and start < size else None


class Bridge:
    """The downloads this computer is doing for its own browser. Thread-safe; the HTTP layer is a thin wrapper around it."""

    def __init__(
        self,
        downloader: Any,
        work_root: Path,
        *,
        link_ok: Callable[[str], bool],
        max_height: int = 1080,
        max_bytes: int = 8 * 1024**3,
        max_minutes: int = 360,
    ) -> None:
        self.downloader, self.work_root, self.link_ok = downloader, work_root, link_ok
        self.max_height, self.max_bytes, self.max_minutes = max_height, max_bytes, max_minutes
        self._lock = threading.Lock()
        self._items: dict[str, Download] = {}
        work_root.mkdir(parents=True, exist_ok=True)
        self.sweep()

    # -- housekeeping
    def sweep(self, now: float | None = None) -> None:
        """Delete finished downloads older than a week and crash leftovers older than a day."""
        now = time.time() if now is None else now
        for p in self.work_root.iterdir():
            if not p.is_dir():
                continue
            limit = KEEP_DOWNLOADS_S if p.name.startswith("local_") else KEEP_LEFTOVERS_S if p.name.startswith("cfhelper_") else None
            if limit is not None and now - p.stat().st_mtime > limit and not self._is_active_dir(p):
                shutil.rmtree(p, ignore_errors=True)

    def _is_active_dir(self, p: Path) -> bool:
        with self._lock:
            return any(d.dir == p and d.status in ACTIVE for d in self._items.values())

    # -- the operations
    def start(self, url: str) -> Download:
        if not self.link_ok(url):
            raise BadLink()
        with self._lock:
            if any(d.status in ACTIVE for d in self._items.values()):
                raise Busy()
            did = secrets.token_hex(16)
            item = Download(id=did, url=url, dir=self.work_root / f"local_{did}")
            item.dir.mkdir(parents=True)
            self._items[did] = item
        threading.Thread(target=self._run, args=(item,), name=f"bridge-{did[:6]}", daemon=True).start()
        return item

    def get(self, did: str) -> Download | None:
        with self._lock:
            return self._items.get(did)

    def busy(self) -> bool:
        with self._lock:
            return any(d.status in ACTIVE for d in self._items.values())

    def remove(self, did: str) -> bool:
        """Cancel a running download or delete a finished one. A running one is cleaned up by its own worker as soon as it notices."""
        with self._lock:
            item = self._items.get(did)
            if item is None:
                return False
            was_active = item.status in ACTIVE
            item.cancel.set()
            if was_active:
                item.status, item.message = "cancelled", "Cancelled"
            else:
                self._items.pop(did, None)
        if not was_active:
            shutil.rmtree(item.dir, ignore_errors=True)
        return True

    def _run(self, item: Download) -> None:
        def on_progress(frac: float, message: str) -> None:
            if item.cancel.is_set():
                raise Cancelled()
            item.progress, item.message = min(max(frac, 0.0), 1.0) * 0.97, message

        try:
            item.status, item.message = "reading", "Reading the link"
            title, duration = self.downloader.fetch_info(item.url)
            item.title, item.duration_s = title, duration
            if item.cancel.is_set():
                raise Cancelled()
            if self.max_minutes and duration and duration > self.max_minutes * 60 + 5:
                raise RuntimeError(f"That video is too long (the limit is {self.max_minutes} minutes).")
            item.status, item.message = "downloading", "Starting the download"
            src = self.downloader.download(item.url, item.dir, max_bytes=self.max_bytes, max_minutes=self.max_minutes, max_height=self.max_height, on_progress=on_progress)
            if item.cancel.is_set():
                raise Cancelled()
            final = item.dir / safe_filename(title, src.suffix)
            if final != src:
                src.replace(final)
            item.path, item.filename, item.size_bytes = final, final.name, final.stat().st_size
            item.progress, item.status, item.message = 1.0, "ready", "Ready"
            log.info("download %s ready: %s (%.1f MB)", item.id[:6], item.filename, item.size_bytes / 1e6)
        except Cancelled:
            item.status, item.message = "cancelled", "Cancelled"
            shutil.rmtree(item.dir, ignore_errors=True)
            with self._lock:
                self._items.pop(item.id, None)
        except Exception as exc:  # noqa: BLE001  (anything the downloader raises is reported to the user, never swallowed)
            log.warning("download %s failed: %s", item.id[:6], str(exc)[:300])
            item.status, item.error, item.message = "failed", friendly_error(exc), "Failed"
            shutil.rmtree(item.dir, ignore_errors=True)


# ------------------------------------------------------------------------------------------------ HTTP
class _Server(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = False  # on Windows this flag would let another program bind the same port at the same time


def make_server(bridge: Bridge, port: int, origins: tuple[str, ...] = DEFAULT_ORIGINS) -> ThreadingHTTPServer:
    allowed = {o.rstrip("/") for o in origins}

    class Handler(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"
        server_version = "clipforge-helper"
        sys_version = ""

        def log_message(self, format: str, *args: Any) -> None:  # noqa: A002  (signature fixed by the base class)
            log.debug("%s", format % args)

        def handle(self) -> None:
            try:
                super().handle()
            except (ConnectionAbortedError, ConnectionResetError, BrokenPipeError):
                log.debug("the browser closed the connection")  # normal: a page was closed or a kept-open connection timed out

        # -- plumbing
        def _port(self) -> int:
            return int(self.server.server_address[1])

        def _origin(self) -> str | None:
            origin = (self.headers.get("Origin") or "").rstrip("/")
            return origin if origin in allowed else None

        def _host_ok(self) -> bool:
            return (self.headers.get("Host") or "").lower() in (f"127.0.0.1:{self._port()}", f"localhost:{self._port()}")

        def _headers(self, status: int, origin: str | None, length: int, content_type: str = "application/json", extra: dict[str, str] | None = None) -> None:
            self.send_response(status)
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", str(length))
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            if origin:
                self.send_header("Access-Control-Allow-Origin", origin)
                self.send_header("Access-Control-Expose-Headers", "Content-Length, Content-Range, Accept-Ranges")
                self.send_header("Vary", "Origin")
            for k, v in (extra or {}).items():
                self.send_header(k, v)
            self.end_headers()

        def _json(self, status: int, body: dict[str, Any] | None, origin: str | None = None) -> None:
            data = json.dumps(body).encode() if body is not None else b""
            self._headers(status, origin, len(data))
            if data and self.command != "HEAD":
                self.wfile.write(data)

        def _error(self, status: int, code: str, message: str, origin: str | None = None, **extra: Any) -> None:
            self._json(status, {"error": {"code": code, "message": message, **extra}}, origin)

        def _guard(self) -> str | None:
            """The allowed Origin, or None after an error was sent."""
            if not self._host_ok():
                self._error(403, "bad_host", "Not allowed.")
                return None
            origin = self._origin()
            if origin is None:
                self._error(403, "bad_origin", "This page is not allowed to use the helper.")
                return None
            return origin

        # -- verbs
        def do_OPTIONS(self) -> None:  # noqa: N802
            if not self._host_ok() or (origin := self._origin()) is None:
                return self._error(403, "bad_origin", "This page is not allowed to use the helper.")
            extra = {
                "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
                "Access-Control-Allow-Headers": "Content-Type, Range",
                "Access-Control-Max-Age": "600",
                "Access-Control-Allow-Private-Network": "true",  # Chrome asks this before a public site may call a local address
            }
            self._headers(204, origin, 0, extra=extra)

        def do_GET(self) -> None:  # noqa: N802
            if (origin := self._guard()) is None:
                return
            parts = [p for p in urlsplit(self.path).path.split("/") if p]
            if parts == ["hello"]:
                return self._json(200, {"app": "clipforge-helper", "version": 1, "busy": bridge.busy(), "max_height": bridge.max_height}, origin)
            if len(parts) in (2, 3) and parts[0] == "downloads" and DOWNLOAD_ID.match(parts[1]):
                item = bridge.get(parts[1])
                if item is None:
                    return self._error(404, "not_found", "No such download.", origin)
                if len(parts) == 2:
                    return self._json(200, item.public(), origin)
                if parts[2] == "file":
                    return self._send_file(item, origin)
            self._error(404, "not_found", "Not found.", origin)

        def do_HEAD(self) -> None:  # noqa: N802
            self.do_GET()

        def do_POST(self) -> None:  # noqa: N802
            if (origin := self._guard()) is None:
                return
            if urlsplit(self.path).path.rstrip("/") != "/downloads":
                return self._error(404, "not_found", "Not found.", origin)
            try:
                length = int(self.headers.get("Content-Length") or "0")
            except ValueError:
                length = 0
            if not 0 < length <= MAX_BODY:
                return self._error(400, "bad_request", "Send a small JSON body with the link.", origin)
            try:
                body = json.loads(self.rfile.read(length).decode("utf-8", "replace"))
                url = str(body.get("url", "")) if isinstance(body, dict) else ""
            except ValueError:
                url = ""
            try:
                item = bridge.start(url)
            except BadLink:
                return self._error(400, "unsupported_link", "Only plain YouTube video links can be downloaded.", origin)
            except Busy:
                return self._error(409, "busy", "The helper is already downloading a video. Wait for it to finish.", origin)
            self._json(202, item.public(), origin)

        def do_DELETE(self) -> None:  # noqa: N802
            if (origin := self._guard()) is None:
                return
            parts = [p for p in urlsplit(self.path).path.split("/") if p]
            if len(parts) == 2 and parts[0] == "downloads" and DOWNLOAD_ID.match(parts[1]) and bridge.remove(parts[1]):
                return self._headers(204, origin, 0)
            self._error(404, "not_found", "No such download.", origin)

        # -- the video itself, with byte ranges so the browser can read just the part it needs
        def _send_file(self, item: Download, origin: str) -> None:
            if item.status != "ready" or item.path is None or not item.path.is_file():
                return self._error(409, "not_ready", "The download is not finished.", origin)
            size = item.path.stat().st_size
            start, end, status = 0, size - 1, 200
            extra = {"Accept-Ranges": "bytes"}
            if rng := self.headers.get("Range"):
                parsed = parse_range(rng, size)
                if parsed is None:
                    return self._headers(416, origin, 0, extra={"Content-Range": f"bytes */{size}"})
                (start, end), status = parsed, 206
                extra["Content-Range"] = f"bytes {start}-{end}/{size}"
            ctype = mimetypes.guess_type(item.path.name)[0] or "application/octet-stream"
            self._headers(status, origin, end - start + 1, content_type=ctype, extra=extra)
            if self.command == "HEAD":
                return
            try:
                with item.path.open("rb") as f:
                    f.seek(start)
                    left = end - start + 1
                    while left > 0:
                        block = f.read(min(BLOCK, left))
                        if not block:
                            break
                        self.wfile.write(block)
                        left -= len(block)
            except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
                log.debug("the browser stopped reading the file")  # the page was closed or seeked elsewhere: nothing to do

    return _Server(("127.0.0.1", port), Handler)


def serve_in_background(server: ThreadingHTTPServer) -> threading.Thread:
    t = threading.Thread(target=server.serve_forever, name="bridge-http", daemon=True)
    t.start()
    return t
