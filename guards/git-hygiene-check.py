#!/usr/bin/env python3
"""
git-hygiene-check.py — Zero-dependency Python 3 Git & Repository Hygiene Guard.

Blocks five high-frequency AI-era repository pollution & secret leakage hazards:
  HYG-001  Backup / ad-hoc versioned folders & junk files (*_old, *_bak, *_v2, Windows-*, *.tmp)
  HYG-002  Oversized files (>5 MB default, configurable via --max-size-mb)
  HYG-003  Build / cache / dependency directories (node_modules, target, bin, obj, __pycache__, ...)
  HYG-004  Secret / API key patterns & committed .env / private key files
  HYG-005  Leaked absolute local user paths (Windows C:\\Users\\..., macOS /Users/..., Linux /home/...)

Usage:
  python guards/git-hygiene-check.py [paths...] [--max-size-mb 5] [--staged] [--format text|json]

Brand: 老安的架构笔记 (MazingAn/ai-guardrail-lite) | License: MIT
"""

from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Iterable, List, Optional, Sequence, Tuple

DEFAULT_MAX_SIZE_MB = 5.0

# Build / cache / dependency directories that must never live in Git or clutter clean repos
FORBIDDEN_BUILD_DIRS = frozenset(
    {
        "node_modules",
        "target",
        "bin",
        "obj",
        "__pycache__",
        ".pytest_cache",
        ".mypy_cache",
        ".ruff_cache",
        ".gradle",
        "dist",
        "build",
        ".next",
        ".nuxt",
        ".venv",
        "venv",
        "Saved",
        "Intermediate",
        "DerivedDataCache",
    }
)

# Backup / versioned folder patterns (HYG-001, directories only)
BACKUP_DIR_PATTERNS: Tuple[re.Pattern[str], ...] = (
    re.compile(
        r"(?i)^.+_(?:old|bak|backup|copy|tmp|temp|final)(?:_(?:old|bak|backup|copy|tmp|temp|final|v\d+))*$"
    ),
    re.compile(r"(?i)^.+_v\d+(?:_(?:old|bak|backup|copy|tmp|temp|final))*$"),
    re.compile(r"(?i)^(?:windows|macos|linux|backup)-.+$"),
)

# High-confidence ad-hoc backup filename stem patterns (HYG-001, files only).
# Deliberately excludes legitimate source names such as test_new_order.py,
# db_backup.py, deep_copy.ts, 002_schema_v2.sql, orders_v2_handler.py, export_final_pdf.py.
BACKUP_FILE_STEM_PATTERNS: Tuple[re.Pattern[str], ...] = (
    re.compile(r"(?i)^.+_(?:old|bak|tmp|temp)$"),
    re.compile(r"(?i)^.+_v\d+_(?:old|bak|backup|copy|final)$"),
    re.compile(r"(?i)^.+_(?:old|bak|backup|copy|final)_v\d+$"),
    re.compile(r"(?i)^(?:windows|macos|linux|backup)-.+$"),
)

JUNK_FILE_EXTENSIONS = frozenset(
    {".bak", ".orig", ".tmp", ".temp", ".swp", ".swo", ".dump", ".hprof"}
)

# Allowed safe template .env filenames
ALLOWED_ENV_FILES = frozenset(
    {".env.example", ".env.sample", ".env.template", ".env.dist"}
)

FORBIDDEN_KEY_FILENAMES = frozenset({"id_rsa", "id_ed25519", "id_dsa", "id_ecdsa"})
FORBIDDEN_KEY_EXTENSIONS = frozenset(
    {".pem", ".key", ".p12", ".pfx", ".jks", ".keystore"}
)

# Secret / API key content patterns (HYG-004)
SECRET_PATTERNS: Tuple[Tuple[str, re.Pattern[str]], ...] = (
    ("OpenAI/Anthropic-style sk- key", re.compile(r"\bsk-(?:proj-|ant-)?[A-Za-z0-9_-]{20,}\b")),
    ("Google API key", re.compile(r"\bAIza[0-9A-Za-z_-]{35,}\b")),
    ("AWS Access Key ID", re.compile(r"\bAKIA[0-9A-Z]{16}\b")),
    ("Cloud SecretId (AKID)", re.compile(r"\bAKID[A-Za-z0-9]{20,}\b")),
    (
        "GitHub Personal Access Token",
        re.compile(r"\b(?:ghp_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{20,})\b"),
    ),
    (
        "Private Key PEM header",
        re.compile(r"-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP )?PRIVATE KEY-----"),
    ),
)

GENERIC_SECRET_ASSIGN_RE = re.compile(
    r"""(?i)\b(?:api[_-]?key|secret[_-]?key|access[_-]?secret|client[_-]?secret|private[_-]?key|db[_-]?password)\b\s*[:=]\s*["']([^"'\s]{16,})["']"""
)

PLACEHOLDER_TOKENS = (
    "example",
    "placeholder",
    "your_",
    "your-",
    "change_me",
    "changeme",
    "replace_",
    "dummy",
    "xxxx",
    "test_only",
    "${",
    "{{",
    "<",
    ">",
)

# Leaked absolute local user path patterns (HYG-005)
USER_PATH_PATTERNS: Tuple[Tuple[str, re.Pattern[str]], ...] = (
    (
        "Windows user directory path",
        re.compile(r"(?i)(?<![A-Za-z0-9_/\\])([A-Z]:[\\/]+Users[\\/]+([A-Za-z0-9._-]+))"),
    ),
    (
        "macOS user directory path",
        re.compile(r"(?<![A-Za-z0-9_/\\])(/Users/([A-Za-z0-9._-]+))"),
    ),
    (
        "Linux home directory path",
        re.compile(r"(?<![A-Za-z0-9_/\\])(/home/([A-Za-z0-9._-]+))"),
    ),
)

PLACEHOLDER_USERNAMES = frozenset(
    {"user", "username", "yourname", "your-name", "example", "demo", "xxx"}
)

ALLOW_LINE_MARKER = "hygiene-allow"


@dataclass(frozen=True)
class Violation:
    rule: str
    path: str
    line: Optional[int]
    message: str


def _to_posix_rel(target: Path, base_dir: Path) -> str:
    try:
        rel = target.resolve().relative_to(base_dir.resolve())
        return rel.as_posix()
    except ValueError:
        return target.as_posix()


def _is_backup_name(name: str, is_dir: bool) -> bool:
    if is_dir:
        return any(pat.match(name) for pat in BACKUP_DIR_PATTERNS)

    suffix = Path(name).suffix.lower()
    if suffix in JUNK_FILE_EXTENSIONS:
        return True
    stem = Path(name).stem
    return any(pat.match(stem) for pat in BACKUP_FILE_STEM_PATTERNS)


def _is_forbidden_secret_file(name: str) -> Optional[str]:
    lower = name.lower()
    if (lower == ".env" or lower.startswith(".env.")) and lower not in ALLOWED_ENV_FILES:
        return f"Forbidden environment file '{name}' (use .env.example for templates)"
    if lower in FORBIDDEN_KEY_FILENAMES:
        return f"Forbidden private key file '{name}'"
    suffix = Path(name).suffix.lower()
    if suffix in FORBIDDEN_KEY_EXTENSIONS:
        return f"Forbidden key/certificate file '{name}'"
    return None


def _is_placeholder_value(val: str) -> bool:
    low = val.lower()
    if any(tok in low for tok in PLACEHOLDER_TOKENS):
        return True
    if len(set(low)) <= 2:
        return True
    return False


def _is_binary_bytes(sample: bytes) -> bool:
    return b"\x00" in sample


def scan_file_content(file_path: Path, rel_path: str) -> List[Violation]:
    violations: List[Violation] = []
    try:
        with file_path.open("rb") as fh:
            head = fh.read(8192)
            if _is_binary_bytes(head):
                return violations
            rest = fh.read()
        raw_bytes = head + rest
    except OSError:
        return violations

    text = raw_bytes.decode("utf-8", errors="ignore")
    for line_no, line in enumerate(text.splitlines(), start=1):
        if ALLOW_LINE_MARKER in line:
            continue

        # HYG-004: Known secret/key patterns
        secret_hit = False
        for label, pat in SECRET_PATTERNS:
            if pat.search(line):
                violations.append(
                    Violation(
                        rule="HYG-004",
                        path=rel_path,
                        line=line_no,
                        message=f"Potential secret detected ({label})",
                    )
                )
                secret_hit = True
                break

        if not secret_hit:
            m = GENERIC_SECRET_ASSIGN_RE.search(line)
            if m and not _is_placeholder_value(m.group(1)):
                violations.append(
                    Violation(
                        rule="HYG-004",
                        path=rel_path,
                        line=line_no,
                        message="Hardcoded credential/secret assignment detected",
                    )
                )

        # HYG-005: Leaked absolute local user paths (scan all matches per line)
        matched_spans: List[Tuple[int, int]] = []
        for label, pat in USER_PATH_PATTERNS:
            for m in pat.finditer(line):
                span = (m.start(1), m.end(1))
                if any(s <= span[0] and span[1] <= e for s, e in matched_spans):
                    continue
                leaked = m.group(1)
                username = m.group(2).lower()
                if (
                    username not in PLACEHOLDER_USERNAMES
                    and any(ch.isalnum() for ch in username)
                ):
                    matched_spans.append(span)
                    violations.append(
                        Violation(
                            rule="HYG-005",
                            path=rel_path,
                            line=line_no,
                            message=f"Leaked local absolute path ({label}): {leaked}",
                        )
                    )

    return violations


def check_single_file(
    file_path: Path,
    base_dir: Path,
    max_size_bytes: int,
    check_ancestors: bool = False,
) -> List[Violation]:
    violations: List[Violation] = []
    rel_path = _to_posix_rel(file_path, base_dir)

    if check_ancestors:
        rel_parts = Path(rel_path).parts[:-1]
        for idx, part in enumerate(rel_parts):
            dir_rel = "/".join(rel_parts[: idx + 1])
            if part in FORBIDDEN_BUILD_DIRS:
                violations.append(
                    Violation(
                        rule="HYG-003",
                        path=dir_rel,
                        line=None,
                        message=f"Forbidden build/cache directory '{part}' contains staged file '{rel_path}'",
                    )
                )
            elif _is_backup_name(part, is_dir=True):
                violations.append(
                    Violation(
                        rule="HYG-001",
                        path=dir_rel,
                        line=None,
                        message=f"Forbidden backup/versioned directory '{part}' (archive via Git instead)",
                    )
                )

    name = file_path.name
    if _is_backup_name(name, is_dir=False):
        violations.append(
            Violation(
                rule="HYG-001",
                path=rel_path,
                line=None,
                message=f"Forbidden backup/versioned/junk filename '{name}'",
            )
        )

    secret_file_msg = _is_forbidden_secret_file(name)
    if secret_file_msg:
        violations.append(
            Violation(
                rule="HYG-004",
                path=rel_path,
                line=None,
                message=secret_file_msg,
            )
        )

    try:
        size_bytes = file_path.stat().st_size
    except OSError:
        return violations

    if size_bytes > max_size_bytes:
        size_mb = size_bytes / (1024 * 1024)
        limit_mb = max_size_bytes / (1024 * 1024)
        violations.append(
            Violation(
                rule="HYG-002",
                path=rel_path,
                line=None,
                message=(
                    f"Oversized file ({size_mb:.2f} MB / {size_bytes} bytes) "
                    f"exceeds limit ({limit_mb:.2f} MB / {max_size_bytes} bytes)"
                ),
            )
        )
        return violations

    violations.extend(scan_file_content(file_path, rel_path))
    return violations


def scan_directory(
    root: Path,
    max_size_bytes: int,
    base_dir: Optional[Path] = None,
) -> Tuple[int, List[Violation]]:
    """Scan a directory tree (or single file) for all hygiene violations."""
    resolved_root = root.resolve()
    effective_base = (base_dir or resolved_root).resolve()

    if not resolved_root.exists():
        raise FileNotFoundError(f"Target path does not exist: {root}")

    if resolved_root.is_file():
        return 1, check_single_file(resolved_root, effective_base, max_size_bytes)

    violations: List[Violation] = []
    files_scanned = 0

    for current_dir, dirnames, filenames in os.walk(resolved_root):
        dirnames.sort()
        filenames.sort()
        curr_path = Path(current_dir)

        # Always skip .git internals
        if ".git" in dirnames:
            dirnames.remove(".git")

        kept_dirs: List[str] = []
        for dname in dirnames:
            dpath = curr_path / dname
            drel = _to_posix_rel(dpath, effective_base)
            if dname in FORBIDDEN_BUILD_DIRS:
                violations.append(
                    Violation(
                        rule="HYG-003",
                        path=drel,
                        line=None,
                        message=f"Forbidden build/cache directory '{dname}' (add to .gitignore and remove from repo)",
                    )
                )
                continue
            if _is_backup_name(dname, is_dir=True):
                violations.append(
                    Violation(
                        rule="HYG-001",
                        path=drel,
                        line=None,
                        message=f"Forbidden backup/versioned folder '{dname}' (use Git commits/tags instead)",
                    )
                )
                continue
            kept_dirs.append(dname)

        dirnames[:] = kept_dirs

        for fname in filenames:
            fpath = curr_path / fname
            files_scanned += 1
            violations.extend(check_single_file(fpath, effective_base, max_size_bytes))

    return files_scanned, violations


def resolve_git_repo_root(target: Path) -> Path:
    resolved = target.resolve()
    cwd_for_git = resolved.parent if resolved.is_file() else resolved
    if not cwd_for_git.exists():
        raise FileNotFoundError(f"Target path does not exist: {target}")

    proc = subprocess.run(
        ["git", "rev-parse", "--show-toplevel"],
        cwd=str(cwd_for_git),
        capture_output=True,
        check=False,
    )
    if proc.returncode != 0:
        err = proc.stderr.decode("utf-8", errors="replace").strip()
        raise RuntimeError(f"Not inside a Git repository ({target}): {err}")
    return Path(proc.stdout.decode("utf-8", errors="replace").strip()).resolve()


def get_staged_files(target_path: Path) -> Tuple[Path, List[Path]]:
    target_resolved = target_path.resolve()
    repo_root = resolve_git_repo_root(target_resolved)

    proc = subprocess.run(
        ["git", "diff", "--cached", "--name-only", "--diff-filter=ACMR", "-z"],
        cwd=str(repo_root),
        capture_output=True,
        check=False,
    )
    if proc.returncode != 0:
        err = proc.stderr.decode("utf-8", errors="replace").strip()
        raise RuntimeError(f"Failed to query git staged files: {err}")

    raw = proc.stdout.decode("utf-8", errors="replace")
    paths: List[Path] = []
    filter_by_scope = target_resolved != repo_root

    for item in raw.split("\0"):
        if not item:
            continue
        full_path = (repo_root / item).resolve()
        if not full_path.exists():
            continue
        if filter_by_scope and full_path != target_resolved and target_resolved not in full_path.parents:
            continue
        paths.append(full_path)

    return repo_root, paths


def scan_staged(
    target_path: Path,
    max_size_bytes: int,
) -> Tuple[int, List[Violation]]:
    repo_root, staged = get_staged_files(target_path)
    violations: List[Violation] = []
    seen: set[Tuple[str, str, Optional[int], str]] = set()

    for fpath in staged:
        for v in check_single_file(
            fpath, repo_root, max_size_bytes, check_ancestors=True
        ):
            key = (v.rule, v.path, v.line, v.message)
            if key not in seen:
                seen.add(key)
                violations.append(v)

    return len(staged), violations


def build_arg_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="git-hygiene-check.py",
        description="Zero-dependency Git & repository hygiene guard for AI-assisted development.",
    )
    parser.add_argument(
        "paths",
        nargs="*",
        default=["."],
        help="Target files or directories to scan (default: current directory).",
    )
    parser.add_argument(
        "--staged",
        action="store_true",
        help="Scan Git staged files only (ideal for .git/hooks/pre-commit).",
    )
    parser.add_argument(
        "--max-size-mb",
        type=float,
        default=DEFAULT_MAX_SIZE_MB,
        help=f"Maximum allowed file size in MB (default: {DEFAULT_MAX_SIZE_MB}).",
    )
    parser.add_argument(
        "--max-size-bytes",
        type=int,
        default=None,
        help="Exact maximum allowed file size in bytes (overrides --max-size-mb).",
    )
    parser.add_argument(
        "--format",
        choices=("text", "json"),
        default="text",
        help="Output format (default: text).",
    )
    return parser


def main(argv: Optional[Sequence[str]] = None) -> int:
    parser = build_arg_parser()
    args = parser.parse_args(argv)

    max_size_bytes = (
        args.max_size_bytes
        if args.max_size_bytes is not None
        else int(args.max_size_mb * 1024 * 1024)
    )
    if max_size_bytes <= 0:
        print("[git-hygiene-check] Error: max size must be positive.", file=sys.stderr)
        return 2

    total_files = 0
    all_violations: List[Violation] = []

    try:
        if args.staged:
            repo_root = Path(args.paths[0]).resolve()
            total_files, all_violations = scan_staged(repo_root, max_size_bytes)
        else:
            cwd = Path.cwd().resolve()
            for raw_target in args.paths:
                target = Path(raw_target)
                base = target.resolve() if target.is_dir() else cwd
                scanned, found = scan_directory(
                    target, max_size_bytes=max_size_bytes, base_dir=base
                )
                total_files += scanned
                all_violations.extend(found)
    except (FileNotFoundError, RuntimeError) as exc:
        print(f"[git-hygiene-check] Error: {exc}", file=sys.stderr)
        return 2

    if args.format == "json":
        payload = {
            "filesScanned": total_files,
            "violationCount": len(all_violations),
            "violations": [asdict(v) for v in all_violations],
        }
        print(json.dumps(payload, ensure_ascii=False, indent=2))
    elif not all_violations:
        print(
            f"[git-hygiene-check] PASS: scanned {total_files} file(s), 0 hygiene violations found."
        )
    else:
        print(
            f"[git-hygiene-check] FAIL: found {len(all_violations)} violation(s) across {total_files} file(s):\n",
            file=sys.stderr,
        )
        for v in all_violations:
            loc = f"{v.path}:{v.line}" if v.line is not None else v.path
            print(f"  [{v.rule}] {loc} — {v.message}", file=sys.stderr)

    return 0 if not all_violations else 1


if __name__ == "__main__":
    sys.exit(main())
