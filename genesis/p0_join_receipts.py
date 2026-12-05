"""Combine local P0 receipts only when their candidate and results agree."""
import argparse
import json
from pathlib import Path
import re

from p0_offline_receipt import OFFLINE_GATES, EXTERNAL_GATES


def combine(receipts):
    candidate = None
    sources = []
    gates = dict.fromkeys((*OFFLINE_GATES, *EXTERNAL_GATES), "not_run")
    for receipt in receipts:
        if not isinstance(receipt, dict):
            raise ValueError("receipt is not an object")
        sha = receipt.get("candidate_sha")
        if not isinstance(sha, str) or not re.fullmatch(r"[0-9a-f]{40}", sha):
            raise ValueError("receipt does not have a full Git SHA")
        if candidate is not None and candidate != sha:
            raise ValueError("receipts describe different candidate SHAs")
        candidate = sha

        results = receipt.get("gates")
        if not isinstance(results, dict) or results.keys() != gates.keys():
            raise ValueError("receipt does not contain the four expected gates")
        for gate, result in results.items():
            if result not in ("pass", "fail", "not_run"):
                raise ValueError(f"invalid result for {gate}")
            if result == "not_run":
                continue
            if gate in EXTERNAL_GATES:
                raise ValueError(f"offline receipt cannot attest {gate}")
            if gates[gate] not in ("not_run", result):
                raise ValueError(f"conflicting results for {gate}")
            gates[gate] = result

        source = {key: receipt.get(key) for key in ("platform", "python")}
        if not all(isinstance(value, str) and value.strip() for value in source.values()):
            raise ValueError("receipt is missing platform or Python version")
        if "browser_fixture" in receipt:
            fixture = receipt["browser_fixture"]
            if fixture not in ("json", "git") or results["browser_rehearsal"] == "not_run":
                raise ValueError("invalid browser fixture evidence")
            source["browser_fixture"] = fixture
        sources.append(source)
    return {"candidate_sha": candidate, "gates": gates, "sources": sources}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("receipt", nargs="+", type=Path)
    args = parser.parse_args()
    try:
        result = combine(json.loads(path.read_text(encoding="utf-8-sig")) for path in args.receipt)
    except (OSError, ValueError) as exc:
        parser.error(str(exc))
    print(json.dumps(result, sort_keys=True))
    return int(not all(result["gates"][gate] == "pass" for gate in OFFLINE_GATES))


if __name__ == "__main__":
    raise SystemExit(main())
