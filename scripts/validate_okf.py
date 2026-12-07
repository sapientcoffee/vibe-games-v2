#!/usr/bin/env python3
"""Open Knowledge Format (OKF) Bundle Validator.

Validates OKF bundles against directory, naming, frontmatter, and linking conventions.
"""

import os
import re
import sys
from pathlib import Path
from typing import List, Dict, Any, Tuple

try:
    import yaml
except ImportError:
    yaml = None


class ValidationResult:
    def __init__(self):
        self.errors: List[str] = []
        self.warnings: List[str] = []
        self.entities_checked: int = 0

    def add_error(self, path: Path, msg: str):
        self.errors.append(f"❌ [ERROR] {path}: {msg}")

    def add_warning(self, path: Path, msg: str):
        self.warnings.append(f"⚠️ [WARN]  {path}: {msg}")


def extract_frontmatter(file_path: Path) -> Tuple[Dict[str, Any], str, List[str]]:
    """Extract and parse YAML frontmatter between leading triple dashes."""
    errors = []
    try:
        content = file_path.read_text(encoding="utf-8")
    except Exception as e:
        return {}, "", [f"Could not read file: {e}"]

    lines = content.splitlines(keepends=True)
    if not lines or lines[0].strip() != "---":
        return {}, content, ["File does not start with '---' on line 1."]

    closing_idx = -1
    for idx in range(1, len(lines)):
        if lines[idx].strip() == "---":
            closing_idx = idx
            break

    if closing_idx == -1:
        return {}, content, ["Frontmatter missing closing '---' delimiter."]

    fm_raw = "".join(lines[1:closing_idx])
    body = "".join(lines[closing_idx + 1:])

    if yaml is not None:
        try:
            fm_data = yaml.safe_load(fm_raw)
            if not isinstance(fm_data, dict):
                return {}, body, ["YAML frontmatter did not parse into a key-value mapping."]
            return fm_data, body, []
        except Exception as e:
            return {}, body, [f"YAML parsing error: {e}"]
    else:
        # Minimal key: value fallback
        fm_data = {}
        for line in fm_raw.splitlines():
            line = line.strip()
            if ":" in line and not line.startswith("#"):
                k, v = line.split(":", 1)
                fm_data[k.strip()] = v.strip().strip("'\"")
        return fm_data, body, []


def validate_bundle(bundle_dir: Path) -> ValidationResult:
    result = ValidationResult()

    if not bundle_dir.is_dir():
        result.add_error(bundle_dir, "Target bundle path is not a directory.")
        return result

    # 1. Root files
    root_index = bundle_dir / "index.md"
    root_log = bundle_dir / "log.md"

    if not root_index.is_file():
        result.add_error(bundle_dir, "Missing root index.md")
    else:
        result.entities_checked += 1
        fm, _, errs = extract_frontmatter(root_index)
        for e in errs:
            result.add_error(root_index, e)
        if fm.get("type") != "bundle":
            result.add_error(root_index, f"Root index.md 'type' must be 'bundle', got '{fm.get('type')}'")
        if not fm.get("id"):
            result.add_error(root_index, "Root index.md missing 'id' in frontmatter")

    if not root_log.is_file():
        result.add_warning(bundle_dir, "Missing root log.md changelog")

    # 2. Walk directories
    standard_subdirs = [
        "datasets", "tables", "metrics", "computations",
        "policies", "references", "references/joins", "references/metrics",
        "attesters", "skills"
    ]

    for root, dirs, files in os.walk(bundle_dir):
        rel_root = Path(root).relative_to(bundle_dir)
        if str(rel_root).startswith(".") or any(part.startswith(".") for part in rel_root.parts):
            continue

        current_path = Path(root)

        # Check for index.md in subdirectories that have markdown or code files
        non_index_files = [f for f in files if f != "index.md" and not f.startswith(".")]
        if current_path != bundle_dir and non_index_files:
            if "index.md" not in files:
                result.add_error(current_path, "Directory contains items but is missing mandatory index.md catalog.")

        # Check each entity file
        for f in files:
            if f.startswith(".") or f in ("log.md", "viz.html"):
                continue
            file_path = current_path / f
            result.entities_checked += 1

            if f == "index.md":
                continue

            # Reject temporary pitch-deck audit screenshots accidentally saved inside docs/deck/
            if "deck" in rel_root.parts and re.match(r"^slide-0?\d+\.png$", f, re.IGNORECASE):
                result.add_error(
                    file_path,
                    f"Temporary deck audit screenshot '{f}' must stay in /tmp/vibe-deck-audit and never be committed under docs/deck/."
                )

            # Check joins naming convention
            if "references/joins" in str(file_path):
                if not re.match(r"^.+___[^\.]+\.md$", f):
                    result.add_error(
                        file_path,
                        f"Join file '{f}' must follow triple-underscore convention '<left>___<right>.md'"
                    )

            # Check Markdown entity frontmatter
            if f.endswith(".md"):
                fm, body, errs = extract_frontmatter(file_path)
                for e in errs:
                    result.add_error(file_path, e)

                expected_id = file_path.stem
                actual_id = fm.get("id")
                if not actual_id:
                    result.add_error(file_path, "Missing required 'id' key in YAML frontmatter.")
                elif str(actual_id) != expected_id:
                    result.add_error(
                        file_path,
                        f"Mismatched 'id': frontmatter id is '{actual_id}', expected '{expected_id}'"
                    )

                if not fm.get("type"):
                    result.add_error(file_path, "Missing required 'type' key in YAML frontmatter.")

                # Table specific validations
                if fm.get("type") == "table":
                    cols = fm.get("columns", [])
                    if not isinstance(cols, list) or not cols:
                        result.add_warning(file_path, "Table definition has no 'columns' defined.")
                    else:
                        for col in cols:
                            if isinstance(col, dict):
                                if not col.get("name") or not col.get("type"):
                                    result.add_warning(file_path, f"Column {col} missing 'name' or 'type'.")

                # Cross-reference relative link checks
                ref_fields = ["related_tables", "inputs", "outputs"]
                for field in ref_fields:
                    items = fm.get(field, [])
                    if isinstance(items, list):
                        for item in items:
                            if isinstance(item, str) and item.endswith(".md"):
                                if item.startswith("/"):
                                    result.add_error(file_path, f"Absolute path in '{field}': '{item}'. Use relative path.")
                                else:
                                    # Resolve relative to bundle root or file_path directory
                                    target_from_bundle = bundle_dir / item
                                    target_from_dir = file_path.parent / item
                                    if not target_from_bundle.exists() and not target_from_dir.exists():
                                        result.add_warning(file_path, f"Referenced link '{item}' in '{field}' could not be resolved.")

    return result


def main():
    if len(sys.argv) < 2:
        print("Usage: validate_okf.py <path_to_bundle_directory>")
        sys.exit(1)

    target_path = Path(sys.argv[1]).resolve()
    print(f"🔍 Validating OKF Bundle at: {target_path}")

    res = validate_bundle(target_path)

    print("\n📋 --- Validation Report ---")
    print(f"Entities Scanned: {res.entities_checked}")
    print(f"Errors Found:     {len(res.errors)}")
    print(f"Warnings Found:   {len(res.warnings)}")
    print("-------------------------\n")

    for w in res.warnings:
        print(w)
    for e in res.errors:
        print(e)

    if res.errors:
        print(f"\n❌ Bundle validation FAILED with {len(res.errors)} error(s).")
        sys.exit(1)
    else:
        print("\n✅ Bundle validation PASSED successfully.")
        sys.exit(0)


if __name__ == "__main__":
    main()
