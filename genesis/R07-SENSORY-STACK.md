# R07: sensory stack

The Node.js composition module connects the actual R05 Spinal Gateway and R06 retina/cochlea encoders through a single sensory ingress per fresh body lease. The ingress checks packet shape, payload size, SHA-256, monotonic global sequence, separate per-modality sequences and capture-time ordering. Audio payloads are normalized little-endian Float32 PCM; the sample rate and channel count are set once when constructing the cochlea. Screen payloads are packed RGB8. The trusted body producer must multiplex frames in nondecreasing capture time and declare audio discontinuities explicitly. No captions, OCR or game-specific input labels are introduced.

The trusted gateway accepts the descriptor before encoding. The resulting feature envelope retains participant, lease, timestamps and source digest. A downstream encoder or delivery failure latches the ingress and requests fault handling. The integration must revoke/fence the lease and independently release motor inputs on faults; the callback is only a request, not proof of actual motor release. A restart requires a fresh lease, not reuse of encoder sequence counters. No untrusted network endpoint is exposed.

## Verification

10/10 ingress regression cases executed successfully in isolated JavaScript with mock gateway, encoders and a noncryptographic test digest. The production composition uses Node crypto SHA-256, not the mock digest.

Four additional Node integration tests were committed, covering the real encoders and Spinal Gateway with synthetic pixels/tones, SHA-256 tampering, fault-triggered mock body release, and paused matches. They have not yet been executed in this session. The source and test files were read back from GitHub and matched the submitted text.

## Remaining work

- Actual authenticated Windows capture and audio loopback; separate interactive session from operator RDP.
- Native GENESIS neural input mapping and calibration; these feature vectors are not spike trains.
- Bounded asynchronous transport, independent motor deadman, durable lease fencing and delivery acknowledgement. Do not equate synchronous callbacks with physical delivery.
- Live end-to-end testing and GitLab match dashboard integration.
- WireGuard site-to-site and off-host checkpoint replication remain undeployed. No concurrent GPU/driver work was touched.
