import unittest

from p0_toolchain_inventory import pins


TOOLS = "ruby 3.4.10 3.3.11\nnodejs 22.23.1 # pinned\nyarn 1.22.19\n"
LOCK = "GEM\n\nBUNDLED WITH\n  4.0.19\n"


class PinsTests(unittest.TestCase):
    def test_selects_exact_build_pins(self):
        self.assertEqual(
            {"ruby": "3.4.10", "node": "22.23.1", "yarn": "1.22.19", "bundle": "4.0.19"},
            pins("3.4.10\r\n", TOOLS, LOCK),
        )

    def test_refuses_ambiguous_or_missing_pins(self):
        for ruby, tool, lock in (
            ("3.2.0", TOOLS, LOCK),
            ("3.4.10", TOOLS + "nodejs 22.2.0\n", LOCK),
            ("3.4.10", TOOLS.replace("22.23.1", "latest"), LOCK),
            ("3.4.10", TOOLS, "GEM\n"),
            ("3.4.10", TOOLS, LOCK + "BUNDLED WITH\n  4.0.20\n"),
        ):
            with self.subTest(ruby=ruby, tool=tool, lock=lock):
                with self.assertRaises(ValueError):
                    pins(ruby, tool, lock)
