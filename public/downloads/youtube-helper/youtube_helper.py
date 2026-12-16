"""Hilitr YouTube download helper. Runs on a normal home computer, never on the cloud server.

YouTube refuses video downloads from cloud servers (AWS and the like) but accepts a normal home connection. It does two jobs:

1. **On-device bridge (fast, needs no secret).** The Hilitr website open in the browser on THIS computer asks the helper, over
   ``http://127.0.0.1:47831``, to download a link. The helper downloads it with yt-dlp and the browser reads it straight from here and
   analyses it like a file picked from disk. Nothing is uploaded. See ``local_bridge.py`` for how it is locked down.
2. **Server queue (optional, needs the owner's secret).** When a user pastes a link on a computer that has no helper, the server parks
   it and this program picks it up, downloads it here, uploads the file to the server in small pieces, and the server then processes
   it like any other upload. This is slower (download + upload + the browser downloading it again) and is the fallback.

Start it with ``deploy/laptop/run-youtube-helper.ps1`` (run ``setup-youtube-helper.ps1`` once first for the server queue). For the
server queue it needs two environment variables:

* ``CLIPFORGE_HELPER_TOKEN``  the helper's secret (the run script reads it from an encrypted file; never type it into a shell history)
* ``CLIPFORGE_HELPER_URL``    the website address, for example https://clipforge-frontend-woad.vercel.app (the website forwards
                              /api calls to the server, which is also the only address that works on some campus networks)

Safety:
* It only ever downloads links of the exact form https://www.youtube.com/watch?v=<11 characters>, whatever the server says.
* It only talks to ``/api/helper/*`` on the configured address, with its own secret. It has no access to any user account.
* Downloads go into a temporary folder that is deleted afterwards, whether the job worked, failed or was cancelled.
"""

from __future__ import annotations

import argparse
import hashlib
import http.client
import json
import logging
import os
import re
import shutil
import sys
import tempfile
import threading
import time
import urllib.parse
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Protocol

log = logging.getLogger("clipforge.helper")

YOUTUBE_URL = re.compile(r"^https://www\.youtube\.com/watch\?v=[A-Za-z0-9_-]{11}$")
HEARTBEAT_EVERY_S = 20.0
PROGRESS_EVERY_S = 3.0
DOWNLOAD_SHARE = (0.05, 0.70)  # share of the progress bar used while downloading
UPLOAD_SHARE = (0.70, 0.92)    # ... and while uploading to the server
MAX_CHUNK = 2 * 1024 * 1024  # small pieces: on a slow or dropping connection each one finishes (or is retried) quickly


class Cancelled(Exception):
    """The user cancelled the import, or the video entry is gone: stop quietly and delete what was downloaded."""


class ServerClosed(Exception):
    """The server ended this job itself (too long, storage full ...) and already told the user why."""


@dataclass
class Reply:
    status: int
    data: dict[str, Any] | None


class Api(Protocol):
    def call(self, method: str, path: str, *, query: dict[str, Any] | None = None, json_body: dict[str, Any] | None = None, raw: bytes | None = None, headers: dict[str, str] | None = None) -> Reply: ...


class Downloader(Protocol):
    def fetch_info(self, url: str) -> tuple[str, float | None]: ...

    def download(self, url: str, dest_dir: Path, *, max_bytes: int, max_minutes: int, max_height: int, on_progress: Callable[[float, str], None]) -> Path: ...


# ------------------------------------------------------------------------------------------------ network
class HttpApi:
    """The real transport: HTTPS calls to ``<base>/api/helper/...`` with the helper's secret."""

    def __init__(self, base_url: str, token: str, timeout: float = 90.0) -> None:
        base = base_url.strip().rstrip("/")
        local = re.match(r"^http://(localhost|127\.0\.0\.1)(:\d+)?$", base)
        if not base.startswith("https://") and not local:
            raise ValueError("CLIPFORGE_HELPER_URL must be an https:// address (the secret is sent with every call).")
        if not token or len(token) < 20:
            raise ValueError("CLIPFORGE_HELPER_TOKEN is missing or too short.")
        self.base, self.token, self.timeout = base, token, timeout

    def call(self, method: str, path: str, *, query: dict[str, Any] | None = None, json_body: dict[str, Any] | None = None, raw: bytes | None = None, headers: dict[str, str] | None = None) -> Reply:
        parts = urllib.parse.urlsplit(self.base)
        target = f"{parts.path.rstrip('/')}/api/helper{path}" + (("?" + urllib.parse.urlencode(query)) if query else "")
        data = raw if raw is not None else (json.dumps(json_body).encode() if json_body is not None else None)
        h = {"Authorization": f"Bearer {self.token}", "Accept": "application/json", "User-Agent": "clipforge-helper/1"}
        if raw is not None:
            h["Content-Type"] = "application/octet-stream"
        elif json_body is not None:
            h["Content-Type"] = "application/json"
        h.update(headers or {})
        # http.client does not follow redirects (the secret is never forwarded elsewhere) and verifies HTTPS certificates by default.
        conn_cls = http.client.HTTPSConnection if parts.scheme == "https" else http.client.HTTPConnection
        conn = conn_cls(parts.hostname or "", parts.port, timeout=self.timeout)
        try:
            conn.request(method, target, body=data, headers=h)
            resp = conn.getresponse()
            return Reply(resp.status, _json(resp.read()))
        except (OSError, http.client.HTTPException) as exc:
            raise ConnectionError(f"could not reach the server: {exc}") from exc
        finally:
            conn.close()


def _json(body: bytes) -> dict[str, Any] | None:
    if not body:
        return None
    try:
        parsed = json.loads(body.decode("utf-8", "replace"))
    except ValueError:
        return None
    return parsed if isinstance(parsed, dict) else None


def _error_code(reply: Reply) -> str:
    err = (reply.data or {}).get("error")
    return str(err.get("code")) if isinstance(err, dict) else ""


def _error_details(reply: Reply) -> dict[str, Any]:
    err = (reply.data or {}).get("error")
    det = err.get("details") if isinstance(err, dict) else None
    return det if isinstance(det, dict) else {}


# ------------------------------------------------------------------------------------------------ progress + heartbeat
class Reporter:
    """Sends progress to the server (at most every few seconds) and keeps a heartbeat going while a long step is quiet.

    A 404 / 409 / 410 answer means the user cancelled or the video entry is gone: ``cancelled`` turns on, and the next ``check()`` stops the work.
    """

    def __init__(self, api: Api, job_id: str) -> None:
        self.api, self.job_id = api, job_id
        self.cancelled = False
        self._lock = threading.Lock()
        self._last_sent = 0.0
        self._state = (DOWNLOAD_SHARE[0], "Downloading", "")
        self._stop = threading.Event()
        self._thread: threading.Thread | None = None

    def start(self) -> None:
        self._thread = threading.Thread(target=self._beat, name="helper-heartbeat", daemon=True)
        self._thread.start()

    def stop(self) -> None:
        self._stop.set()
        if self._thread:
            self._thread.join(timeout=5)

    def check(self) -> None:
        if self.cancelled:
            raise Cancelled()

    def report(self, progress: float, stage: str, message: str = "", *, force: bool = False) -> None:
        with self._lock:
            self._state = (progress, stage, message)
            if not force and time.monotonic() - self._last_sent < PROGRESS_EVERY_S:
                return
            self._send()

    def _send(self) -> None:
        progress, stage, message = self._state
        try:
            r = self.api.call("POST", f"/jobs/{self.job_id}/progress", json_body={"progress": round(min(max(progress, 0.0), 0.95), 4), "stage": stage[:40], "message": message[:120]})
        except ConnectionError as exc:
            log.warning("progress not sent: %s", exc)  # a short network gap is fine; the heartbeat keeps trying
            return
        self._last_sent = time.monotonic()
        if r.status in (404, 409, 410):
            self.cancelled = True

    def _beat(self) -> None:
        while not self._stop.wait(HEARTBEAT_EVERY_S):
            with self._lock:
                if time.monotonic() - self._last_sent >= HEARTBEAT_EVERY_S:
                    self._send()


# ------------------------------------------------------------------------------------------------ the helper
class Helper:
    def __init__(self, api: Api, downloader: Downloader, work_root: Path, *, sleep: Callable[[float], None] = time.sleep) -> None:
        self.api, self.downloader, self.work_root, self._sleep = api, downloader, work_root, sleep
        work_root.mkdir(parents=True, exist_ok=True)

    # -- one polling round: returns True when a job was handled
    def poll_once(self) -> bool:
        reply = self.api.call("POST", "/claim")
        if reply.status == 204 or reply.data is None:
            return False
        if reply.status != 200:
            raise ConnectionError(f"claim answered {reply.status} ({_error_code(reply) or 'no detail'})")
        self.process(reply.data)
        return True

    def run_forever(self, poll_seconds: float = 20.0) -> None:
        backoff = poll_seconds
        log.info("helper started; waiting for YouTube links")
        while True:
            try:
                busy = self.poll_once()
                backoff = poll_seconds
                if busy:
                    continue  # look for the next waiting link at once
            except ConnectionError as exc:
                log.warning("%s; trying again in %.0f s", exc, backoff)
                backoff = min(backoff * 2, 120.0)
            except Exception:
                log.exception("unexpected error; carrying on")
            self._sleep(backoff)

    # -- one job
    def process(self, job: dict[str, Any]) -> None:
        job_id, url = str(job.get("job_id", "")), str(job.get("url", ""))
        if not re.fullmatch(r"[A-Za-z0-9_-]{1,64}", job_id):
            log.error("server sent a malformed job id; ignoring it")
            return
        reporter = Reporter(self.api, job_id)
        work = Path(tempfile.mkdtemp(prefix=f"cfhelper_{job_id}_", dir=self.work_root))
        reporter.start()
        try:
            if not YOUTUBE_URL.match(url):
                self._fail(job_id, "Unsupported link")  # never download anything but a plain YouTube watch link
                return
            log.info("job %s: reading the link", job_id)
            title, duration = self.downloader.fetch_info(url)
            r = self.api.call("POST", f"/jobs/{job_id}/info", json_body={"title": title[:300], "duration_s": duration})
            if r.status in (404, 409, 410):
                raise Cancelled()
            if r.status != 200:
                raise ServerClosed()  # for example "video too long": the server already told the user
            reporter.report(DOWNLOAD_SHARE[0], "Downloading", "Starting the download", force=True)

            def on_progress(frac: float, message: str) -> None:
                reporter.check()
                lo, hi = DOWNLOAD_SHARE
                reporter.report(lo + (hi - lo) * min(max(frac, 0.0), 1.0), "Downloading", message)

            path = self.downloader.download(url, work, max_bytes=int(job["max_bytes"]), max_minutes=int(job["max_minutes"]), max_height=int(job["max_height"]), on_progress=on_progress)
            reporter.check()
            self._upload(job_id, path, int(job.get("chunk_size") or MAX_CHUNK), reporter)
            log.info("job %s: handed over to the server", job_id)
        except Cancelled:
            log.info("job %s: cancelled by the user; cleaning up", job_id)
        except ServerClosed:
            log.info("job %s: the server closed this job", job_id)
        except ConnectionError as exc:
            log.warning("job %s: lost the connection (%s); the server will offer it again", job_id, exc)
        except Exception as exc:
            if reporter.cancelled:
                log.info("job %s: cancelled by the user; cleaning up", job_id)
            else:
                log.warning("job %s failed: %s", job_id, str(exc)[:300])
                self._fail(job_id, str(exc))
        finally:
            reporter.stop()
            shutil.rmtree(work, ignore_errors=True)

    def _fail(self, job_id: str, reason: str) -> None:
        try:
            self.api.call("POST", f"/jobs/{job_id}/fail", json_body={"reason": reason[:1500]})
        except ConnectionError as exc:
            log.warning("could not report the failure: %s", exc)

    def _upload(self, job_id: str, path: Path, chunk_size: int, reporter: Reporter) -> None:
        total = path.stat().st_size
        if total <= 0:
            raise RuntimeError("the downloaded file is empty")
        digest = hashlib.sha256()
        with path.open("rb") as f:
            for block in iter(lambda: f.read(1024 * 1024), b""):
                digest.update(block)
        size = max(256 * 1024, min(chunk_size, MAX_CHUNK))
        for _attempt in range(3):  # a whole-file retry only happens if the server says the pieces did not add up
            offset = 0
            with path.open("rb") as f:
                while offset < total:
                    reporter.check()
                    f.seek(offset)
                    data = f.read(min(size, total - offset))
                    offset = self._put_chunk(job_id, offset, total, data, reporter)
                    lo, hi = UPLOAD_SHARE
                    reporter.report(lo + (hi - lo) * offset / total, "Uploading", f"Uploading {int(100 * offset / total)}%")
            r = self.api.call("POST", f"/jobs/{job_id}/complete", json_body={"size_bytes": total, "sha256": digest.hexdigest()})
            if r.status == 200:
                return
            if r.status in (404, 410) or (r.status == 409 and _error_code(r) == "job_not_running"):
                raise Cancelled()
            if r.status == 409 and _error_code(r) == "upload_incomplete":
                log.warning("server has %s of %s bytes; uploading again", _error_details(r).get("received_bytes"), total)
                continue
            raise ServerClosed() if 400 <= r.status < 500 else ConnectionError(f"complete answered {r.status}")
        raise RuntimeError("the upload kept coming out wrong")

    def _put_chunk(self, job_id: str, offset: int, total: int, data: bytes, reporter: Reporter) -> int:
        """Send one piece; returns the offset the server now has (it is the source of truth, so a resume needs no guessing)."""
        delay = 1.0
        for _ in range(40):  # with the 30 s cap on the delay this rides out about 20 minutes of no network before the server is told to offer the job again
            try:
                r = self.api.call("PUT", f"/jobs/{job_id}/chunk", query={"offset": offset, "total": total}, raw=data, headers={"X-Chunk-SHA256": hashlib.sha256(data).hexdigest()})
            except ConnectionError as exc:
                log.warning("chunk at %d not sent (%s); retrying", offset, exc)
                self._sleep(delay)
                delay = min(delay * 2, 30.0)
                continue
            if r.status == 200 and r.data:
                return int(r.data["received_bytes"])
            if r.status == 409 and _error_code(r) == "offset_mismatch":
                return int(_error_details(r)["received_bytes"])
            if r.status in (404, 410) or (r.status == 409 and _error_code(r) == "job_not_running"):
                raise Cancelled()
            if r.status in (413, 422):
                raise ServerClosed()  # too large or the owner's storage is full: the server told the user
            if r.status == 400 and _error_code(r) == "chunk_corrupt":
                continue  # damaged in transit: send it again
            if r.status >= 500 or r.status == 429:
                self._sleep(delay)
                delay = min(delay * 2, 30.0)
                continue
            raise RuntimeError(f"the server refused a piece of the upload ({r.status} {_error_code(r)})")
        raise ConnectionError("the upload kept failing")


# ------------------------------------------------------------------------------------------------ yt-dlp
class YtDlpDownloader:
    """Downloads with yt-dlp, the same settings the server used when it could still download from YouTube itself."""

    def __init__(self) -> None:
        import yt_dlp  # noqa: F401  (fail early with a clear message when it is not installed)

        # Reading a YouTube page takes seconds (it runs YouTube's own scripts), so the answer from ``fetch_info`` is kept and the
        # download that follows reuses it instead of reading the same page a second time.
        self._pending: dict[str, dict[str, Any]] = {}
        self._pending_lock = threading.Lock()

    @staticmethod
    def _ffmpeg() -> str | None:
        try:
            import imageio_ffmpeg

            return imageio_ffmpeg.get_ffmpeg_exe()
        except Exception:
            return shutil.which("ffmpeg")

    def _opts(self, dest_dir: Path | None, *, max_bytes: int, max_minutes: int, max_height: int, hook: Callable[[dict[str, Any]], None] | None) -> dict[str, Any]:
        from yt_dlp.utils import match_filter_func

        h = max_height
        opts: dict[str, Any] = {
            "format": f"bv*[height<={h}][vcodec^=avc1][ext=mp4]+ba[ext=m4a]/b[height<={h}][vcodec^=avc1][ext=mp4]/bv*[height<={h}][ext=mp4]+ba[ext=m4a]/bv*[height<={h}]+ba/b[height<={h}]/b",
            "merge_output_format": "mp4",
            "outtmpl": {"default": str((dest_dir or Path(".")) / "source.%(ext)s")},
            "noplaylist": True,
            "playlist_items": "1",
            "max_filesize": max_bytes or None,
            "match_filter": match_filter_func(f"duration <= {max_minutes * 60 + 5}") if max_minutes else None,
            "socket_timeout": 30,
            "retries": 3,
            "fragment_retries": 3,
            # YouTube serves video in many small fragments; downloading several at once (instead of yt-dlp's default of one at a
            # time) is the single biggest speed win available here, since the link is already running on the owner's own
            # connection. 4 is a safe middle ground: meaningfully faster without looking like abuse to YouTube's servers.
            "concurrent_fragment_downloads": 4,
            "quiet": True,
            "no_warnings": True,
            "noprogress": True,
            "consoletitle": False,
            "overwrites": True,
            "enable_file_urls": False,
            "cachedir": False,
            "writethumbnail": False,
            "writesubtitles": False,
            "progress_hooks": [hook] if hook else [],
        }
        ff = self._ffmpeg()
        if ff:
            opts["ffmpeg_location"] = ff
        if shutil.which("node"):
            opts["js_runtimes"] = {"node": {}}
        return opts

    def fetch_info(self, url: str) -> tuple[str, float | None]:
        import yt_dlp

        with yt_dlp.YoutubeDL(self._opts(None, max_bytes=0, max_minutes=0, max_height=1080, hook=None) | {"skip_download": True}) as ydl:
            info = ydl.extract_info(url, download=False, process=False)  # process=False: no format is chosen yet, the download chooses
        if not isinstance(info, dict) or info.get("_type") in ("playlist", "multi_video", "url", "url_transparent"):
            raise RuntimeError("That link does not point to one video.")
        with self._pending_lock:
            self._pending[url] = info
        return str(info.get("title") or "YouTube video")[:300], float(info["duration"]) if info.get("duration") else None

    def download(self, url: str, dest_dir: Path, *, max_bytes: int, max_minutes: int, max_height: int, on_progress: Callable[[float, str], None]) -> Path:
        import yt_dlp

        def hook(d: dict[str, Any]) -> None:
            if d.get("status") == "downloading":
                total = d.get("total_bytes") or d.get("total_bytes_estimate") or 0
                done = d.get("downloaded_bytes") or 0
                frac = min(done / total, 1.0) if total else 0.0
                speed = d.get("speed")
                on_progress(frac, f"Downloading {int(frac * 100)}%" + (f" · {speed / 1_048_576:.1f} MB/s" if speed else ""))
            elif d.get("status") == "finished":
                on_progress(1.0, "Merging audio and video")

        with self._pending_lock:
            info = self._pending.pop(url, None)
        with yt_dlp.YoutubeDL(self._opts(dest_dir, max_bytes=max_bytes, max_minutes=max_minutes, max_height=max_height, hook=hook)) as ydl:
            if info is not None:
                ydl.process_ie_result(info, download=True)
            else:
                ydl.download([url])
        files = [p for p in dest_dir.iterdir() if p.is_file() and p.stem == "source" and p.suffix.lower() in (".mp4", ".mkv", ".webm", ".mov", ".m4v")]
        if not files:
            raise RuntimeError("The download finished but produced no video file.")
        return max(files, key=lambda p: p.stat().st_size)


# ------------------------------------------------------------------------------------------------ entry point
def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Hilitr YouTube download helper")
    ap.add_argument("--once", action="store_true", help="check for one waiting link, handle it, and exit")
    ap.add_argument("--poll", type=float, default=20.0, help="seconds between checks when nothing is waiting (default 20)")
    ap.add_argument("--work", default=str(Path(tempfile.gettempdir()) / "clipforge-helper"), help="folder for temporary downloads")
    ap.add_argument("--local-port", type=int, default=47831, help="port for the on-device bridge the website in this computer's browser uses (0 turns it off)")
    ap.add_argument("--allow-origin", action="append", default=[], help="another website address allowed to use the bridge (repeatable)")
    ap.add_argument("--max-height", type=int, default=1080, help="tallest picture, in pixels, the bridge downloads (use 720 on a slow connection)")
    args = ap.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s", datefmt="%H:%M:%S")
    base, token = os.environ.get("CLIPFORGE_HELPER_URL", ""), os.environ.get("CLIPFORGE_HELPER_TOKEN", "")
    use_server = bool(base and token)  # without the owner's secret the helper still works for this computer's own browser
    if not use_server and not args.local_port:
        print("Cannot start: set CLIPFORGE_HELPER_URL and CLIPFORGE_HELPER_TOKEN, or leave the on-device bridge on.", file=sys.stderr)
        return 2
    try:
        downloader = YtDlpDownloader()
        api = HttpApi(base, token) if use_server else None
        helper = Helper(api, downloader, Path(args.work)) if api else None
        ping = api.call("GET", "/ping") if api else None
    except (ValueError, ImportError, ConnectionError) as exc:
        print(f"Cannot start: {exc}", file=sys.stderr)
        return 2
    if ping is not None and ping.status != 200:
        print(f"The server does not accept this helper yet (answer {ping.status} {_error_code(ping)}). Run the setup script, wait about 5 minutes, and try again.", file=sys.stderr)
        return 3
    if args.local_port:
        import local_bridge  # next to this file; imported here so the tests of the server queue do not need it

        origins = (*local_bridge.DEFAULT_ORIGINS, *args.allow_origin, *([base.rstrip("/")] if use_server else []))
        bridge = local_bridge.Bridge(downloader, Path(args.work), link_ok=lambda u: bool(YOUTUBE_URL.match(u)), max_height=args.max_height)
        try:
            server = local_bridge.make_server(bridge, args.local_port, origins)
        except OSError as exc:
            print(f"Cannot start: port {args.local_port} is busy ({exc}). Is the helper already running?", file=sys.stderr)
            return 4
        local_bridge.serve_in_background(server)
        log.info("on-device bridge ready on http://127.0.0.1:%d (the Hilitr website in this computer's browser downloads through it)", args.local_port)
    if helper is None:
        log.info("no server secret set: working for this computer's own browser only")
        try:
            threading.Event().wait()
        except KeyboardInterrupt:
            log.info("stopped")
        return 0
    if args.once:
        helper.poll_once()
        return 0
    helper.run_forever(args.poll)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
