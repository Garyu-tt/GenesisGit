# R&D: WISP integration and Experiment Lab

Status: proposed, implementation pending.

## Objective
GenesisGit (GitLab fork) is a genome repository and simulation control environment. Integrate WISP for procedural spatial visualization and isolated experiments on synthetic neural graphs. A repository represents a genome, a commit a version, and a branch/fork an independent experiment lineage. Avoid a rewrite of GitLab or importing all dependencies into its core.

## Phase 1 — Inventory and architecture selection
- [ ] Locate actual owner forks, WISP, GENESIS, Adamantium Node; pin versions and document APIs, licenses, boundaries.
- [ ] Evaluate [Voxel Tools](https://github.com/Zylann/godot_voxel), [OpenVDB/NanoVDB](https://github.com/AcademySoftwareFoundation/openvdb), [Neuroglancer](https://github.com/google/neuroglancer), [Cubiquity](https://github.com/DavidWilliams81/cubiquity). Select the minimum necessary subset; no mandatory integration of every fork.
- [ ] Compare native C++ backend, Godot backend, browser viewer; CPU-first generation, sparse storage, editability, thin fibers, blocky voxel LOD, determinism, maintenance and licensing.
- [ ] Benchmark on the same reproducible synthetic graph: RAM, VRAM, chunk generation and regeneration, local edits, frame rate. Record results and tradeoffs in an ADR. Do not promise billion-neuron rendering without measurements.

## Phase 2 — WISP procedural engine
- [ ] Preserve graph, spatial coordinates, generation rules, generator version and seed; no complete prebuilt 3D model.
- [ ] Prototype programmable brushes for cell body, segment, branching, bundle and volume; lazy chunk generation, bounded cache, LOD and deterministic reconstruction.
- [ ] Evaluate Adamantium Node for visual rule authoring. Keep neural brushes as a plugin rather than hardcoding into WISP.
- [ ] Stable spatial object IDs and voxel/segment-to-graph mapping; geometry-only edits must not silently mutate the computational graph.
- [ ] Integrate viewer/editor in GenesisGit repository UI, bound to selected commit, branch and GENESIS run. Provide run controls and monitoring; separate rendering, simulation and Git history.

## Phase 3 — Experiment Lab
- [ ] Branch from immutable baseline commit and checkpoint; isolate runtime state, graph edits and output, preferably copy-on-write. Baseline and active instances remain untouched.
- [ ] Synthetic test graphs: reversible node/link disablement, removal, weight changes and module fault injection. WISP brushes produce explicit graph patches with preview, confirmation and audit log.
- [ ] Independent start/stop, replay, compare, rollback and discard. No automatic merge into baseline.
- [ ] Record baseline SHA, seed, generator version, graph diff, checkpoint, stimuli and measurements. Compare baseline and experiment with identical inputs: connectivity, activity, output, test-task performance, recovery and resources. Display spatial diff and timeline.
- [ ] Initial experiments restricted to non-biological synthetic fixtures without presumed subjective experience, not living organoids or active autonomous entities. Isolate external interfaces, enforce resource limits and emergency stop.
- [ ] Store large checkpoints and voxel caches outside Git; commit manifests, checksums, rules and graph patches. Validate atomicity, access control, state isolation.

## Acceptance
1. Measured ADR and pinned dependencies.
2. One synthetic genome visualized without prebuilding a complete mesh; deterministic regeneration.
3. UI creates an experiment branch, selects a graph region via WISP brush, previews/applies a patch, runs independently and displays comparison against baseline.
4. Tests establish immutable baseline and runtime, replay, rollback, resource limits and no experimental writes to original state.
5. Document demo and limitations. No untested performance claims.

Order: inventory + ADR + small PoC, then UI/runtime isolation, then Experiment Lab. Names of APIs and storage approach are proposals, to be verified against actual source. No changes to legacy upstream beyond required integration.

## Architecture transition — eventual Mojum integration (owner requirement)
This is a target architecture change, not a standalone GenesisGit visualization feature. GenesisGit is the initial validation environment; reusable components must subsequently integrate into Mojum 2.0.
- [ ] Inspect Mojum 2.0 Core, GENESIS plugin and Universal Graph IR contracts; record gaps and migration prerequisites in a cross-project ADR. Do not assume proposed interfaces already exist.
- [ ] Keep WISP procedural engine, graph patching, snapshot/branch orchestration and comparison behind versioned reusable interfaces. GenesisGit/GitLab UI and repository transport are adapters, not dependencies of the simulation or WISP core.
- [ ] Separate canonical genome/graph, geometry rules, runtime state/checkpoints and visualization cache. GENESIS owns simulation state; WISP materializes the spatial representation. Explicit transactional mutation and snapshot contracts, stable IDs and versioned manifests.
- [ ] Test portable Mojum plugins/adapters and round-trip of graph + state + experiment manifests; reuse existing contracts rather than duplicate runtimes or editors.
- [ ] Stage: GenesisGit PoC, approved shared contracts and measured ADR, Mojum v2 plugin integration after migration prerequisites, parity and rollback. Respect current Mojum migration freeze; do not modify legacy or merge new features prematurely.

## Genome storage and deduplicated brain instances (owner requirement)
- [ ] Investigate content-addressed immutable chunk storage, persistent graph structures, copy-on-write checkpoints, compressed delta chains and bounded compaction. Git tracks manifests and graph/rule revisions; bulk data resides in a separate object store. Do not store massive opaque checkpoints as ordinary Git blobs.
- [ ] Share only identical immutable graph/state chunks across instances. Each individual instance owns its writable state, learned changes, PRNG state, pending events, simulation clock and memory. No shared mutable experience.
- [ ] Generate reproducible geometry lazily from versioned rules and seeds; discard cache safely. Procedurally regenerate computational topology only when exact equivalence to the canonical graph is demonstrated; preserve measured or non-reconstructible data losslessly.
- [ ] Store baseline hash, chunk manifest, encoding/version, delta ancestry and integrity checks. Atomic snapshot/restore, GC respecting all live refs, corruption detection and recovery, bounded delta replay.
- [ ] Compare full-copy vs dedup vs delta storage for 1, 10, 100 synthetic instances with varying divergence. Report physical bytes, logical bytes, metadata overhead, restore latency, CPU/RAM, incremental checkpoint cost and compaction. Measure independent active-state memory separately. No assumed constant storage savings for independently learning brains.
- [ ] Acceptance: independent restore and deterministic replay under the declared runtime guarantees; original instance unchanged by fork mutations; no lost learned data after compaction/GC; reproducible measured savings for related instances; portable manifest/adapter contracts for future Mojum integration.
