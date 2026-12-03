# GENESIS Academy R01

Moodle is the educational subsystem of GenesisGit. Keep GitLab and Moodle upstream cores unchanged. Run Moodle independently, connect via a versioned bridge, and keep neural execution and plasticity in the student runtime. A student is not assumed to have full Mojum cognition.

## Module layout

- `bridge`: runtime/student interface and Moodle web-service adapter.
- `curriculum`: versioned competency graph and adaptable courses.
- `teacher`: LLM lesson generation and feedback, never writes answers into student brain.
- `assessment`: independent objective graders and unaided/tools/LLM-assisted exam modes.
- `checkpoints`: immutable brain snapshot references and evidence metadata, not neural data in LMS.
- `deployment`: isolated `mk-academy` LXC, supported Moodle LTS, PostgreSQL, cron, backup and restore.

Use a GPL-compatible Moodle `local_genesisacademy` plugin only if supported web-service functions are insufficient. Keep tokens out of Git; separate teacher, student and assessor permissions. Keep private student records out of public Git history.

## R01 curriculum

1. Baseline capability assessment and sensory/symbol grounding.
2. Language, reading/writing and simple instructions.
3. Mathematics and logic.
4. Digital motor skills: mouse, keyboard, screen.
5. Windows/Linux, files, applications.
6. LLM literacy: asking questions, clarifying, checking answers, applying information, delegation.
7. Information retrieval and Noosphere.
8. Programming and troubleshooting.
9. Digital safety and independent learning.

Use mastery-based progression and a DAG of prerequisites; skip proven skills. Report architecture blockers separately from learning failures. Human-specific subjects can be removed or adapted; add future modules without core changes.

## Proposed runtime boundary (v1)

Student ID is immutable. A runtime adapter receives a lesson/task, observes permitted environment and returns evidence; it never receives grading secrets. The independent assessor computes outcome. Event IDs are idempotent and all operations scoped to one student. Brain checkpoint references are optional until a real GenesisGit runtime integration is implemented.

## R01 acceptance

- Register a mock brain, enroll and fetch a lesson from real Moodle.
- Submit evidence, independently grade and persist a result; retry without duplicate records.
- Reject cross-student access and unauthorized tools.
- Run a resettable Windows exercise and an LLM literacy exercise with separate teacher and student roles.
- Record curriculum version, rubric, tool mode, outcome and immutable checkpoint reference.
- Measure retention and transfer on unseen tasks before claiming neural learning.

## Deployment proposal

4 vCPU, 8 GiB RAM, 100 GiB disk; external LLM inference and lab VM. No GPU for Moodle itself. Confirm resources and existing lab endpoint before deployment. This document is a design scaffold, not a deployed system.

Upstream: https://github.com/moodle/moodle
API: https://moodledev.io/docs/5.1/apis

## Local prototype verification

Run `cd genesis/academy && python -m unittest -v` (Python 3.13: 7/7 local tests passed). The Moodle REST adapter is tested against a mock, not a live Moodle installation. The local SQLite ledger persists exact-text assessment results with per-student partitioning, idempotency, and an optional SHA-256 checkpoint reference. This is not a public API: only a trusted scheduler may call it; authentication, course/brain identity binding, trusted lab evidence collection, actual checkpoint creation and resolution, Moodle grade synchronization, lesson retrieval and LLM integration are not implemented. Do not expose the database or assessment rubric to students. The experimental Moodle PR is https://github.com/Garyu-tt/moodle/pull/1. Its stable deployment port and PHP tests remain pending.
