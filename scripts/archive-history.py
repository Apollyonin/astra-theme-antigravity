#!/usr/bin/env python3
"""AD ASTRA // Release History Archiver

Moves superseded runtime bundles out of the release root and into
``release/archive/`` while keeping the bundle referenced by
``release/ad-astra-manifest.json`` in place.

Safety contract
---------------
* Only regular files matching ``ad-astra-runtime-v<semver>.json.gz`` that sit
  directly in the release root are ever considered. Everything else under
  ``release/`` (manifest, studio tarball, promo assets, subdirectories) is left
  untouched, and nothing is ever deleted.
* The bundle named by the manifest, the manifest itself and the studio tarball
  are protected and never archived.
* Moves are planned, hashed and validated before anything is written; a target
  that already exists is only accepted when its SHA-256 matches the source, so
  an archive can never be overwritten silently.
* Every archived bundle is recorded with its SHA-256 in
  ``release/archive/archive-index.json`` plus a plain ``SHA256SUMS`` file, so
  the history can be verified and restored later.

Usage
-----
    python scripts/archive-history.py --dry-run       # show the plan only (same as no flags)
    python scripts/archive-history.py --apply         # move stale bundles into release/archive/
    python scripts/archive-history.py --verify        # check index vs archived files
    python scripts/archive-history.py --restore NAME --apply
    python scripts/archive-history.py --restore-all --apply

Exit codes: 0 success, 1 verification/apply failure, 2 usage or safety abort.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import shutil
import sys
import time
from pathlib import Path

BUNDLE_RE = re.compile(r"^ad-astra-runtime-v(\d+\.\d+\.\d+(?:\.\d+)?)\.json\.gz$")
MANIFEST_NAME = "ad-astra-manifest.json"
STUDIO_NAME = "ad-astra-studio.tar.gz"
ARCHIVE_DIR_NAME = "archive"
INDEX_NAME = "archive-index.json"
SUMS_NAME = "SHA256SUMS"
INDEX_SCHEMA = 1
BLOCK = 1 << 20


class SafetyAbort(SystemExit):
    def __init__(self, message: str) -> None:
        super().__init__(f"[archive] ABORT: {message}")
        self.code = 2


def default_release_dir() -> Path:
    return Path(__file__).resolve().parent.parent / "release"


def now_iso() -> str:
    return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(BLOCK), b""):
            digest.update(chunk)
    return digest.hexdigest()


def version_key(version: str) -> tuple[int, ...]:
    parts = [int(p) for p in version.split(".")]
    while len(parts) < 4:
        parts.append(0)
    return tuple(parts)


def read_json(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def write_json_atomic(path: Path, payload: dict) -> None:
    tmp = path.with_name(path.name + ".tmp")
    tmp.write_text(json.dumps(payload, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    os.replace(tmp, path)


def load_index(archive_dir: Path) -> dict:
    index_path = archive_dir / INDEX_NAME
    if not index_path.exists():
        return {"schemaVersion": INDEX_SCHEMA, "updatedAt": now_iso(), "entries": []}
    payload = read_json(index_path)
    if not isinstance(payload, dict) or not isinstance(payload.get("entries"), list):
        raise SafetyAbort(f"{index_path} is not a valid archive index")
    payload.setdefault("schemaVersion", INDEX_SCHEMA)
    return payload


def write_sums(archive_dir: Path, entries: list[dict]) -> None:
    lines = [f"{e['sha256']}  {e['name']}\n" for e in sorted(entries, key=lambda e: e["name"])]
    sums_path = archive_dir / SUMS_NAME
    tmp = sums_path.with_name(sums_path.name + ".tmp")
    tmp.write_text("".join(lines), encoding="utf-8", newline="\n")
    os.replace(tmp, sums_path)


def manifest_protected(release_dir: Path) -> tuple[set[str], str | None]:
    """Return protected file names plus the current bundle name from the manifest."""
    manifest_path = release_dir / MANIFEST_NAME
    if not manifest_path.exists():
        raise SafetyAbort(f"{manifest_path} not found; refusing to guess the current bundle")
    try:
        manifest = read_json(manifest_path)
    except (OSError, ValueError) as err:
        raise SafetyAbort(f"cannot read {manifest_path}: {err}") from err

    bundle = str(manifest.get("bundleName") or "").strip()
    version = str(manifest.get("version") or "").strip()
    if not bundle and version:
        bundle = f"ad-astra-runtime-v{version}.json.gz"
    if not bundle:
        raise SafetyAbort(f"{manifest_path} carries neither bundleName nor version")

    protected = {MANIFEST_NAME, STUDIO_NAME, bundle}
    studio = str(manifest.get("studioName") or "").strip()
    if studio:
        protected.add(studio)
    return protected, bundle


def collect_candidates(release_dir: Path, protected: set[str]) -> list[tuple[Path, str]]:
    found: list[tuple[Path, str]] = []
    for entry in sorted(release_dir.iterdir(), key=lambda p: p.name):
        if entry.name in protected:
            continue
        if entry.is_symlink() or not entry.is_file():
            continue
        match = BUNDLE_RE.match(entry.name)
        if not match:
            continue
        found.append((entry, match.group(1)))
    found.sort(key=lambda item: version_key(item[1]))
    return found


def move_no_overwrite(source: Path, target: Path) -> None:
    """Move a file to a target that must not already exist."""
    if target.exists():
        raise SafetyAbort(f"refusing to overwrite existing archive entry: {target}")
    target.parent.mkdir(parents=True, exist_ok=True)
    try:
        os.replace(source, target)
        return
    except OSError as err:
        if getattr(err, "errno", None) != 18:  # EXDEV
            raise
    shutil.copy2(source, target)
    if sha256_file(target) != sha256_file(source):
        target.unlink()
        raise SafetyAbort(f"copy verification failed while moving {source.name}")
    source.unlink()


def plan_archive(release_dir: Path, archive_dir: Path, protected: set[str]) -> tuple[list[dict], list[str]]:
    candidates = collect_candidates(release_dir, protected)
    plan: list[dict] = []
    notes: list[str] = []
    for path, version in candidates:
        target = archive_dir / path.name
        digest = sha256_file(path)
        size = path.stat().st_size
        if target.exists():
            existing = sha256_file(target)
            if existing != digest:
                raise SafetyAbort(
                    f"{path.name} already archived with a different SHA-256 "
                    f"(archive {existing[:12]} vs release {digest[:12]})"
                )
            notes.append(f"already archived, identical content: {path.name}")
            continue
        plan.append(
            {
                "name": path.name,
                "version": version,
                "sha256": digest,
                "size": size,
                "archivedAt": now_iso(),
                "origin": "release/",
            }
        )
    return plan, notes


def cmd_archive(release_dir: Path, archive_dir: Path, apply: bool) -> int:
    protected, bundle = manifest_protected(release_dir)
    print(f"[archive] release dir : {release_dir}")
    print(f"[archive] current bundle kept: {bundle}")
    plan, notes = plan_archive(release_dir, archive_dir, protected)
    for note in notes:
        print(f"[archive] {note}")

    if not plan:
        print("[archive] nothing to archive; release history is already compact.")
        return 0

    total = sum(item["size"] for item in plan)
    print(f"[archive] {len(plan)} bundle(s) queued, {total} bytes -> {archive_dir}")
    for item in plan:
        print(f"[archive]   {item['name']}  sha256={item['sha256'][:12]}  {item['size']} bytes")

    if not apply:
        print("[archive] dry run: no files were moved (re-run with --apply).")
        return 0

    index = load_index(archive_dir)
    entries = {e["name"]: e for e in index["entries"] if isinstance(e, dict) and "name" in e}

    archive_dir.mkdir(parents=True, exist_ok=True)
    for item in plan:
        source = release_dir / item["name"]
        target = archive_dir / item["name"]
        move_no_overwrite(source, target)
        if sha256_file(target) != item["sha256"]:
            raise SafetyAbort(f"post-move digest mismatch for {item['name']}")
        entries[item["name"]] = item
        print(f"[archive] moved {item['name']} -> {target}")

    merged = sorted(entries.values(), key=lambda e: version_key(str(e.get("version", "0"))))
    index["schemaVersion"] = INDEX_SCHEMA
    index["updatedAt"] = now_iso()
    index["entries"] = merged
    write_json_atomic(archive_dir / INDEX_NAME, index)
    write_sums(archive_dir, merged)
    print(f"[archive] index updated: {archive_dir / INDEX_NAME} ({len(merged)} entries)")
    return 0


def cmd_verify(release_dir: Path, archive_dir: Path) -> int:
    index = load_index(archive_dir)
    entries = index["entries"]
    failures = 0
    if not entries:
        print("[archive] index is empty; nothing to verify.")
    for entry in entries:
        name = entry.get("name")
        expected = str(entry.get("sha256") or "")
        path = archive_dir / str(name)
        if not path.exists():
            print(f"[archive] MISSING  {name}")
            failures += 1
            continue
        actual = sha256_file(path)
        if actual != expected:
            print(f"[archive] MISMATCH {name} (index {expected[:12]} vs file {actual[:12]})")
            failures += 1
            continue
        size = path.stat().st_size
        if entry.get("size") not in (None, size):
            print(f"[archive] SIZE     {name} (index {entry.get('size')} vs file {size})")
            failures += 1
            continue
        print(f"[archive] ok       {name}")

    indexed = {str(e.get("name")) for e in entries}
    for path in sorted(archive_dir.glob("ad-astra-runtime-v*.json.gz")):
        if path.name not in indexed:
            print(f"[archive] UNINDEXED {path.name}")
            failures += 1

    protected, bundle = manifest_protected(release_dir)
    if not (release_dir / bundle).exists():
        print(f"[archive] MISSING current bundle in release root: {bundle}")
        failures += 1
    for name in sorted(protected):
        if (archive_dir / name).exists():
            print(f"[archive] PROTECTED FILE ARCHIVED: {name}")
            failures += 1

    if failures:
        print(f"[archive] verification FAILED ({failures} problem(s)).")
        return 1
    print("[archive] verification passed.")
    return 0


def select_restore(archive_dir: Path, index: dict, names: list[str], restore_all: bool) -> list[dict]:
    entries = [e for e in index["entries"] if isinstance(e, dict) and e.get("name")]
    if restore_all:
        if not entries:
            raise SafetyAbort("archive index is empty; nothing to restore")
        return sorted(entries, key=lambda e: version_key(str(e.get("version", "0"))))
    if not names:
        raise SafetyAbort("--restore needs at least one archive file name (or use --restore-all)")
    by_name = {str(e["name"]): e for e in entries}
    selected: list[dict] = []
    for name in names:
        entry = by_name.get(name) or by_name.get(Path(name).name)
        if not entry:
            raise SafetyAbort(f"{name} is not recorded in {archive_dir / INDEX_NAME}")
        selected.append(entry)
    return selected


def cmd_restore(release_dir: Path, archive_dir: Path, names: list[str], restore_all: bool, apply: bool) -> int:
    if not archive_dir.exists():
        raise SafetyAbort(f"archive directory does not exist: {archive_dir}")
    index = load_index(archive_dir)
    selected = select_restore(archive_dir, index, names, restore_all)
    protected, bundle = manifest_protected(release_dir)

    # Preflight: every source must exist, match its index digest and not collide.
    for entry in selected:
        name = str(entry["name"])
        source = archive_dir / name
        target = release_dir / name
        if not source.exists():
            raise SafetyAbort(f"archived file is missing: {source}")
        if target.exists():
            raise SafetyAbort(f"release root already contains {name}; refusing to overwrite")
        if not BUNDLE_RE.match(name):
            raise SafetyAbort(f"{name} is not a runtime bundle and will not be restored")
        actual = sha256_file(source)
        if actual != str(entry.get("sha256")):
            raise SafetyAbort(f"archived {name} does not match its index digest")
        if name in protected:
            raise SafetyAbort(f"{name} is the current bundle and cannot be restored over it")

    for entry in selected:
        print(f"[archive] restore {entry['name']} -> {release_dir}")
    if not apply:
        print("[archive] dry run: no files were moved (re-run with --apply).")
        return 0

    restored: list[str] = []
    for entry in selected:
        name = str(entry["name"])
        move_no_overwrite(archive_dir / name, release_dir / name)
        if sha256_file(release_dir / name) != str(entry.get("sha256")):
            raise SafetyAbort(f"post-restore digest mismatch for {name}")
        restored.append(name)
        print(f"[archive] restored {name}")

    remaining = [e for e in index["entries"] if str(e.get("name")) not in restored]
    index["schemaVersion"] = INDEX_SCHEMA
    index["updatedAt"] = now_iso()
    index["entries"] = remaining
    write_json_atomic(archive_dir / INDEX_NAME, index)
    write_sums(archive_dir, remaining)
    print(f"[archive] index updated after restore ({len(remaining)} entries remain).")
    return 0


def parse_args(argv: list[str]) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Archive superseded Ad Astra runtime bundles under release/archive/ (no deletions).",
    )
    parser.add_argument("--release-dir", default=None, help="Release root (default: <repo>/release)")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--verify", action="store_true", help="Verify archived bundles against the SHA-256 index")
    mode.add_argument("--restore", nargs="+", metavar="NAME", help="Move archived bundles back to the release root")
    mode.add_argument("--restore-all", action="store_true", help="Move every archived bundle back")
    parser.add_argument("--apply", action="store_true", help="Write changes (archive or restore); default is a dry run")
    parser.add_argument("--dry-run", action="store_true", help="Explicitly show the plan without touching files")
    parser.add_argument("--archive-dir", default=None, help="Override archive directory (default: <release>/archive)")
    return parser.parse_args(argv)


def main(argv: list[str]) -> int:
    args = parse_args(argv)
    release_dir = Path(args.release_dir).resolve() if args.release_dir else default_release_dir()
    if not release_dir.is_dir():
        raise SafetyAbort(f"release directory not found: {release_dir}")
    archive_dir = Path(args.archive_dir).resolve() if args.archive_dir else release_dir / ARCHIVE_DIR_NAME

    if args.verify:
        if args.apply:
            raise SafetyAbort("--apply does not apply to --verify")
        return cmd_verify(release_dir, archive_dir)
    if args.restore or args.restore_all:
        return cmd_restore(release_dir, archive_dir, args.restore or [], args.restore_all, args.apply)
    return cmd_archive(release_dir, archive_dir, apply=bool(args.apply))


if __name__ == "__main__":
    try:
        sys.exit(main(sys.argv[1:]))
    except SafetyAbort as abort:
        print(abort, file=sys.stderr)
        sys.exit(2)
    except (OSError, ValueError) as err:
        print(f"[archive] ERROR: {err}", file=sys.stderr)
        sys.exit(1)