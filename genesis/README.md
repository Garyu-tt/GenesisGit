# Genesis Git: genome workbench R01

A repository represents a genome. A repository fork creates a separate genome lineage; a branch represents an experimental genome revision. A WISP instance is a deployment of a pinned genome revision and a separately addressed acquired-state checkpoint. Forking a genome does not implicitly copy autobiographical memory, runtime identity, credentials or VM state.

## Components

- GitLab CE: projects, Git history, review, RBAC and pipelines.
- Adamantium Node: embedded graph workbench, Universal Graph IR projection and graph mutation proposals. Reuse its existing GENESIS palette, not a second canvas.
- GenesisPE: domain-specific genome editing, neurogenesis, tissue properties and validation, implemented as an optional provider behind Adamantium Node.
- GENESIS: compilation and neural execution, independent of Node-RED/GitLab.
- Genesis Git CAS: acquired state and checkpoints, separately authorized.
- WISP Factory: explicit provisioning after reviewed, validated deployment requests.

## Repository contract

`genome.json` identifies schema and genome configuration. `connectome/graph.json` contains canonical Mechanicus Universal Graph IR v1, not executable Node-RED flows. Layout metadata is separate. Graph nodes can represent regions and composites, not necessarily individual neurons. Genome paths are fixed initially; binaries and checkpoint objects are referenced by content digest.

## Integration phases

1. Read-only adapter for a pinned Git commit; preserve graph identity, typed ports, semantic edges and delayed feedback.
2. Embed Adamantium editor as a separately built, authenticated frontend inside a project-level Genome Editor tab. Use project authorization on the server for every read and write. No browser GitLab API tokens or cross-project editor state. Use an explicit trusted origin and scoped session if isolation requires an iframe.
3. Save validated graph mutations to a new Git commit with expected base SHA. Never treat canvas wires as permissions or executable flow imports. No deployment on save.
4. Generate structural graph diff and use Merge Requests; validate graph schema, biological constraints, resource budgets and acquired-state migration separately.
5. On explicit authorization, send a pinned reviewed revision to the isolated GENESIS compiler/runner; never execute arbitrary project code on the brain host.

## Source references

- Adamantium Node: https://github.com/Garyu-tt/adamantium-node/pull/1 (read-only Universal Graph IR projection).
- GENESIS region palette: https://github.com/Garyu-tt/adamantium-node/pull/17 (experimental).
- GenesisPE: https://github.com/Garyu-tt/GenesisPE (independent domain provider; experimental branches).
- No upstream branch or enterprise-only code is changed by this slice.

## R01 limitations

The adapter is an offline contract, not a mounted GitLab page. A real integration must pin reviewed upstream dependencies, use canonical validation and native compilation, and test project isolation, authorization, CSRF, revision conflicts and browser embedding. No live neurons, VM cloning, network service or training is provisioned by this change.
