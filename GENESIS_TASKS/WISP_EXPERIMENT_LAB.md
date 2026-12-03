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
