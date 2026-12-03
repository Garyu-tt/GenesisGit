# R10: integration and recovery acceptance

## Sensorimotor loop

At GenesisGit head 72a31c289e42fcc3c4e9144eb0469d40d1b09b43, the eight original modules were fetched and their Git blob identifiers checked against the R05-R09 published sources. Their exported functions were evaluated together in isolated JavaScript (not Node's runner). Synthetic RGB pixels and stereo PCM were sent through the real retina, cochlea, sensory ingress, neural-input encoder, causal timeline, motor decoder, motor bridge and spinal gateway. The test uses a deliberately fixed fixture relay rather than GENESIS learning, a mock body and a noncryptographic test digest. Results:

- 4 initial spikes across both modalities; 10 total spikes.
- 2 motor commands, key press and release; body acknowledgements verified.
- Mock body darkens its image on press; later visual activity falls to zero.
- Global last observation 7; timeline watermark 80 ms.
- Pause with uncertain release retains reservation, then confirmed release clears it.
- Final lease released; no unexpected sensory faults.

The Node integration wrapper sensorimotor-loop.test.mjs has been committed with actual Node SHA-256, but that exact wrapper has not yet been executed. Earlier full-stack Node tests are still outstanding. No live Windows or native brain execution is claimed.

## Local recovery

Re-ran the existing R04 Node suite with Node 22.16.0: 25/25 PASS. The local six source/test Git blob hashes match the published R04 hashes, including runtime-control, runtime-store, neuroprofile and their test modules.

Re-ran the separate local Python WISP R04-R10/BrainGit R11 reference bundle: 106/106 PASS. Re-ran the runtime SQLite backup utility tests: 4/4 PASS. These Python prototypes are separate local artifacts, not included in this GitLab fork.

An additional local recovery experiment trained the reference controller through 12 synthetic observations/actions, committed its learned state to BrainGit, abruptly terminated a subprocess (exit 73) during an uncommitted SQLite mutation, reopened the repository and verified the committed objects. Restored all 12 samples, identical semantic graph and instance UUID, with no pending motor action. A fresh observation was required before acting. The reference controller then recorded sample 13 and committed it as a descendant of the original checkpoint. This tests process-crash recovery on a small offline model, not physical power-cut durability or a distributed GENESIS checkpoint.

## Outstanding acceptance gates

Native GENESIS input/output adapter and actual learned plasticity in the integrated loop; real Windows capture and authorized body input with independent release watchdog; durable distributed checkpoints and off-host replication over the still undeployed WireGuard tunnel; full GitLab build and authenticated dashboard. Do not equate synthetic loop success with cognition, skill acquisition, live deployment or a functioning 10-billion-neuron brain. No remote host or GPU changes in R10.
