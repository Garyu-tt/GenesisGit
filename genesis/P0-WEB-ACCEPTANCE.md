# P0: accept the read-only Genome page in GitLab

Run this only on an already authorized disposable GitLab development instance built from the candidate commit. Do not use live user projects. Confirm PostgreSQL, Redis, Gitaly, Rails and Workhorse work before recording a browser result. Record the candidate SHA, browser, outcomes and any failed prerequisite. Never record credentials, cookies or private graph data.

Before testing, run the [build tool inventory](P0-TOOLCHAIN-INVENTORY.md) on that
disposable host. Use the candidate commit's `.ruby-version`, `.tool-versions`,
and `Gemfile.lock` rather than the generic root README or the standalone CI
Node version. Verify the installed Ruby, Node, Yarn and Bundler versions
separately; finding commands on PATH is not a readiness pass. If a required
tool is missing or mismatched, record it and leave the Rails/browser gate
not run rather than substituting another build.

1. Run `bundle exec rspec spec/controllers/projects/genomes_controller_spec.rb`; preserve the exit status. The standalone Node job imports the real page entry with a DOM stub to check ready, rejected, and missing-panel states. It does not run this suite, compile the Rails frontend, or prove actual browser access.
2. In a private test project, commit a copy of `genesis/p0-browser-smoke-graph.json` as `connectome/graph.json`. Record its full commit SHA. Change the JSON revision to 2 in a second commit on the default branch. Leave both commits reachable.
3. As a developer on that project, open **Genesis: Genome & Runtime** on the project home. The preview must render graph ID `genesis-p0-smoke`, revision 2, two nodes and one wire. Leaving “Loading” on screen is a failure, not a pass.
4. In the same browser, open `/<namespace>/<project>/-/genome?commit=<first-full-sha>`. Expect revision 1 and HTTP 200 with `Cache-Control: no-store`. A floating ref such as `?commit=main` must return 404. In a separate browser profile signed in as a nonmember, retry that same pinned URL: expect 404 and no graph data in the response.
5. After an authorized restart of the disposable instance, reopen both versions as the developer and verify the same results. Keep the offline checkpoint tests separate: Git commit persistence does not prove a brain runtime checkpoint works.

This area is a read-only graph preview. A pass does not prove an editor, runtime connection, branding, real snapshot storage, or deployment to a live host.

Optional browser-only rehearsal: run `python3 genesis/genome_chromium_smoke.py <path-to-chromium>` with an installed Chromium-compatible browser. It serves only the synthetic fixture and tracked JS modules on loopback, uses a fresh profile for each case, and does not verify Rails, authorization, or deployment.


Optional local preparation for step 2: `python3 genesis/p0_make_genome_fixture.py <new-local-directory>` creates a new synthetic Git repository on `main` and prints both full commit IDs. It refuses an existing directory, sets no remote and performs no push. The local fixture does not count as a GitLab test. Add `--git-fixture` to the Chromium rehearsal to render both unmodified graph blobs from those generated Git revisions, with the full SHAs printed in the result. Only import the synthetic history into an already authorized disposable project; do not replace an existing project or its history.

## Record four independent P0 results

Use one candidate commit. Record the full output of `git rev-parse HEAD`, the tool version, and pass, fail, or not run for each row. If you combine changes locally, report the base SHA and each applied commit; do not use separate draft passes as proof of an integrated candidate.

| Check | What counts as a pass |
| --- | --- |
| Browser rehearsal (offline) | The synthetic Chromium run passes for normal revisions, malformed data, and the preview limits. This is not a Rails or access-control test. |
| Synthetic checkpoint lifecycle (Linux) | Verified snapshot, independent fork, different next-tick hashes, and exact restore of the original. Run the journal suite and require the named lifecycle test below to appear. A green suite without that test is not evidence for this row. |
| GitLab browser and restart | The authorized disposable instance passes the controller and browser steps above, including restart and access checks. |
| Real runtime checkpoint | On an authorized isolated runner, save and restore a real checkpoint and verify format, runtime identity, tick, hashes, and fork independence. Synthetic payloads do not count. |

For the offline journal row, run from the repository root:

```sh
git rev-parse HEAD
cd genesis
python3 -B -m unittest -v test_checkpoint_journal.Tests.test_p0_operator_cycle_forks_changes_and_restores_exact_snapshot
python3 -B -m unittest -v test_checkpoint_journal
```

If the named test is absent, that checkout lacks the P0 lifecycle test; mark the row not run. A checkout that passes only the offline rows is not a working GenesisGIT instance or a release candidate.
