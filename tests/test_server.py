#!/usr/bin/env python3
"""
Automated backend test suite for ZOYI-OneClick-Flasher server.py.
Strictly operates ONLY on an isolated temporary --mock-drive directory.
"""

from __future__ import annotations

import hashlib
import json
import os
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SERVER_PY = ROOT / "server.py"

passed = 0


def check(cond: bool, msg: str) -> None:
    global passed
    if not cond:
        raise AssertionError(f"FAIL: {msg}")
    passed += 1
    print(f"  [PASS] {msg}")


def http_json(url: str, method: str = "GET", data: bytes | None = None, headers: dict[str, str] | None = None):
    req = urllib.request.Request(url, data=data, method=method, headers=headers or {})
    try:
        with urllib.request.urlopen(req, timeout=8) as resp:
            return resp.status, json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as err:
        raw = err.read().decode("utf-8", errors="replace")
        try:
            body = json.loads(raw)
        except json.JSONDecodeError:
            body = {"raw": raw}
        return err.code, body


def wait_server_ready(proc: subprocess.Popen[str]) -> str:
    deadline = time.time() + 10.0
    assert proc.stdout is not None
    while time.time() < deadline:
        line = proc.stdout.readline()
        if not line:
            if proc.poll() is not None:
                raise RuntimeError(f"server.py exited prematurely with code {proc.returncode}")
            time.sleep(0.05)
            continue
        line = line.strip()
        if line.startswith("READY "):
            return line.split(" ", 1)[1].rstrip("/")
    raise TimeoutError("Timed out waiting for server.py READY signal")


def run_tests() -> None:
    with tempfile.TemporaryDirectory(prefix="zoyi_mock_drives_") as tmp:
        tmp_root = Path(tmp)
        xt1_drive = tmp_root / "drive_xt1"
        disk_drive = tmp_root / "drive_disk"
        reboot_drive = tmp_root / "drive_reboot"
        for d, label in [
            (xt1_drive, "TesterMeter"),
            (disk_drive, "DISK"),
            (reboot_drive, "LCR"),
        ]:
            d.mkdir(parents=True, exist_ok=True)
            (d / ".zoyi-volume-label").write_text(label, encoding="utf-8")

        (reboot_drive / ".simulate_reboot_after_write").write_text("1", encoding="utf-8")

        proc = subprocess.Popen(
            [
                sys.executable,
                str(SERVER_PY),
                "--port",
                "0",
                "--no-browser",
                "--mock-drive",
                str(tmp_root),
            ],
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
        )

        try:
            base = wait_server_ready(proc)
            print(f"Server ready at {base}")

            # 1. /api/health
            code, health = http_json(f"{base}/api/health")
            check(code == 200 and health.get("ok") is True, "/api/health returns 200 ok")
            check(health.get("engine") == "zoyi-local-flasher", "/api/health identifies engine")
            check(health.get("mode") == "mock", "/api/health reports mock mode")

            # 2. /api/drives auto detection & model recommendation
            code, drv_xt1 = http_json(f"{base}/api/drives?model=XT1")
            check(code == 200 and len(drv_xt1.get("drives", [])) == 3, "/api/drives lists all 3 mock drives")
            check(drv_xt1["drives"][0]["label"] == "TesterMeter" and drv_xt1["drives"][0]["recommended"] is True,
                  "/api/drives recommends TesterMeter for XT1")

            code, drv_701 = http_json(f"{base}/api/drives?model=701")
            check(code == 200 and drv_701["drives"][0]["label"] == "DISK" and drv_701["drives"][0]["recommended"] is True,
                  "/api/drives recommends DISK for 701")

            # 3. /api/flash root directory (XT1) + SHA-256 readback match
            xt1_payload = b"ZOYI-XT1-TEST-FIRMWARE-PAYLOAD-" + bytes(range(256)) * 64
            xt1_sha = hashlib.sha256(xt1_payload).hexdigest()
            code, res = http_json(
                f"{base}/api/flash",
                method="POST",
                data=xt1_payload,
                headers={
                    "X-Model-Id": "XT1",
                    "X-Drive-Path": urllib.parse.quote(str(xt1_drive)),
                    "X-Target-Subdir": "",
                    "X-Target-Filename": "ZT-XT1-Meme-V1.2.bin",
                    "X-Expected-Sha256": xt1_sha,
                },
            )
            check(code == 200 and res.get("ok") is True and res.get("status") == "flashed_verified",
                  "XT1 root directory flash succeeds with flashed_verified")
            written_xt1 = xt1_drive / "ZT-XT1-Meme-V1.2.bin"
            check(written_xt1.exists(), "XT1 target file created on mock drive root")
            check(hashlib.sha256(written_xt1.read_bytes()).hexdigest() == xt1_sha,
                  "XT1 disk readback SHA-256 matches 100%")

            # 4. /api/flash firmware/ subdirectory (701 & R02) + cleanup old & ._* files
            fw_dir = disk_drive / "firmware"
            fw_dir.mkdir(parents=True, exist_ok=True)
            (fw_dir / "OLD-701.ZTK").write_bytes(b"old-fw")
            (fw_dir / "._OLD-701.ZTK").write_bytes(b"apple-double")
            (fw_dir / ".DS_Store").write_bytes(b"ds-store")

            p701 = b"ZOYI-701-V1025-STOCK-TEST-" + b"\xaa\x55" * 1024
            sha701 = hashlib.sha256(p701).hexdigest()
            code, res = http_json(
                f"{base}/api/flash",
                method="POST",
                data=p701,
                headers={
                    "X-Model-Id": "701",
                    "X-Drive-Path": urllib.parse.quote(str(disk_drive)),
                    "X-Target-Subdir": "firmware",
                    "X-Target-Filename": "ZOYI-701S-FW-V1025.ZTK",
                    "X-Expected-Sha256": sha701,
                    "X-Clean-Old": "1",
                    "X-Clean-Mac-Dot": "1",
                },
            )
            check(code == 200 and res.get("ok") is True, "701 firmware/ subdir flash succeeds")
            written_701 = fw_dir / "ZOYI-701S-FW-V1025.ZTK"
            check(written_701.exists() and hashlib.sha256(written_701.read_bytes()).hexdigest() == sha701,
                  "701 firmware/ disk SHA-256 matches 100%")
            cleaned = set(res.get("cleaned_files", []))
            check("OLD-701.ZTK" in cleaned and "._OLD-701.ZTK" in cleaned and ".DS_Store" in cleaned,
                  "Old same-ext firmware and macOS ._* / .DS_Store files cleaned")
            check(not (fw_dir / "._OLD-701.ZTK").exists() and not (fw_dir / "OLD-701.ZTK").exists(),
                  "Cleaned files physically removed from disk")

            # Also verify R02 subdir write
            pr02 = b"ZOYI-R02-OPENR-TEST-" + b"\x12\x34" * 512
            shar02 = hashlib.sha256(pr02).hexdigest()
            code, res = http_json(
                f"{base}/api/flash",
                method="POST",
                data=pr02,
                headers={
                    "X-Model-Id": "R02",
                    "X-Drive-Path": urllib.parse.quote(str(disk_drive)),
                    "X-Target-Subdir": "firmware",
                    "X-Target-Filename": "R02_OpenR.ZTK",
                    "X-Expected-Sha256": shar02,
                },
            )
            check(code == 200 and (fw_dir / "R02_OpenR.ZTK").exists()
                  and hashlib.sha256((fw_dir / "R02_OpenR.ZTK").read_bytes()).hexdigest() == shar02,
                  "R02 firmware/ subdir flash succeeds and matches SHA-256")

            # 5. Intercept unexpected extension
            code, res = http_json(
                f"{base}/api/flash",
                method="POST",
                data=b"hello",
                headers={
                    "X-Model-Id": "XT1",
                    "X-Drive-Path": urllib.parse.quote(str(xt1_drive)),
                    "X-Target-Subdir": "",
                    "X-Target-Filename": "malicious.exe",
                },
            )
            check(code == 400 and res.get("ok") is False, "Rejects unexpected .exe extension on XT1")

            code, res = http_json(
                f"{base}/api/flash",
                method="POST",
                data=b"hello",
                headers={
                    "X-Model-Id": "XT1",
                    "X-Drive-Path": urllib.parse.quote(str(xt1_drive)),
                    "X-Target-Subdir": "",
                    "X-Target-Filename": "wrong.ZTK",
                },
            )
            check(code == 400 and res.get("ok") is False, "Rejects .ZTK extension on .bin-only XT1")

            # 6. Intercept oversized payload (XT1 limit is 900 KiB = 921600 B)
            oversized = b"\xff" * 921601
            code, res = http_json(
                f"{base}/api/flash",
                method="POST",
                data=oversized,
                headers={
                    "X-Model-Id": "XT1",
                    "X-Drive-Path": urllib.parse.quote(str(xt1_drive)),
                    "X-Target-Subdir": "",
                    "X-Target-Filename": "too-big.bin",
                },
            )
            check(code == 400 and res.get("ok") is False and "上限" in res.get("error", ""),
                  "Rejects oversized >900 KiB payload on XT1")

            # 7. Intercept Board ID cross-model mismatch (703S payload on 706S target)
            wrong_board = b"HEADER" + bytes.fromhex("37303353") + b"PAYLOAD"
            code, res = http_json(
                f"{base}/api/flash",
                method="POST",
                data=wrong_board,
                headers={
                    "X-Model-Id": "706S",
                    "X-Drive-Path": urllib.parse.quote(str(disk_drive)),
                    "X-Target-Subdir": "",
                    "X-Target-Filename": "ZT-706S-F1.OSC",
                },
            )
            check(code == 400 and res.get("ok") is False and "0x37303353" in res.get("error", ""),
                  "Rejects 703S Board ID (0x37303353) flashed to 706S target")

            # 8. Intercept system drives, illegal paths, and path traversal
            bad_targets = [
                ("C:\\", "", "ok.bin", "Windows C:\\ drive"),
                ("/", "", "ok.bin", "POSIX root /"),
                ("/System", "", "ok.bin", "macOS /System"),
                ("/Users", "", "ok.bin", "macOS /Users"),
                (str(ROOT), "", "ok.bin", "Path outside mock-drive"),
                (str(xt1_drive) + "/../escape", "", "ok.bin", "Drive path traversal .."),
                (str(xt1_drive), "../escape", "ok.bin", "Subdir traversal .."),
                (str(xt1_drive), "", "../escape.bin", "Filename traversal .."),
                (str(xt1_drive), "", "._hidden.bin", "macOS AppleDouble filename"),
            ]
            for d_path, s_dir, f_name, desc in bad_targets:
                code, res = http_json(
                    f"{base}/api/flash",
                    method="POST",
                    data=b"TESTDATA",
                    headers={
                        "X-Model-Id": "XT1",
                        "X-Drive-Path": urllib.parse.quote(d_path),
                        "X-Target-Subdir": urllib.parse.quote(s_dir),
                        "X-Target-Filename": urllib.parse.quote(f_name),
                    },
                )
                check(code in (400, 403) and res.get("ok") is False, f"Security whitelist blocks {desc}")

            # 9. Post-write device reboot/disconnect handling
            reboot_payload = b"DQ01-AT32-REBOOT-TEST-" + b"\x55" * 256
            reboot_sha = hashlib.sha256(reboot_payload).hexdigest()
            code, res = http_json(
                f"{base}/api/flash",
                method="POST",
                data=reboot_payload,
                headers={
                    "X-Model-Id": "DQ01",
                    "X-Drive-Path": urllib.parse.quote(str(reboot_drive)),
                    "X-Target-Subdir": "",
                    "X-Target-Filename": "ZT-DQ01_v112.bin",
                    "X-Expected-Sha256": reboot_sha,
                },
            )
            check(code == 200 and res.get("ok") is True and res.get("status") == "flashed_device_rebooted",
                  "Gracefully returns flashed_device_rebooted when drive vanishes right after write")

            print(f"\nALL SERVER TESTS PASSED: {passed} assertions.")
        finally:
            proc.terminate()
            try:
                proc.wait(timeout=5)
            except subprocess.TimeoutExpired:
                proc.kill()


if __name__ == "__main__":
    run_tests()
