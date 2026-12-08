#!/usr/bin/env python3
"""
test_git_hygiene_check.py — Unittest suite for guards/git-hygiene-check.py
Uses Python 3 standard library only (zero third-party dependencies).

Run: python guards/test_git_hygiene_check.py
"""

from __future__ import annotations

import importlib.util
import json
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

sys.dont_write_bytecode = True

GUARDS_DIR = Path(__file__).resolve().parent
SCRIPT_PATH = GUARDS_DIR / "git-hygiene-check.py"


def _load_guard_module():
    spec = importlib.util.spec_from_file_location("git_hygiene_check", SCRIPT_PATH)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = module
    spec.loader.exec_module(module)
    return module


guard = _load_guard_module()


class TestGitHygieneCheck(unittest.TestCase):
    def setUp(self) -> None:
        self._tmp = tempfile.TemporaryDirectory(prefix="git-hygiene-test-")
        self.root = Path(self._tmp.name)

    def tearDown(self) -> None:
        self._tmp.cleanup()

    def _write(self, rel: str, content: str = "clean content\n") -> Path:
        p = self.root / rel
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(content, encoding="utf-8")
        return p

    def test_clean_repository_passes(self) -> None:
        self._write("src/app.py", 'TITLE = "FlowDesk Workbench"\n')
        self._write(".env.example", "API_KEY=your_api_key_placeholder\n")
        self._write(
            "README.md",
            "Do not commit local paths such as C:\\Users\\<user>\\project or /Users/example/repo.\n",
        )
        scanned, violations = guard.scan_directory(
            self.root, max_size_bytes=5 * 1024 * 1024
        )
        self.assertEqual(scanned, 3)
        self.assertEqual(violations, [])

    def test_blocks_backup_and_versioned_folders_and_junk_files(self) -> None:
        self._write("backend_old/main.py")
        self._write("service_bak/app.py")
        self._write("frontend_v2/index.ts")
        self._write("Windows-20261208/out.txt")
        self._write("src/TicketService_bak.java")
        self._write("src/order_v2_final.py")
        self._write("src/notes.tmp")

        _, violations = guard.scan_directory(self.root, max_size_bytes=5 * 1024 * 1024)
        hyg001 = [v for v in violations if v.rule == "HYG-001"]
        flagged_paths = {v.path for v in hyg001}
        self.assertIn("backend_old", flagged_paths)
        self.assertIn("service_bak", flagged_paths)
        self.assertIn("frontend_v2", flagged_paths)
        self.assertIn("Windows-20261208", flagged_paths)
        self.assertIn("src/TicketService_bak.java", flagged_paths)
        self.assertIn("src/order_v2_final.py", flagged_paths)
        self.assertIn("src/notes.tmp", flagged_paths)

    def test_allows_legitimate_business_filenames(self) -> None:
        legit_files = [
            "tests/test_new_order.py",
            "scripts/db_backup.py",
            "src/utils/deep_copy.ts",
            "migrations/002_schema_v2.sql",
            "src/api/orders_v2_handler.py",
            "src/reports/export_final_pdf.py",
        ]
        for rel in legit_files:
            self._write(rel, "# clean production code\n")

        scanned, violations = guard.scan_directory(
            self.root, max_size_bytes=5 * 1024 * 1024
        )
        self.assertEqual(scanned, len(legit_files))
        self.assertEqual(violations, [])

    def test_blocks_oversized_files_with_default_and_custom_limit(self) -> None:
        big_file = self.root / "assets" / "model.bin"
        big_file.parent.mkdir(parents=True, exist_ok=True)
        # Create a 6 MB file (exceeds default 5 MB threshold)
        big_file.write_bytes(b"\x00" * (6 * 1024 * 1024))

        _, violations_default = guard.scan_directory(
            self.root, max_size_bytes=int(guard.DEFAULT_MAX_SIZE_MB * 1024 * 1024)
        )
        self.assertEqual(len(violations_default), 1)
        self.assertEqual(violations_default[0].rule, "HYG-002")
        self.assertEqual(violations_default[0].path, "assets/model.bin")

        # Raising threshold to 10 MB allows it
        _, violations_raised = guard.scan_directory(
            self.root, max_size_bytes=10 * 1024 * 1024
        )
        self.assertEqual(violations_raised, [])

    def test_blocks_build_and_cache_directories(self) -> None:
        self._write("node_modules/pkg/index.js")
        self._write("backend/target/app.jar")
        self._write("dotnet/bin/Debug/app.dll")
        self._write("dotnet/obj/project.assets.json")
        self._write("pyapp/__pycache__/main.cpython-314.pyc")

        _, violations = guard.scan_directory(self.root, max_size_bytes=5 * 1024 * 1024)
        hyg003 = {v.path for v in violations if v.rule == "HYG-003"}
        self.assertEqual(
            hyg003,
            {
                "node_modules",
                "backend/target",
                "dotnet/bin",
                "dotnet/obj",
                "pyapp/__pycache__",
            },
        )

    def test_blocks_env_files_and_secret_patterns(self) -> None:
        self._write(".env", "DB_URL=postgres://localhost/fd\n")
        self._write(".env.local", "DEBUG=1\n")
        self._write("certs/prod.pem", "not-real-cert\n")

        # Construct synthetic test tokens via concatenation so this test file stays clean
        fake_openai = "sk-" + "AbCdEfGhIjKlMnOpQrStUvWxYz1234"
        fake_google = "AIza" + "SyA1B2C3D4E5F6G7H8I9J0K1L2M3N4O5P6Q"
        fake_aws = "AKIA" + "1234567890ABCDEF"
        fake_pem_header = "-----BEGIN " + "RSA PRIVATE KEY-----"
        fake_generic = "api_" + 'key = "real_prod_secret_9876543210abcdef"'
        self._write(
            "src/config.py",
            "\n".join(
                [
                    f'OPENAI_KEY = "{fake_openai}"',
                    f'GOOGLE_KEY = "{fake_google}"',
                    f'AWS_KEY = "{fake_aws}"',
                    f'PEM = "{fake_pem_header}"',
                    fake_generic,
                ]
            )
            + "\n",
        )

        _, violations = guard.scan_directory(self.root, max_size_bytes=5 * 1024 * 1024)
        hyg004 = [v for v in violations if v.rule == "HYG-004"]
        paths_and_lines = {(v.path, v.line) for v in hyg004}
        self.assertIn((".env", None), paths_and_lines)
        self.assertIn((".env.local", None), paths_and_lines)
        self.assertIn(("certs/prod.pem", None), paths_and_lines)
        self.assertIn(("src/config.py", 1), paths_and_lines)
        self.assertIn(("src/config.py", 2), paths_and_lines)
        self.assertIn(("src/config.py", 3), paths_and_lines)
        self.assertIn(("src/config.py", 4), paths_and_lines)
        self.assertIn(("src/config.py", 5), paths_and_lines)

    def test_blocks_leaked_absolute_user_paths(self) -> None:
        win_path = "C:\\Us" + "ers\\alice\\workspace\\secret.py"
        win_slash = "C:/Us" + "ers/bob/Desktop/notes.md"
        mac_path = "/Us" + "ers/charlie/projects/flowdesk"
        linux_path = "/ho" + "me/dev01/repos/app"
        cjk_adjacent = "本地日志路径：C:\\Us" + "ers\\zhangsan\\project\\app.log"
        mixed_line = "把 /Us" + "ers/user/demo 改成 /Us" + "ers/zhangsan/real-app"

        self._write(
            "docs/debug.txt",
            "\n".join(
                [
                    f"path1 = '{win_path}'",
                    f"path2 = '{win_slash}'",
                    f"path3 = '{mac_path}'",
                    f"path4 = '{linux_path}'",
                    cjk_adjacent,
                    mixed_line,
                ]
            )
            + "\n",
        )

        _, violations = guard.scan_directory(self.root, max_size_bytes=5 * 1024 * 1024)
        hyg005 = [v for v in violations if v.rule == "HYG-005"]
        self.assertEqual([v.line for v in hyg005], [1, 2, 3, 4, 5, 6])

    def test_cli_exit_codes_and_json_output(self) -> None:
        self._write("src/ok.py", "print('hello')\n")
        clean_proc = subprocess.run(
            [sys.executable, str(SCRIPT_PATH), str(self.root)],
            capture_output=True,
            text=True,
            check=False,
        )
        self.assertEqual(clean_proc.returncode, 0, clean_proc.stderr)
        self.assertIn("PASS", clean_proc.stdout)

        # Introduce violation and verify exit code 1 + valid JSON output
        self._write("legacy_old/a.txt", "stale\n")
        fail_proc = subprocess.run(
            [sys.executable, str(SCRIPT_PATH), str(self.root), "--format", "json"],
            capture_output=True,
            text=True,
            check=False,
        )
        self.assertEqual(fail_proc.returncode, 1)
        data = json.loads(fail_proc.stdout)
        self.assertEqual(data["violationCount"], 1)
        self.assertEqual(data["violations"][0]["rule"], "HYG-001")

    def test_staged_mode_in_git_repo(self) -> None:
        if shutil.which("git") is None:
            self.skipTest("git is not installed on host")

        subprocess.run(["git", "init"], cwd=str(self.root), capture_output=True, check=True)
        self._write("src/clean.py", "x = 1\n")
        subprocess.run(["git", "add", "src/clean.py"], cwd=str(self.root), check=True)

        ok_proc = subprocess.run(
            [sys.executable, str(SCRIPT_PATH), "--staged", str(self.root)],
            capture_output=True,
            text=True,
            check=False,
        )
        self.assertEqual(ok_proc.returncode, 0, ok_proc.stderr)

        # Stage a forbidden target/ artifact and verify --staged blocks it
        self._write("target/build.log", "compiled\n")
        subprocess.run(["git", "add", "-f", "target/build.log"], cwd=str(self.root), check=True)

        blocked_proc = subprocess.run(
            [sys.executable, str(SCRIPT_PATH), "--staged", str(self.root), "--format", "json"],
            capture_output=True,
            text=True,
            check=False,
        )
        self.assertEqual(blocked_proc.returncode, 1)
        data = json.loads(blocked_proc.stdout)
        rules = {v["rule"] for v in data["violations"]}
        self.assertIn("HYG-003", rules)

    def test_staged_mode_from_subdirectory(self) -> None:
        if shutil.which("git") is None:
            self.skipTest("git is not installed on host")

        subprocess.run(["git", "init"], cwd=str(self.root), capture_output=True, check=True)
        fake_key = "sk-" + "SubdirLeakKey1234567890abcdef"
        self._write("backend/config.py", f'KEY = "{fake_key}"\n')
        self._write("frontend/app.ts", "export const ok = 1;\n")
        subprocess.run(
            ["git", "add", "backend/config.py", "frontend/app.ts"],
            cwd=str(self.root),
            check=True,
        )

        # Invoke --staged from inside backend/ subdirectory with "."
        sub_proc = subprocess.run(
            [sys.executable, str(SCRIPT_PATH), "--staged", ".", "--format", "json"],
            cwd=str(self.root / "backend"),
            capture_output=True,
            text=True,
            check=False,
        )
        self.assertEqual(sub_proc.returncode, 1)
        data = json.loads(sub_proc.stdout)
        self.assertEqual(data["filesScanned"], 1)
        self.assertEqual(data["violations"][0]["rule"], "HYG-004")
        self.assertEqual(data["violations"][0]["path"], "backend/config.py")

        # Invoke --staged from inside clean frontend/ subdirectory -> 1 scanned, 0 violations
        clean_sub_proc = subprocess.run(
            [sys.executable, str(SCRIPT_PATH), "--staged", ".", "--format", "json"],
            cwd=str(self.root / "frontend"),
            capture_output=True,
            text=True,
            check=False,
        )
        self.assertEqual(clean_sub_proc.returncode, 0, clean_sub_proc.stderr)
        clean_data = json.loads(clean_sub_proc.stdout)
        self.assertEqual(clean_data["filesScanned"], 1)
        self.assertEqual(clean_data["violationCount"], 0)


if __name__ == "__main__":
    unittest.main(verbosity=2)
