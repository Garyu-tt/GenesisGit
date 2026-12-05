"""Inventory build pins and PATH without executing dependency tools."""
import json
from pathlib import Path
import re
import shutil
import subprocess
import sys

ROOT = Path(__file__).resolve().parent.parent


def pins(ruby_file, tool_file, lock_file):
    versions = {}
    for raw in tool_file.splitlines():
        fields = raw.split("#", 1)[0].split()
        if not fields or fields[0] not in {"ruby", "nodejs", "yarn"}:
            continue
        tool, *values = fields
        if not values or tool in versions:
            raise ValueError(f"missing or duplicate version pin for {tool}")
        versions[tool] = values
    ruby = ruby_file.strip()
    if ruby not in versions.get("ruby", []):
        raise ValueError(".ruby-version disagrees with .tool-versions")
    bundler = re.findall(r"(?m)^BUNDLED WITH[ \t]*\n[ \t]+([^\s]+)[ \t]*$", lock_file)
    if not versions.get("nodejs") or not versions.get("yarn") or len(bundler) != 1:
        raise ValueError("missing or ambiguous Node, Yarn or Bundler pin")
    result = {"ruby": ruby, "node": versions["nodejs"][0],
              "yarn": versions["yarn"][0], "bundle": bundler[0]}
    if not all(re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+", value) for value in result.values()):
        raise ValueError("expected exact release versions in GitLab pins")
    return result


def git(*args):
    return subprocess.check_output(["git", *args], cwd=ROOT, text=True, encoding="utf-8")


def main():
    try:
        sha = git("rev-parse", "--verify", "HEAD").strip()
        expected = pins(*(git("show", f"{sha}:{name}") for name in
                          (".ruby-version", ".tool-versions", "Gemfile.lock")))
    except (ValueError, OSError, subprocess.CalledProcessError) as exc:
        print(f"Cannot read pinned toolchain: {exc}", file=sys.stderr)
        return 2
    tools = {name: {"expected": version, "on_path": shutil.which(name) is not None}
             for name, version in expected.items()}
    print(json.dumps({"candidate_sha": sha, "tools": tools,
                      "installed_versions": "not_run",
                      "gitlab_service_readiness": "not_run"}, sort_keys=True))
    return int(not all(tool["on_path"] for tool in tools.values()))


if __name__ == "__main__":
    raise SystemExit(main())
