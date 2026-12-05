"""Run explicitly selected offline P0 gates and emit one JSON receipt."""
import argparse
import json
from pathlib import Path
import subprocess
import sys


ROOT = Path(__file__).resolve().parent.parent
GENESIS = ROOT / "genesis"
OFFLINE_GATES = ("browser_rehearsal", "synthetic_checkpoint")
EXTERNAL_GATES = ("gitlab_restart", "real_runtime_checkpoint")
LIFECYCLE = (
    "test_checkpoint_journal.Tests."
    "test_p0_operator_cycle_forks_changes_and_restores_exact_snapshot"
)


def git(*args):
    return subprocess.check_output(
        ["git", *args], cwd=ROOT, text=True, encoding="utf-8"
    ).strip()


def clean_sha():
    sha = git("rev-parse", "--verify", "HEAD")
    if git("status", "--porcelain"):
        raise ValueError("use a clean, isolated checkout")
    return sha


def run(*args, cwd=ROOT):
    try:
        result = subprocess.run(
            [sys.executable, "-B", *args], cwd=cwd, stdout=sys.stderr, timeout=360
        )
    except (OSError, subprocess.TimeoutExpired) as exc:
        print(exc, file=sys.stderr)
        return False
    return result.returncode == 0


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--chromium", type=Path, help="installed Chromium executable")
    parser.add_argument("--git-fixture", action="store_true", help="read two generated Git blobs in Chromium")
    parser.add_argument("--journal", action="store_true", help="run the Linux journal gate")
    args = parser.parse_args()
    if args.git_fixture and not args.chromium:
        parser.error("--git-fixture requires --chromium")
    if not (args.chromium or args.journal):
        parser.error("select --chromium, --journal, or both")
    if args.journal and not sys.platform.startswith("linux"):
        parser.error("run the journal gate on Linux or WSL")
    if args.chromium and not args.chromium.is_file():
        parser.error("--chromium must name an installed browser")
    try:
        sha = clean_sha()
    except (OSError, ValueError, subprocess.CalledProcessError) as exc:
        parser.error(str(exc))
    results = dict.fromkeys((*OFFLINE_GATES, *EXTERNAL_GATES), "not_run")
    browser_evidence = {}
    if args.chromium:
        browser_args = ["genesis/genome_chromium_smoke.py", str(args.chromium.resolve())]
        if args.git_fixture:
            browser_args.append("--git-fixture")
        ok = run(*browser_args)
        browser_evidence["browser_fixture"] = "git" if args.git_fixture else "json"
        results["browser_rehearsal"] = "pass" if ok else "fail"
    if args.journal:
        lifecycle = run("-m", "unittest", "-v", LIFECYCLE, cwd=GENESIS)
        suite = run("-m", "unittest", "-v", "test_checkpoint_journal", cwd=GENESIS)
        results["synthetic_checkpoint"] = "pass" if lifecycle and suite else "fail"
    try:
        if clean_sha() != sha:
            raise ValueError("checkout changed during rehearsal; receipt withheld")
    except (OSError, ValueError, subprocess.CalledProcessError) as exc:
        parser.error(str(exc))
    print(json.dumps({
        "candidate_sha": sha,
        "python": sys.version.split()[0],
        "platform": sys.platform,
        "gates": results,
        **browser_evidence,
    }, sort_keys=True))
    return 1 if "fail" in results.values() else 0


if __name__ == "__main__":
    raise SystemExit(main())
