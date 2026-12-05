"""Create a fresh local Git repository for the synthetic Genome web rehearsal."""

import argparse
import json
import os
import subprocess
from pathlib import Path


def create_fixture(destination: Path) -> dict[str, str]:
    fixture = Path(__file__).with_name("p0-browser-smoke-graph.json")
    graph = json.loads(fixture.read_text(encoding="utf-8"))
    if graph.get("id") != "genesis-p0-smoke" or graph.get("revision") != 1:
        raise ValueError("unexpected Genome fixture identity or initial revision")
    destination.mkdir()  # Never reuse an existing project or worktree.
    env = {key: value for key, value in os.environ.items() if not key.upper().startswith("GIT_")}
    env.update(
        GIT_CONFIG_NOSYSTEM="1",
        GIT_CONFIG_GLOBAL=os.devnull,
        GIT_AUTHOR_DATE="2026-01-01T00:00:00Z",
        GIT_COMMITTER_DATE="2026-01-01T00:00:00Z",
    )

    def git(*args: str) -> str:
        return subprocess.run(
            ["git", "-c", "user.name=Genesis P0 fixture", "-c",
             "user.email=genesis-fixture@example.invalid", "-c", "core.autocrlf=false",
             "-c", "commit.gpgsign=false", "-c", "init.defaultBranch=main", *args],
            cwd=destination,
            env=env,
            check=True,
            stdout=subprocess.PIPE,
            text=True,
        ).stdout.strip()

    git("init", "--quiet", "--template=", "--object-format=sha1")
    graph_path = destination / "connectome" / "graph.json"
    graph_path.parent.mkdir()
    commits = {}
    for revision in (1, 2):
        graph["revision"] = revision
        graph_path.write_bytes((json.dumps(graph, ensure_ascii=True, indent=2) + "\n").encode("ascii"))
        git("add", "--", "connectome/graph.json")
        git("commit", "--quiet", "-m", f"Synthetic Genome revision {revision}")
        commits[f"revision_{revision}"] = git("rev-parse", "HEAD")
    return commits


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("destination", type=Path, help="new directory; must not already exist")
    args = parser.parse_args()
    try:
        print(json.dumps(create_fixture(args.destination), sort_keys=True))
    except (OSError, ValueError, subprocess.CalledProcessError) as error:
        parser.exit(1, f"fixture not created: {error}\n")


if __name__ == "__main__":
    main()
