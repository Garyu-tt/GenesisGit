# P0: accept the read-only Genome page in GitLab

Run this only on an already authorized disposable GitLab development instance built from the candidate commit. Do not use live user projects. Read the exact Ruby, Node and Yarn versions from .ruby-version and .tool-versions; confirm PostgreSQL, Redis, Gitaly, Rails and Workhorse work before recording a browser result. Record the candidate SHA, browser, outcomes and any failed prerequisite. Never record credentials, cookies or private graph data.

1. Run `bundle exec rspec spec/controllers/projects/genomes_controller_spec.rb`; preserve the exit status. The standalone Node job imports the real page entry with a DOM stub to check ready, rejected, and missing-panel states. It does not run this suite, compile the Rails frontend, or prove actual browser access.
2. In a private test project, commit a copy of `genesis/p0-browser-smoke-graph.json` as `connectome/graph.json`. Record its full commit SHA. Change the JSON revision to 2 in a second commit on the default branch. Leave both commits reachable.
3. As a developer on that project, open **Genesis: Genome & Runtime** on the project home. The preview must render graph ID `genesis-p0-smoke`, revision 2, two nodes and one wire. Leaving “Loading” on screen is a failure, not a pass.
4. In the same browser, open `/<namespace>/<project>/-/genome?commit=<first-full-sha>`. Expect revision 1 and HTTP 200 with `Cache-Control: no-store`. A floating ref such as `?commit=main` must return 404. In a separate browser profile signed in as a nonmember, retry that same pinned URL: expect 404 and no graph data in the response.
5. After an authorized restart of the disposable instance, reopen both versions as the developer and verify the same results. Keep the offline checkpoint tests separate: Git commit persistence does not prove a brain runtime checkpoint works.

This area is a read-only graph preview. A pass does not prove an editor, runtime connection, branding, real snapshot storage, or deployment to a live host.

Optional browser-only rehearsal: run `python3 genesis/genome_chromium_smoke.py <path-to-chromium>` with an installed Chromium-compatible browser. It serves only the synthetic fixture and tracked JS modules on loopback, uses a fresh profile for each case, and does not verify Rails, authorization, or deployment.
