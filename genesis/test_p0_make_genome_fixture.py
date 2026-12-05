import json
import subprocess
import tempfile
import unittest
from pathlib import Path

from p0_make_genome_fixture import create_fixture


class GenomeFixtureTests(unittest.TestCase):
    def test_deterministic_local_history_with_two_reachable_revisions(self):
        with tempfile.TemporaryDirectory() as directory:
            first = Path(directory) / "one with spaces"
            second = Path(directory) / "two"
            commits = create_fixture(first)
            self.assertEqual(commits, create_fixture(second))

            def git(*args):
                return subprocess.check_output(["git", "-C", str(first), *args], text=True).strip()

            self.assertEqual(git("branch", "--show-current"), "main")
            self.assertEqual(git("remote"), "")
            self.assertEqual(git("status", "--porcelain"), "")
            self.assertEqual(git("rev-list", "--count", "HEAD"), "2")
            self.assertEqual(git("rev-parse", "HEAD^"), commits["revision_1"])
            self.assertEqual(git("rev-parse", "HEAD"), commits["revision_2"])
            graphs = []
            for revision, sha in enumerate(commits.values(), 1):
                self.assertRegex(sha, r"^[0-9a-f]{40}$")
                graph = json.loads(git("show", f"{sha}:connectome/graph.json"))
                self.assertEqual(graph["revision"], revision)
                graphs.append(graph)
            graphs[0]["revision"] = 2
            self.assertEqual(graphs[0], graphs[1])
            self.assertEqual((len(graphs[1]["nodes"]), len(graphs[1]["edges"])), (2, 1))

    def test_refuses_existing_directory_without_touching_contents(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            marker = root / "keep"
            marker.write_bytes(b"unchanged")
            with self.assertRaises(FileExistsError):
                create_fixture(root)
            self.assertEqual(list(root.iterdir()), [marker])
            self.assertEqual(marker.read_bytes(), b"unchanged")
