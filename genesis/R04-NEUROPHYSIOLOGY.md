# R04: durable match control and empirical neurophysiology

## Runtime

The optional SQLite store uses WAL, synchronous FULL and atomic compare-and-swap on the entire previous row. Pending intent is committed before dispatch. A controller restart preserves uncertain delivery; it does not automatically retry. The trusted runner must reconcile command identity and report actual state. No dispatch occurs if the intent cannot be persisted.

This is a local library, not a connected runtime service. No persistent runner lease, multi-host failover, durable audit history, authenticated transport or resource admission yet. Node 22.16.0 reports node:sqlite as experimental. A production database adapter can replace it.

## Colab measurement handoff

The Colab analysis may export a small JSON file conforming to genesis.neuroprofile/1. Keep raw recordings outside Git and preserve source dataset identity, SHA-256 digest and license, acquisition modality and preparation, sampling frequency, analysis code/recipe digest and method, region, sample count, metric units and uncertainty bounds. Explain the estimator and type of bounds in the method. The validator checks structure and units, not scientific validity, license entitlement or digest authenticity; verify those at ingestion.

Supported initial observations: spike rate (Hz), inter-spike interval (ms), oscillation frequency (Hz), burst duration (ms), signal correlation (dimensionless). EEG/ECoG observations cannot be reclassified as directly measured single-unit spikes. An oscillation band cannot exceed the acquisition Nyquist bound. Simulation profiles are explicitly distinct from empirical recordings.

Use the validated measurements as candidate calibration targets, not learned memories or a human connectome. Fit model parameters in an isolated genome branch, record the objective and held-out comparisons, test dynamics and stability, then review the proposed changes before adopting the profile. Cultured tissue / organoid data are not a complete adult human brain model.

No real Colab results have been imported in R04. Test data are synthetic.

## Digital embodiment

GENESIS receives visual and auditory signals via sensory encoding. Spinal mediates motor intents, keyboard/mouse actions, acknowledgement and sensory feedback; keyboard/mouse are effectors rather than the spinal cord itself. No hardcoded Minecraft navigation or skill policy. Start with a bounded isolated virtual environment, test sensor timing, motor release and emergency stop, then acquire action/consequence associations. Do not equate such behaviour with human cognition or consciousness.

## Verification

Node 22.16.0: 25/25 tests passed (13 existing runtime, 5 storage, 7 neuroprofile). Local source Git blob hashes checked against the pushed files:
- runtime-control.mjs f50ce31fa8a456f5d096c0d677da1ed896b17884
- runtime-store.mjs d66ffbb0b7a7d502e6c836e75d8e362264d3831c
- runtime-store.test.mjs fd3cb48652d6ff543c7a87bdb7537fa704cf44f4
- neuroprofile.mjs 7a44e6ec9f1776ecb1d3163a99cee3889edabb9a
- neuroprofile.test.mjs 498de9feff5f902cb777f99ca62e6d2d773f206a

No live runner, Windows changes, Colab access or full GitLab build in this revision.
