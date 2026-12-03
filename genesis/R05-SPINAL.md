# R05 Spinal Gateway

The match control plane remains the lifecycle authority. A spinal gateway binds an authorized project/match/participant to a named digital body and the exact genome commit. The provider getMatch must read authoritative R04 match state. authorize must enforce per-body and per-participant ownership, not merely project membership.

## Protocol

- bind: exclusive body and participant reservation, bounded lease (100 ms to 60 s).
- sensory: ordered screen/audio descriptors with capture timestamp, digest and byte count. The trusted body adapter must actually verify and deliver the referenced payload; this module validates metadata only.
- motor: generic numeric keyboard usage, relative mouse movement, mouse buttons and wheel, tied to the latest observation sequence. One pending command per body; no game-specific action policy.
- acknowledge: exact sequence and authorized body; negative receipt revokes the lease.
- stop/reconcile: disable new actions, request release of all held effectors, keep reservation until release is confirmed. Pause/stop or lease expiry must invoke reconcile. Resumption requires a new binding.
- read: snapshot for future match dashboard.

All callbacks are trusted synchronous interfaces, not an external network API. A transport exception leaves the motor command pending. The gateway must not silently retry ambiguous motor delivery. Body-side release must fence the lease, cancel queued old commands, and confirm actual key/button release before returning true.

## Verified

14/14 regression cases executed in an isolated JavaScript environment with mock providers, using the same functions subsequently written to GitHub. Both pushed source files were read back and matched the submitted text exactly.
- spinal-gateway.mjs blob e2e1dd64761c4bec9fb2d980c2c842e16e7fc8b7
- spinal-gateway.test.mjs blob fdaff07953a0b093fa19aaee60bed4d6194dec35

The Node test wrapper was committed but not separately executed with Node's runner. No Windows input, hardware, real frame bytes, real GENESIS brain or actual match execution was tested.

## Production gates

Implement durable globally unique lease/fencing identity, persistent reservations, bounded queues and history, authenticated asynchronous transport, independent body-side deadman timer, monotonic clocks, body-side release confirmation and cancellation on controller loss. Reconcile automatically on match state changes and expire leases even without further traffic; this prototype only checks on explicit calls and has no timer. Connect the R04 store and real runner identity through trusted adapters and validate resource/VM ownership. Define HID usage allowlist per virtual device. Ensure independent out-of-band emergency stop. Test latency, disconnects, stale frames, queued action fencing, restart and pause/resume against a dedicated test VM before enabling actual keyboard/mouse actions.

Keep sensor payloads and private learned state out of public Git history; store separately with access control. The match dashboard may show lease state, pending sequence, last receipt, release status and telemetry only after trusted live connections exist.
