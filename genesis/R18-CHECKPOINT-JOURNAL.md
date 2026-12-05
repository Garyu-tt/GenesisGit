# R18: Linux checkpoint journal

A trusted private local directory stores immutable tick-addressed payloads. SHA-256, byte length, runtime identity and tick are checked before accepting a restore. Publication uses a data-first, manifest-last sequence with file and directory fsync. Recovery skips uncommitted payloads and corrupt published checkpoints. A nonblocking Linux flock serializes journal operations, not the lifetime of the runtime. An external supervisor must own the single runtime instance, pause at a tick boundary for save, and pass a fresh restore callback. The default 16 MiB limit is an experimental bound. This is not a security boundary against an attacker with write access to the private directory.

R17 integration: construct CheckpointJournal(directory, brain.identity); call commit(brain.tick, brain.save_full); restore callback must construct Plastic(), call load_full(path), and return the instance. Retain the rejected marker list and use a new journal directory when resuming from an older checkpoint after corruption; never overwrite existing history or silently skip tick numbers. No automatic pruning or network replication is provided.

The Linux journal suite uses synthetic payloads; the .npz extension denotes the expected runtime payload convention, not a test of NumPy deserialization. Real R17 integration, long-duration paced stability, physical power loss and backup replication are not verified by these tests. Windows was not modified. No service is enabled by this change.

For explicit historical restore, use recover_tick(tick, restore). It checks the same manifest and payload as recovery, but never substitutes a different tick if the requested snapshot is missing or corrupt.

### Inspect offline from the shell

Run `python3 genesis/checkpoint_inspect.py <directory> <expected-identity> list --limit 10` to list verified metadata and rejected ticks; use `show <tick>` in place of `list --limit 10` to verify one exact tick. The directory must already exist and be trusted. The command uses the journal lock (it may create an empty lock file) and reads payload bytes for checksums; it does not run or deserialize them. Exit 1 means verification failed or the list contains rejected ticks, whose metadata is returned alongside verified entries; exit 2 means invalid CLI syntax. This is not a hosted API or a recovery command.

To inspect the next older page, add `--before <tick>` to `list`. Use the smallest tick from both `verified` and `rejected` on the previous page. The cursor is exclusive and the same limit applies to published markers, including damaged entries. An empty page means no older published marker was found.

For a resumable listing, add `--with-cursor` to `list`. When `next_before`
is a number, use it as the next `--before` and keep `--with-cursor`. When it
is `null`, stop. Keep and report any rejected entries, even when a page has no
verified checkpoints. A page can still return exit 1 and a valid continuation;
a failure without a JSON page supplies no continuation. Each page locks the
journal separately, so this is not a snapshot of the whole history.

```sh
python3 genesis/checkpoint_inspect.py <directory> <expected-identity> list --limit 10 --with-cursor
# For example, if the first response has next_before: 120:
python3 genesis/checkpoint_inspect.py <directory> <expected-identity> list --limit 10 --with-cursor --before 120
```

### Compare two offline checkpoints

Run `python3 genesis/checkpoint_inspect.py <source> <identity> compare <tick> <comparison-directory>` to verify exactly the same published tick in two private journals. Exit 0 means both snapshots verified; the JSON `same_payload` field distinguishes identical bytes from distinct branch state. Exit 1 means at least one snapshot did not verify; there is no comparison or fallback. The command reads metadata and hashes, not runtime state, and does not hold both journal locks at once.

Add `--require-same` when the comparison is a copy-verification gate. Exit 0
then requires identical verified payloads. Two verified but different
snapshots still emit comparison JSON, with exit 3; failed verification still
exits 1 with no comparison JSON.

### Fork a verified checkpoint locally

For an explicitly chosen tick, `origin.fork_tick(tick, new_directory)` copies only that checkpoint and returns an independent journal with the same runtime identity and size cap. It verifies the source first and checks the copied bytes again before publication. The destination must be outside the source journal and must not already exist; its parent must exist and, like the source, be trusted and private. A failure after creating the destination can leave an empty uncommitted journal directory; do not reuse it for a retry. Forking does not load the runtime, provision infrastructure, copy credentials, or implicitly fork other history.

Run `python3 genesis/checkpoint_fork.py <source> <expected-identity> <tick> <new-directory>` to copy one verified tick without launching the runtime. Success prints JSON metadata from the new journal. Exit 1 means the fork or its verification failed; exit 2 means invalid CLI syntax. The command never overwrites a directory and never substitutes a different tick.

When an interruption leaves a payload without its publish marker, a trusted local writer can retry that exact newer tick with `commit(tick, save, retry_unpublished=True)`. This is opt-in. The old orphan is not replaced until the newly staged payload passes validation and is flushed. A published tick is never overwritten, and an unsuccessful save does not publish a new marker.

### After a writer exits before publication

1. Stop automatic runtime restart and establish that the journal has no
   active writer before making a recovery decision. A busy journal lock
   is not evidence of a corrupt checkpoint; do not bypass it.
2. Run `checkpoint_inspect.py ... list` and record the last verified tick.
   An orphan payload and private staging directories have no publish
   marker and will not appear in the list. Do not promote them by hand.
3. If the exact desired marker is published but fails verification,
   preserve it and fork a verified older tick into a new private
   directory. Do not use the retry flag to alter published history.
   Only a trusted writer that can regenerate the same newer tick may
   use `retry_unpublished=True` for an interrupted publication.
4. Re-inspect the exact tick after the retry. If recovery has fallen back
   to an older checkpoint, resume in a new journal rather than
   overwriting history in the old directory.

Reproduce the process-exit check from the repository root on Linux:

```sh
cd genesis
python3 -B -m unittest -v test_checkpoint_journal.Tests.test_new_process_retries_checkpoint_after_writer_exits_before_marker
```

This uses disposable synthetic data. It is not a physical power-loss test
and does not boot the runtime or validate Rails, backup storage, or deployment.
