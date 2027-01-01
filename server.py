#!/usr/bin/env python3
"""
ZOYI-OneClick-Flasher Local Direct-Write Engine (Python 3 stdlib only)
- Binds strictly to 127.0.0.1 (never exposes to LAN)
- Auto-detects removable instrument drives (<= 512 MB) on Windows / macOS
- Supports --mock-drive <dir> for safe offline automated testing
- Enforces hard security whitelist against system drives, >512 MB disks, and path traversal
"""

from __future__ import annotations

import argparse
import ctypes
import hashlib
import json
import mimetypes
import os
import platform
import re
import shutil
import socket
import sys
import threading
import urllib.parse
import webbrowser
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

ROOT_DIR = Path(__file__).resolve().parent
MAX_REMOVABLE_DRIVE_BYTES = 512 * 1024 * 1024  # 512 MiB hard safety cap
SERVER_VERSION = "2.0.0"

FORBIDDEN_POSIX_PREFIXES = (
    "/System",
    "/Users",
    "/Applications",
    "/Library",
    "/etc",
    "/var",
    "/usr",
    "/bin",
    "/sbin",
    "/private/etc",
    "/private/var",
    "/opt",
    "/home",
    "/root",
    "/boot",
    "/dev",
    "/proc",
    "/sys",
)

FORBIDDEN_WINDOWS_ROOTS = ("c:\\", "c:/", "c:")


def format_bytes(num: int) -> str:
    if num < 1024:
        return f"{num} B"
    if num < 1024 * 1024:
        return f"{num / 1024:.1f} KiB"
    return f"{num / (1024 * 1024):.2f} MiB"


def load_catalog() -> Dict[str, Any]:
    catalog_path = ROOT_DIR / "catalog.json"
    with catalog_path.open("r", encoding="utf-8") as f:
        return json.load(f)


def is_forbidden_system_path(raw_path: str) -> bool:
    if not raw_path or "\x00" in raw_path:
        return True
    s = raw_path.strip()
    low = s.lower().replace("/", "\\")
    if low in ("c:", "c:\\") or low.startswith("c:\\"):
        return True
    if "\\windows" in low or "\\program files" in low or "\\users\\" in low:
        return True
    norm_posix = s.replace("\\", "/")
    if norm_posix.rstrip("/") in ("", "/Volumes"):
        return True
    for prefix in FORBIDDEN_POSIX_PREFIXES:
        if norm_posix == prefix or norm_posix.startswith(prefix + "/"):
            return True
    return False


def has_path_traversal(segment: str) -> bool:
    if "\x00" in segment:
        return True
    parts = re.split(r"[\\/]+", segment)
    return ".." in parts


def validate_subdir(subdir: str) -> Tuple[bool, str]:
    if subdir == "":
        return True, ""
    if has_path_traversal(subdir) or subdir.startswith(("/", "\\")) or ":" in subdir:
        return False, "目标子目录包含非法路径或穿越字符（..）"
    if not re.fullmatch(r"[A-Za-z0-9_-]{1,64}", subdir):
        return False, f"目标子目录名称不合法：{subdir}"
    return True, subdir


def validate_filename(filename: str, allowed_extensions: List[str]) -> Tuple[bool, str]:
    if not filename or has_path_traversal(filename):
        return False, "目标文件名包含非法路径穿越字符"
    if "/" in filename or "\\" in filename or ":" in filename or "\x00" in filename:
        return False, "目标文件名不能包含目录分隔符"
    if filename.startswith("."):
        return False, "禁止写入以点号开头的隐藏文件（如 ._*）"
    ext = Path(filename).suffix
    allowed_lower = [e.lower() for e in allowed_extensions]
    if ext.lower() not in allowed_lower:
        return False, f"扩展名不匹配：仅允许 {' / '.join(allowed_extensions)}，当前为 {ext or '无后缀'}"
    return True, filename


def check_board_id(payload: bytes, filename: str, board_rule: Optional[Dict[str, Any]]) -> Optional[str]:
    if not board_rule:
        return None
    scan_region = payload[:262144]

    def hex_patterns(hex_str: str) -> Tuple[bytes, bytes]:
        clean = hex_str.lower().replace("0x", "")
        be = bytes.fromhex(clean)
        return be, be[::-1]

    exp_be, exp_le = hex_patterns(board_rule["expectedHex"])
    expected_found = (exp_be in scan_region) or (exp_le in scan_region)

    for bad in board_rule.get("forbidden", []):
        bad_be, bad_le = hex_patterns(bad["hex"])
        bin_hit = (bad_be in scan_region) or (bad_le in scan_region)
        name_hit = (
            bad["ascii"].upper() in filename.upper()
            and board_rule["expectedAscii"].upper() not in filename.upper()
        )
        if (bin_hit and not expected_found) or name_hit:
            return (
                f"型号防呆拦截：检测到固件含 {bad['model']} ({bad['hex']}) 标识，"
                f"禁止写入目标机型（期望 {board_rule['expectedHex']}）"
            )
    return None


def scan_mock_drives(mock_root: Path, expected_volume: str) -> List[Dict[str, Any]]:
    drives: List[Dict[str, Any]] = []
    if not mock_root.exists() or not mock_root.is_dir():
        return drives

    candidates: List[Path] = []
    if (mock_root / ".zoyi-volume-label").exists():
        candidates.append(mock_root)
    else:
        sub_labeled = [
            p for p in sorted(mock_root.iterdir())
            if p.is_dir() and (p / ".zoyi-volume-label").exists()
        ]
        if sub_labeled:
            candidates.extend(sub_labeled)
        else:
            candidates.append(mock_root)

    exp_tokens = [t.strip().upper() for t in re.split(r"[/,\s]+", expected_volume or "") if t.strip()]
    for cand in candidates:
        label_file = cand / ".zoyi-volume-label"
        if label_file.exists():
            label = label_file.read_text(encoding="utf-8").strip() or cand.name
        else:
            label = cand.name
        usage = shutil.disk_usage(cand)
        # Report a realistic 16 MiB virtual capacity if mock dir lives on a large host disk
        sim_total = min(usage.total, 16 * 1024 * 1024)
        sim_free = min(usage.free, 14 * 1024 * 1024)
        rec = bool(exp_tokens and label.upper() in exp_tokens)
        drives.append({
            "path": str(cand.resolve()),
            "name": cand.name,
            "label": label,
            "total_bytes": sim_total,
            "free_bytes": sim_free,
            "free_human": format_bytes(sim_free),
            "recommended": rec,
            "is_mock": True,
        })
    drives.sort(key=lambda d: (not d["recommended"], d["label"].lower()))
    return drives


def scan_live_drives(expected_volume: str) -> List[Dict[str, Any]]:
    drives: List[Dict[str, Any]] = []
    sys_name = platform.system()
    exp_tokens = [t.strip().upper() for t in re.split(r"[/,\s]+", expected_volume or "") if t.strip()]

    if sys_name == "Windows":
        try:
            kernel32 = ctypes.windll.kernel32  # type: ignore[attr-defined]
            bitmask = kernel32.GetLogicalDrives()
            for idx in range(26):
                if not (bitmask & (1 << idx)):
                    continue
                letter = chr(65 + idx)
                root = f"{letter}:\\"
                if letter.upper() == "C":
                    continue
                # DRIVE_REMOVABLE == 2
                if kernel32.GetDriveTypeW(root) != 2:
                    continue
                try:
                    usage = shutil.disk_usage(root)
                except OSError:
                    continue
                if usage.total <= 0 or usage.total > MAX_REMOVABLE_DRIVE_BYTES:
                    continue
                vol_buf = ctypes.create_unicode_buffer(261)
                ok = kernel32.GetVolumeInformationW(
                    root, vol_buf, 261, None, None, None, None, 0
                )
                label = vol_buf.value.strip() if ok and vol_buf.value else f"{letter}:"
                rec = bool(exp_tokens and label.upper() in exp_tokens)
                drives.append({
                    "path": root,
                    "name": root,
                    "label": label,
                    "total_bytes": usage.total,
                    "free_bytes": usage.free,
                    "free_human": format_bytes(usage.free),
                    "recommended": rec,
                    "is_mock": False,
                })
        except Exception:
            return []
    elif sys_name == "Darwin":
        vol_root = Path("/Volumes")
        if vol_root.exists():
            for entry in sorted(vol_root.iterdir()):
                if entry.is_symlink() or not entry.is_dir():
                    continue
                try:
                    real = str(entry.resolve())
                    if real == "/" or is_forbidden_system_path(real):
                        continue
                    if not os.path.ismount(real):
                        continue
                    usage = shutil.disk_usage(real)
                except OSError:
                    continue
                if usage.total <= 0 or usage.total > MAX_REMOVABLE_DRIVE_BYTES:
                    continue
                label = entry.name
                rec = bool(exp_tokens and label.upper() in exp_tokens)
                drives.append({
                    "path": real,
                    "name": entry.name,
                    "label": label,
                    "total_bytes": usage.total,
                    "free_bytes": usage.free,
                    "free_human": format_bytes(usage.free),
                    "recommended": rec,
                    "is_mock": False,
                })
    else:
        # Linux /media and /run/media fallback
        for base in (Path("/media"), Path("/run/media")):
            if not base.exists():
                continue
            for entry in base.rglob("*"):
                if not entry.is_dir() or not os.path.ismount(entry):
                    continue
                try:
                    usage = shutil.disk_usage(entry)
                except OSError:
                    continue
                if usage.total <= 0 or usage.total > MAX_REMOVABLE_DRIVE_BYTES:
                    continue
                label = entry.name
                rec = bool(exp_tokens and label.upper() in exp_tokens)
                drives.append({
                    "path": str(entry.resolve()),
                    "name": entry.name,
                    "label": label,
                    "total_bytes": usage.total,
                    "free_bytes": usage.free,
                    "free_human": format_bytes(usage.free),
                    "recommended": rec,
                    "is_mock": False,
                })

    drives.sort(key=lambda d: (not d["recommended"], d["label"].lower()))
    return drives


class FlasherAppContext:
    def __init__(self, mock_drive: Optional[Path], static_dir: Path):
        self.mock_drive = mock_drive.resolve() if mock_drive else None
        self.static_dir = static_dir
        self.catalog = load_catalog()
        self.models_by_id: Dict[str, Dict[str, Any]] = {
            m["id"]: m for m in self.catalog.get("models", [])
        }

    def list_drives(self, model_id: str) -> List[Dict[str, Any]]:
        model = self.models_by_id.get(model_id)
        expected_vol = model["boot"]["volumeLabel"] if model else ""
        if self.mock_drive is not None:
            return scan_mock_drives(self.mock_drive, expected_vol)
        return scan_live_drives(expected_vol)

    def resolve_and_validate_drive(self, raw_drive_path: str) -> Tuple[Optional[Path], Optional[str]]:
        if not raw_drive_path or has_path_traversal(raw_drive_path):
            return None, "目标磁盘路径非法或包含路径穿越（..）"
        if is_forbidden_system_path(raw_drive_path):
            return None, f"安全白名单拦截：严禁写入系统目录或系统盘（{raw_drive_path}）"

        if self.mock_drive is not None:
            try:
                resolved = Path(raw_drive_path).resolve()
            except OSError:
                return None, "无法解析模拟盘路径"
            mock_root_str = str(self.mock_drive)
            resolved_str = str(resolved)
            if resolved_str != mock_root_str and not resolved_str.startswith(mock_root_str + os.sep):
                return None, f"安全白名单拦截：目标路径不在允许的模拟盘根目录内（{raw_drive_path}）"
            if not resolved.exists() or not resolved.is_dir():
                return None, "模拟目标盘目录不存在"
            return resolved, None

        # Live mode: strictly must match one of the live detected safe removable drives (<= 512 MB)
        allowed_drives = scan_live_drives("")
        try:
            req_real = str(Path(raw_drive_path).resolve())
        except OSError:
            return None, "无法解析目标磁盘路径"
        for d in allowed_drives:
            if str(Path(d["path"]).resolve()) == req_real:
                usage = shutil.disk_usage(req_real)
                if usage.total > MAX_REMOVABLE_DRIVE_BYTES:
                    return None, "安全白名单拦截：目标磁盘容量超过 512 MB 上限"
                return Path(req_real), None
        return None, "安全白名单拦截：目标路径不在已验证的 ≤512MB 可移动仪表盘列表中"

    def flash_firmware(
        self,
        *,
        model_id: str,
        raw_drive_path: str,
        target_subdir: str,
        target_filename: str,
        payload: bytes,
        expected_sha256: str = "",
        clean_old: bool = True,
        clean_mac_dot: bool = True,
    ) -> Tuple[int, Dict[str, Any]]:
        model = self.models_by_id.get(model_id)
        if not model:
            return 400, {"ok": False, "error": f"未知机型 ID：{model_id}"}

        drive_path, drive_err = self.resolve_and_validate_drive(raw_drive_path)
        if drive_err or drive_path is None:
            return 403, {"ok": False, "error": drive_err or "磁盘校验失败"}

        sub_ok, sub_val = validate_subdir(target_subdir)
        if not sub_ok:
            return 400, {"ok": False, "error": sub_val}

        boot = model["boot"]
        allowed_exts = boot.get("extensions", [".bin"])
        fn_ok, fn_val = validate_filename(target_filename, allowed_exts)
        if not fn_ok:
            return 400, {"ok": False, "error": fn_val}

        if len(payload) == 0:
            return 400, {"ok": False, "error": "固件载荷为 0 字节，拒绝写入"}

        max_size = int(boot.get("maxSizeBytes", 16 * 1024 * 1024))
        if len(payload) > max_size:
            return 400, {
                "ok": False,
                "error": f"固件体积超出上限：{format_bytes(len(payload))} > {format_bytes(max_size)}",
            }

        board_err = check_board_id(payload, fn_val, boot.get("boardId"))
        if board_err:
            return 400, {"ok": False, "error": board_err}

        actual_sha = hashlib.sha256(payload).hexdigest()
        if expected_sha256 and expected_sha256.lower() != actual_sha.lower():
            return 400, {"ok": False, "error": "上传数据 SHA-256 与前端校验摘要不一致，已中止写入"}

        target_dir = (drive_path / sub_val) if sub_val else drive_path
        # Final containment guard after joining
        try:
            target_dir_real = target_dir.resolve()
            drive_real = drive_path.resolve()
            if str(target_dir_real) != str(drive_real) and not str(target_dir_real).startswith(str(drive_real) + os.sep):
                return 403, {"ok": False, "error": "安全白名单拦截：目标子目录越界"}
        except OSError as exc:
            return 500, {"ok": False, "error": f"路径解析失败：{exc}"}

        target_dir.mkdir(parents=True, exist_ok=True)
        target_file = target_dir / fn_val

        cleaned_files: List[str] = []
        allowed_lower = {e.lower() for e in allowed_exts}
        try:
            for existing in list(target_dir.iterdir()):
                if not existing.is_file():
                    continue
                ename = existing.name
                if ename in (".zoyi-volume-label", ".simulate_reboot_after_write"):
                    continue
                if clean_mac_dot and (ename.startswith("._") or ename == ".DS_Store"):
                    existing.unlink(missing_ok=True)
                    cleaned_files.append(ename)
                elif clean_old and existing.suffix.lower() in allowed_lower:
                    existing.unlink(missing_ok=True)
                    cleaned_files.append(ename)
        except OSError:
            pass

        # Write firmware bytes and fsync
        try:
            with target_file.open("wb") as fp:
                fp.write(payload)
                fp.flush()
                try:
                    os.fsync(fp.fileno())
                except OSError:
                    # Device may reboot/disconnect immediately on flush
                    return 200, {
                        "ok": True,
                        "status": "flashed_device_rebooted",
                        "target_path": str(target_file),
                        "sha256": actual_sha,
                        "bytes_written": len(payload),
                        "cleaned_files": cleaned_files,
                        "message": "固件已写入并在刷盘瞬间触发仪表自动重启断盘（AT32/UF2 正常升级现象）。",
                    }
        except OSError as exc:
            return 500, {"ok": False, "error": f"写入仪表盘失败：{exc}"}

        # Read-back SHA-256 verification (gracefully handles AT32/UF2 instant disconnect)
        try:
            if (drive_path / ".simulate_reboot_after_write").exists():
                raise FileNotFoundError("Simulated AT32/UF2 drive disconnect right after write")
            readback_sha = hashlib.sha256(target_file.read_bytes()).hexdigest()
        except (FileNotFoundError, OSError):
            return 200, {
                "ok": True,
                "status": "flashed_device_rebooted",
                "target_path": str(target_file),
                "sha256": actual_sha,
                "bytes_written": len(payload),
                "cleaned_files": cleaned_files,
                "message": "固件写入完成，仪表引导盘已自动断开并进入重启升级流程（正常现象，非错误）。",
            }

        if readback_sha != actual_sha:
            return 500, {"ok": False, "error": "写后读回 SHA-256 不一致，请勿拔线并重新写入！"}

        return 200, {
            "ok": True,
            "status": "flashed_verified",
            "target_path": str(target_file),
            "sha256": readback_sha,
            "bytes_written": len(payload),
            "cleaned_files": cleaned_files,
            "message": "固件已写入仪表盘并完成 fsync 刷盘与 SHA-256 读回 100% 核验。",
        }


def make_handler(ctx: FlasherAppContext):
    class FlasherHandler(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

        def log_message(self, fmt: str, *args: Any) -> None:
            # Keep stdout/stderr clean during normal use and tests
            if os.environ.get("ZOYI_DEBUG_HTTP") == "1":
                super().log_message(fmt, *args)

        def send_json(self, code: int, data: Dict[str, Any]) -> None:
            raw = json.dumps(data, ensure_ascii=False).encode("utf-8")
            self.send_response(code)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(raw)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(raw)

        def do_GET(self) -> None:
            parsed = urllib.parse.urlsplit(self.path)
            path = parsed.path
            qs = urllib.parse.parse_qs(parsed.query)

            if path == "/api/health":
                self.send_json(200, {
                    "ok": True,
                    "engine": "zoyi-local-flasher",
                    "version": SERVER_VERSION,
                    "mode": "mock" if ctx.mock_drive is not None else "live",
                    "platform": platform.system(),
                })
                return

            if path == "/api/drives":
                model_id = (qs.get("model") or [""])[0]
                drives = ctx.list_drives(model_id)
                self.send_json(200, {"ok": True, "drives": drives})
                return

            # Serve static frontend files
            rel = "index.html" if path in ("", "/") else path.lstrip("/")
            if has_path_traversal(rel):
                self.send_json(403, {"ok": False, "error": "Forbidden"})
                return

            target = (ctx.static_dir / rel).resolve()
            if not str(target).startswith(str(ctx.static_dir.resolve())):
                self.send_json(403, {"ok": False, "error": "Forbidden"})
                return
            if not target.exists() and rel == "catalog.json":
                target = ROOT_DIR / "catalog.json"

            if not target.exists() or not target.is_file():
                self.send_json(404, {"ok": False, "error": "Not found"})
                return

            mime, _ = mimetypes.guess_type(str(target))
            if target.suffix == ".js":
                mime = "application/javascript"
            elif target.suffix == ".css":
                mime = "text/css"
            elif target.suffix == ".json":
                mime = "application/json"
            elif target.suffix == ".html":
                mime = "text/html"
            raw = target.read_bytes()
            self.send_response(HTTPStatus.OK)
            self.send_header("Content-Type", f"{mime or 'application/octet-stream'}; charset=utf-8")
            self.send_header("Content-Length", str(len(raw)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(raw)

        def do_POST(self) -> None:
            parsed = urllib.parse.urlsplit(self.path)
            if parsed.path != "/api/flash":
                self.send_json(404, {"ok": False, "error": "Unknown API endpoint"})
                return

            try:
                content_length = int(self.headers.get("Content-Length", "0"))
            except ValueError:
                self.send_json(400, {"ok": False, "error": "Invalid Content-Length"})
                return

            # Hard server memory guard (32 MiB ceiling before per-model limit)
            if content_length > 32 * 1024 * 1024:
                self.send_json(413, {"ok": False, "error": "请求体积超过 32 MiB 硬上限"})
                return

            body = self.rfile.read(content_length) if content_length > 0 else b""
            model_id = self.headers.get("X-Model-Id", "").strip()
            drive_path = urllib.parse.unquote(self.headers.get("X-Drive-Path", "")).strip()
            subdir = urllib.parse.unquote(self.headers.get("X-Target-Subdir", "")).strip()
            filename = urllib.parse.unquote(self.headers.get("X-Target-Filename", "")).strip()
            expected_sha = self.headers.get("X-Expected-Sha256", "").strip()
            clean_old = self.headers.get("X-Clean-Old", "1") != "0"
            clean_mac_dot = self.headers.get("X-Clean-Mac-Dot", "1") != "0"

            code, result = ctx.flash_firmware(
                model_id=model_id,
                raw_drive_path=drive_path,
                target_subdir=subdir,
                target_filename=filename,
                payload=body,
                expected_sha256=expected_sha,
                clean_old=clean_old,
                clean_mac_dot=clean_mac_dot,
            )
            self.send_json(code, result)

    return FlasherHandler


def find_free_port(preferred: int) -> int:
    if preferred > 0:
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            try:
                s.bind(("127.0.0.1", preferred))
                return preferred
            except OSError:
                pass
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


def pick_static_dir() -> Path:
    dist_site = ROOT_DIR / "dist" / "site"
    if (dist_site / "index.html").exists():
        return dist_site
    return ROOT_DIR / "src"


def main(argv: Optional[List[str]] = None) -> int:
    parser = argparse.ArgumentParser(description="ZOYI-OneClick-Flasher Local Engine")
    parser.add_argument("--port", type=int, default=18706, help="Preferred loopback port (0 for random free port)")
    parser.add_argument("--mock-drive", type=str, default=None, help="Temporary directory acting as safe virtual drive for offline testing")
    parser.add_argument("--no-browser", action="store_true", help="Do not auto-open browser")
    args = parser.parse_args(argv)

    mock_path = Path(args.mock_drive) if args.mock_drive else None
    static_dir = pick_static_dir()
    ctx = FlasherAppContext(mock_drive=mock_path, static_dir=static_dir)

    port = find_free_port(args.port)
    httpd = ThreadingHTTPServer(("127.0.0.1", port), make_handler(ctx))
    url = f"http://127.0.0.1:{port}/"
    print(f"READY {url}", flush=True)
    if mock_path:
        print(f"MOCK_DRIVE {mock_path.resolve()}", flush=True)

    if not args.no_browser:
        threading.Timer(0.6, lambda: webbrowser.open(url)).start()

    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        httpd.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
