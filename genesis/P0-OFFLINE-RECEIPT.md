# P0: collect an offline acceptance receipt

Run from the root of an isolated, clean candidate checkout. Choose either
rehearsal or both. The launcher runs only synthetic tests, sends test output
to stderr, and writes one JSON line to stdout with the exact commit and four
separate outcomes.

```sh
python3 -B genesis/p0_offline_receipt.py --journal --chromium /path/to/chromium
```

Use Linux or WSL for `--journal`. Windows can run the browser gate alone with
`python -B genesis/p0_offline_receipt.py --chromium <path-to-chrome.exe>`.
If collecting the two receipts separately, compare their full candidate SHAs
before treating them as evidence for the same candidate. The selected gates
must say `pass`: a missing lifecycle test or failed rehearsal does not count.
Add `--git-fixture` with `--chromium` to render both generated Git revisions.
The browser receipt reports `browser_fixture` as `git` or `json`; joined receipts
keep it per source. Older receipts without this field do not identify a mode.
Unselected gates show `not_run`. The launcher never connects to GitLab or a
brain runtime and always leaves their two gates at `not_run`; see
[P0 web acceptance](P0-WEB-ACCEPTANCE.md) for the separate operator checks.

To combine saved receipts from different platforms, use:

```sh
python3 -B genesis/p0_join_receipts.py browser.json journal.json
```

Save the receipt files outside the candidate checkout. The join checks the full
candidate SHA and refuses conflicting or malformed inputs without producing a
receipt. It exits successfully only if both offline gates passed. Exit 1 means
one failed or was not run; exit 2 means input was rejected. This checks receipt
consistency, not authenticity, and cannot make either external gate pass.
