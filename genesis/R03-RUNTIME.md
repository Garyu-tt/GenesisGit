# Genesis Git R03: Genome & Runtime

Genesis Git owns the user-facing workflow: genome repositories and lineage, the Adamantium editor, runtime instance inventory, match setup, telemetry, checkpoint history, training and skill review. Neural execution belongs to separately authorized GENESIS runners; Rails must not execute arbitrary repository scripts on the brain host.

## Implemented slice

- Project home links to the read-only `/-/genome` page.
- Existing project read-code authorization, exact commit SHA or current default branch, branch/tag ancestry checks for explicit historical commits, fixed graph path and 256 KiB regular-text limit.
- Browser entrypoint consumes the original Adamantium projection through R02; its initial preview is a list of regions and typed links, not the full editor canvas.
- Runtime match controller with project access callbacks, immutable genome commit, named environment and participants, revision-checked lifecycle commands, runner acknowledgements, checkpoint digest and monotonic telemetry. This is an in-memory library, not a server.
- The runtime section intentionally reports runner disconnected until a real service is connected. No fake live telemetry or launch action is exposed.

## Verified locally

Node 22.16.0: 13/13 runtime-control tests passed. Git blob hashes of the tested files match the repository:
- runtime-control.mjs: d33d3fff881ac639b8e182aca3e1b01782969bda
- runtime-control.test.mjs: 3284fd92dd757234f1428446f941c15f1a5581b0

Ruby 3.3.8 syntax check passed for genomes_controller.rb (blob 5fbe56f44cfadeca4ca7ab34c3c3d70fa68205ef).
Node syntax check passed for page index.js (blob b88becf3d220868e18ccc12a63c6e26776c674b2).
Five Rails controller specs were added but not executed. No full Rails, HAML, webpack, Gitaly, browser, or real runner integration test yet. R02 previously recorded 16/16 separate tests.

## Runtime production gates

Persistent command/state journal with transactional revision checks, idempotency across restart, leases and reconciliation; authorize exact runner identity per match, environment and participant ownership, resource admission and isolated WISP instance selection; authenticate runner telemetry; no deployment from untrusted repository code. A match involving several genome versions will require per-participant immutable genome/checkpoint references; R03 assumes a common genome commit. Integrate with existing WISP Factory and consistent distributed checkpoints. Define emergency stop semantics including motor release and independently verifiable stop.

## Product surface reduction

Keep repository storage, projects, authorization, commits, branches, forks, merge requests, CI, audit and dependency components. Promote Genome, Instances, Matches, Training, Checkpoints, Neural Diff and Runner Inventory in navigation. Review unrelated DevOps modules (package ecosystems, Kubernetes integration, deployment boards, security scanners, etc.) for hiding first; do not delete upstream code or disable security controls before dependency and regression audit. Preserve upstream license obligations. No upstream module removal in R03.
