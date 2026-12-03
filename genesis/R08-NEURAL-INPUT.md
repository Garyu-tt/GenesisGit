# R08: neural input encoding and causal timeline

A configured genome mapping binds a visual receptor feature or auditory band feature to a unique numeric input address. These addresses are supplied by the caller and must be validated against a pinned genome, not invented as real WISP addresses. Signed opponent-color and stereo difference features can be separated into positive and negative channels. A bounded rate encoder integrates the previous measured feature over the next observed interval with deterministic fractional phase. The first sample only primes state; gaps, dropped frames and sensor resets discard unobserved history. No simulated clock acceleration or future sensory history is generated.

The event-time timeline merges independently sampled vision and audio windows. It releases events in chronological order only up to the minimum completed window across configured modalities. A stalled stream prevents unsafe advancement; bounded pending events produce backpressure rather than silent data loss. Timestamps must share a small monotonic session-relative millisecond clock. The composition uses the existing ingress fault latch. The receiver must accept a complete timeline batch atomically, or terminate/fence the lease after a failure; this in-memory prototype cannot retry ambiguous delivery. It is not a native GENESIS protocol implementation.

## Verification

- 14/14 neural-input cases passed in isolated JavaScript.
- 8/8 neural-timeline cases passed in isolated JavaScript.
- Both modules and their test wrappers were read back from GitHub and matched the submitted text.
- The full-stack Node integration test was added, but not run in this session. Earlier R07 full-stack Node tests remain unexecuted in this session.

## Limits

Default 120 Hz maximum per mapped channel and 100 ms maximum gap are provisional engineering parameters, not measured Colab results. Up to 512 distinct mappings; up to 200 Hz maximum and 250 ms maximum gap. This is a deterministic encoder, not a reconstruction of biological spiking retina or auditory nerve. No visual recognition policy, native GENESIS address validation, real Windows capture, actual brain excitation, GPU configuration, WireGuard installation or backup replication was performed. Keep the existing driver work on Windows independent. Live validation, calibrated parameters, asynchronous transport, durable state/lease fencing and independent motor shutdown remain required.
