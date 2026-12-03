# R06: sensory encoders

The retina and cochlea modules are pure streaming RGB and PCM encoders with no Windows capture, network service or GPU dependency.

Retina input: RGB8 packed width × height × 3, strictly increasing sequence and timestamp (ms), normalized gaze. Output: foveated sample coordinates, luminance proxy for rods, opponent color values, spatial ON/OFF and temporal ON/OFF. These are analog features, not biological spike trains. A gaze/size change clears temporal comparison; output excludes off-screen sample centers. The layout is a sparse approximate sampling model, not a reconstruction of actual retinal cell counts or retinal anatomy. Sampling and temporal behavior require calibration and anti-aliasing validation before production.

Cochlea input: normalized interleaved Float32 PCM, fixed sample rate and channel count, sequence and sample offset. Output: log-spaced frequency bands, per-channel RMS and normalized level difference. Filter state is continuous between adjacent frames. Explicit discontinuities reset it. This is a filter-bank approximation, not a full auditory system or binaural localization model.

## Integration boundary

Capture actual pixels in the authorized interactive Windows session, not Session 0. Capture system output via WASAPI loopback using the selected render endpoint; preserve timestamps, audio sample offsets, formats and source identity. The Windows capture provider must be authenticated and bound to the active match/body lease. Verify payload digest and size before decoding. Use bounded queues, explicit dropped-frame and audio-gap notifications, and separate screen/audio sequence domains when updating the gateway. Do not feed captions, OCR, object labels or game-specific semantics as if they were sensory measurements. Convert features to neural input using an independently reviewed GENESIS adapter. Motor release and match fencing remain mandatory; RDP operator sessions may change available capture endpoints and require explicit handoff.

## Verification

11 retina and 10 cochlea cases executed successfully with synthetic frames/tones in an isolated JavaScript environment. The exact module and test source text was read back from GitHub after publication. The committed wrappers have not separately run under Node.js CI.

- retina.mjs: 9c4cbdaeaa432117c6fce4cc1497efc69e256aea
- retina.test.mjs: e9f0b47911c4855432e6fccd454180dcd4e2b8d9
- cochlea.mjs: 024b11926717f1bd8b26cbe478726ecfbc4d415f
- cochlea.test.mjs: ff2c8ced866fa67983c8ad3a8c4d9da24de6cf56

No live Windows capture, actual brain input, GPU driver changes, tunnel deployment or backup replication was performed by this revision. The two encoders are not calibrated from Colab results.
