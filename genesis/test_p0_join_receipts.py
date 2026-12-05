import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

from p0_join_receipts import combine


def receipt(browser="not_run", journal="not_run", sha="a" * 40, platform="win32"):
    return {
        "candidate_sha": sha,
        "platform": platform,
        "python": "3.14.4",
        "gates": {
            "browser_rehearsal": browser,
            "synthetic_checkpoint": journal,
            "gitlab_restart": "not_run",
            "real_runtime_checkpoint": "not_run",
        },
    }


class ReceiptTests(unittest.TestCase):
    def command(self, *receipts):
        with tempfile.TemporaryDirectory() as folder:
            paths = []
            for index, value in enumerate(receipts):
                path = Path(folder) / f"{index}.json"
                path.write_text(json.dumps(value), encoding="utf-8-sig")
                paths.append(path)
            script = Path(__file__).with_name("p0_join_receipts.py")
            return subprocess.run(
                [sys.executable, "-B", str(script), *paths], capture_output=True, text=True,
                timeout=30,
            )

    def test_combines_split_gates_on_exact_sha(self):
        one = receipt(browser="pass")
        two = receipt(journal="pass", platform="linux")
        proc = self.command(one, two)
        self.assertEqual(0, proc.returncode, proc.stderr)
        actual = json.loads(proc.stdout)
        self.assertEqual("a" * 40, actual["candidate_sha"])
        self.assertEqual(["win32", "linux"], [source["platform"] for source in actual["sources"]])
        self.assertEqual(
            {"browser_rehearsal": "pass", "synthetic_checkpoint": "pass",
             "gitlab_restart": "not_run", "real_runtime_checkpoint": "not_run"},
            actual["gates"],
        )

    def test_preserves_browser_fixture_per_source_and_accepts_legacy(self):
        a = dict(receipt(browser="pass"), browser_fixture="git")
        b = dict(receipt(browser="pass"), browser_fixture="json")
        c = receipt(journal="pass", platform="linux")
        proc = self.command(a, b, c)
        self.assertEqual(0, proc.returncode, proc.stderr)
        self.assertEqual(["git", "json", None], [
            source.get("browser_fixture") for source in json.loads(proc.stdout)["sources"]
        ])

    def test_rejects_fixture_without_result_or_with_unknown_mode(self):
        for item in (dict(receipt(), browser_fixture="git"),
                     dict(receipt(browser="pass"), browser_fixture="unknown")):
            with self.assertRaisesRegex(ValueError, "invalid browser fixture evidence"):
                combine([item])

    def test_failed_and_incomplete_do_not_return_success(self):
        for status in ("fail", "not_run"):
            with self.subTest(status=status):
                proc = self.command(receipt(browser="pass", journal=status))
                self.assertEqual(1, proc.returncode, proc.stderr)
                self.assertEqual(status, json.loads(proc.stdout)["gates"]["synthetic_checkpoint"])

    def test_different_sha_and_conflict_emit_no_receipt(self):
        for other, message in (
            (receipt(journal="pass", sha="b" * 40), "different candidate SHAs"),
            (receipt(browser="fail"), "conflicting results"),
        ):
            with self.subTest(message=message):
                proc = self.command(receipt(browser="pass"), other)
                self.assertEqual(2, proc.returncode)
                self.assertIn(message, proc.stderr)
                self.assertEqual("", proc.stdout)

    def test_offline_input_cannot_attest_external_gate(self):
        for gate in ("gitlab_restart", "real_runtime_checkpoint"):
            item = receipt()
            item["gates"][gate] = "pass"
            with self.assertRaisesRegex(ValueError, "offline receipt cannot attest"):
                combine([item])


if __name__ == "__main__":
    unittest.main()
