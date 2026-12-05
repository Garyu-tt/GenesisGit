from hashlib import sha256
import json
from pathlib import Path
import tempfile
from types import SimpleNamespace
import unittest
from checkpoint_journal import CheckpointJournal

IDENTITY = 'a' * 64

def restore(p):
    return SimpleNamespace(**json.loads(p.read_text()))

def save(tick):
    return lambda p: p.write_text(json.dumps(dict(tick=tick, identity=IDENTITY)))

class Tests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.j = CheckpointJournal(self.tmp.name, IDENTITY)

    def test_restart_recovers_a_snapshot_written_by_another_process(self):
        import subprocess
        import sys

        writer = """
from pathlib import Path
import sys
from checkpoint_journal import CheckpointJournal

def save(path):
    path.write_bytes(b'persisted across an interpreter exit')

CheckpointJournal(Path(sys.argv[1]), sys.argv[2]).commit(12, save)
"""
        subprocess.run([sys.executable, '-B', '-c', writer, self.tmp.name, IDENTITY],
                       cwd=Path(__file__).resolve().parent, check=True, timeout=10)
        reopened = CheckpointJournal(self.tmp.name, IDENTITY)
        data = b'persisted across an interpreter exit'
        self.assertEqual(reopened.inspect_history(), (
            [dict(tick=12, identity=IDENTITY, sha256=sha256(data).hexdigest(),
                  size=len(data))], []))

        def load(path):
            self.assertEqual(path.read_bytes(), data)
            return SimpleNamespace(tick=12, identity=IDENTITY)

        self.assertEqual(reopened.recover_tick(12, load).tick, 12)

    def test_inspect_cli_lists_history_and_refuses_wrong_exact_tick(self):
        import subprocess
        import sys

        cli = Path(__file__).with_name('checkpoint_inspect.py')
        base = [sys.executable, '-B', str(cli), self.tmp.name, IDENTITY]

        def run(*arguments):
            return subprocess.run([*base, *arguments], check=False, capture_output=True,
                                  text=True, timeout=10)

        self.j.commit(10, save(10))
        damaged = self.j.commit(20, save(20))
        good = run('show', '10')
        self.assertEqual(good.returncode, 0, good.stderr)
        self.assertEqual(json.loads(good.stdout), {'checkpoint': self.j.inspect_tick(10)})
        damaged.write_bytes(b'truncated')
        listing = run('list')
        self.assertEqual(listing.returncode, 1)
        self.assertEqual(json.loads(listing.stdout),
                         {'verified': [self.j.inspect_tick(10)],
                          'rejected': [{'tick': 20, 'reason': 'ValueError'}]})
        self.assertEqual(listing.stderr, '')
        for missing in ('20', '30'):
            wanted = run('show', missing)
            self.assertEqual(wanted.returncode, 1)
            self.assertEqual(wanted.stdout, '')
            self.assertTrue(wanted.stderr.startswith('Checkpoint inspection failed: '))
            self.assertNotIn(self.tmp.name, wanted.stderr)

    def test_history_cli_continuation_includes_rejected_ticks(self):
        import subprocess
        import sys

        cli = Path(__file__).with_name('checkpoint_inspect.py')
        self.j.commit(10, save(10))
        self.j.commit(20, save(20)).write_bytes(b'damaged')
        self.j.commit(30, save(30))

        def listing(*args):
            return subprocess.run(
                [sys.executable, '-B', str(cli), str(self.j.root), IDENTITY,
                 'list', '--limit', '1', '--with-cursor', *args],
                check=False, capture_output=True, text=True, timeout=10,
            )

        newest = listing()
        self.assertEqual(newest.returncode, 0, newest.stderr)
        self.assertEqual(json.loads(newest.stdout)['next_before'], 30)
        damaged = listing('--before', '30')
        self.assertEqual(damaged.returncode, 1)
        damage = json.loads(damaged.stdout)
        self.assertEqual(damage, {'verified': [], 'rejected': [{'tick': 20, 'reason': 'ValueError'}],
                                  'next_before': 20})
        oldest = listing('--before', '20')
        self.assertEqual(oldest.returncode, 0, oldest.stderr)
        self.assertEqual(json.loads(oldest.stdout),
                         {'verified': [self.j.inspect_tick(10)], 'rejected': [], 'next_before': None})
        empty = listing('--before', '10')
        self.assertEqual(empty.returncode, 0, empty.stderr)
        self.assertEqual(json.loads(empty.stdout),
                         {'verified': [], 'rejected': [], 'next_before': None})

    def test_fork_tick_copies_exact_history_into_a_new_journal(self):
        root = Path(self.tmp.name)
        self.j = CheckpointJournal(root / 'source', IDENTITY)
        first = self.j.commit(10, save(10))
        self.j.commit(20, save(20))
        metadata = self.j.inspect_tick(10)
        fork = self.j.fork_tick(10, root / 'copy')
        self.assertEqual(fork.inspect_history(), ([metadata], []))
        self.assertNotEqual(first.stat().st_ino, (fork.root / first.name).stat().st_ino)
        fork.commit(30, save(30))
        self.assertEqual([r['tick'] for r in self.j.inspect_history()[0]], [20, 10])
        self.assertEqual([r['tick'] for r in fork.inspect_history()[0]], [30, 10])
        self.assertEqual(self.j.inspect_tick(10), metadata)
        with self.assertRaisesRegex(ValueError, 'outside the source journal'):
            self.j.fork_tick(10, self.j.root / 'nested')
        self.assertFalse((self.j.root / 'nested').exists())
        with self.assertRaises(FileExistsError):
            self.j.fork_tick(20, fork.root)
        self.assertEqual(fork.inspect_tick(10), metadata)

    def test_fork_tick_does_not_create_a_destination_on_source_failure(self):
        self.j = CheckpointJournal(Path(self.tmp.name) / 'source', IDENTITY)
        damaged = self.j.commit(10, save(10))
        damaged.write_bytes(b'damaged')
        destination = Path(self.tmp.name) / 'new-journal'
        with self.assertRaisesRegex(ValueError, 'payload mismatch'):
            self.j.fork_tick(10, destination)
        with self.assertRaises(FileNotFoundError):
            self.j.fork_tick(20, destination)
        self.assertFalse(destination.exists())

    def test_fork_cli_refuses_to_replace_an_existing_journal(self):
        import subprocess
        import sys

        cli = Path(__file__).with_name('checkpoint_fork.py')
        root = Path(self.tmp.name)
        source = CheckpointJournal(root / 'source', IDENTITY)
        target = CheckpointJournal(root / 'target', IDENTITY)
        source.commit(10, save(10))
        target.commit(20, save(20))
        target.commit(30, save(30))
        source_before = source.inspect_history()
        target_before = target.inspect_history()
        published = {p.name: p.read_bytes() for p in target.root.iterdir() if p.is_file()}

        result = subprocess.run(
            [sys.executable, '-B', str(cli), str(source.root), IDENTITY, '10',
             str(target.root)], check=False, capture_output=True, text=True, timeout=10)

        self.assertEqual(result.returncode, 1)
        self.assertEqual(result.stdout, '')
        self.assertEqual(result.stderr.strip(), 'Checkpoint fork failed: FileExistsError')
        self.assertEqual(source.inspect_history(), source_before)
        self.assertEqual(target.inspect_history(), target_before)
        self.assertEqual({p.name: p.read_bytes() for p in target.root.iterdir() if p.is_file()},
                         published)

    def test_fork_cli_copies_only_the_requested_tick(self):
        import subprocess
        import sys

        cli = Path(__file__).with_name('checkpoint_fork.py')
        root = Path(self.tmp.name)
        source, destination = root / 'source', root / 'destination'
        journal = CheckpointJournal(source, IDENTITY)
        journal.commit(10, save(10))
        journal.commit(20, save(20))
        metadata = journal.inspect_tick(10)

        def run(directory, tick):
            return subprocess.run(
                [sys.executable, '-B', str(cli), str(directory), IDENTITY, str(tick),
                 str(destination)], check=False, capture_output=True, text=True, timeout=10)

        for directory, tick in [(root / 'missing', 10), (source, 30)]:
            refusal = run(directory, tick)
            self.assertEqual(refusal.returncode, 1)
            self.assertEqual(refusal.stdout, '')
            self.assertTrue(refusal.stderr.startswith('Checkpoint fork failed: '))
            self.assertNotIn(str(root), refusal.stderr)
            self.assertFalse(directory == root / 'missing' and directory.exists())
            self.assertFalse(destination.exists())

        result = run(source, 10)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(json.loads(result.stdout), {'checkpoint': metadata})
        reopened = CheckpointJournal(destination, IDENTITY)
        self.assertEqual(reopened.inspect_history(), ([metadata], []))
        self.assertEqual(run(source, 20).returncode, 1)
        self.assertEqual(reopened.inspect_history(), ([metadata], []))
        self.assertEqual([m['tick'] for m in journal.inspect_history()[0]], [20, 10])


    def test_explicit_retry_after_manifest_rename_failure(self):
        import os
        from unittest.mock import patch

        self.j.commit(10, save(10))
        tick = 20
        marker = self.j.root / f'tick-{tick:016d}.json'
        orphan = marker.with_suffix('.npz')
        replace = os.replace

        def fail_manifest(source, destination):
            if destination == marker:
                raise OSError('synthetic interruption before manifest publish')
            return replace(source, destination)

        with patch('checkpoint_journal.os.replace', side_effect=fail_manifest):
            with self.assertRaisesRegex(OSError, 'synthetic interruption'):
                self.j.commit(tick, lambda p: p.write_bytes(b'old unpublished payload'))
        self.assertFalse(marker.exists())
        self.assertEqual(self.j.recover(restore)[0].tick, 10)
        with self.assertRaises(FileExistsError):
            self.j.commit(tick, save(tick))
        with self.assertRaisesRegex(ValueError, 'empty checkpoint'):
            self.j.commit(tick, lambda p: p.touch(), retry_unpublished=True)
        self.assertEqual(orphan.read_bytes(), b'old unpublished payload')
        self.assertFalse(marker.exists())

        self.j.commit(tick, save(tick), retry_unpublished=True)
        self.assertEqual(self.j.recover_tick(tick, restore).tick, tick)
        exact = self.j.inspect_tick(tick)
        with self.assertRaises(ValueError):
            self.j.commit(tick, save(tick), retry_unpublished=True)
        self.assertEqual(self.j.inspect_tick(tick), exact)

    def test_new_process_retries_checkpoint_after_writer_exits_before_marker(self):
        import subprocess
        import sys

        self.j.commit(10, save(10))
        worker = """
from pathlib import Path
import os
import sys
from checkpoint_journal import CheckpointJournal

root, identity = sys.argv[1:3]
if sys.argv[3] == 'interrupt':
    replace = os.replace
    def publish(src, dst):
        if Path(dst).name == 'tick-0000000000000020.json':
            os._exit(77)
        return replace(src, dst)
    os.replace = publish

def save(path):
    path.write_bytes(b'stateful payload across processes')

CheckpointJournal(root, identity).commit(20, save, retry_unpublished=sys.argv[3] == 'retry')
"""
        def run(action):
            return subprocess.run([sys.executable, '-B', '-c', worker,
                                   self.tmp.name, IDENTITY, action],
                                  cwd=Path(__file__).resolve().parent,
                                  check=False, capture_output=True, timeout=10)

        first = run('interrupt')
        self.assertEqual(first.returncode, 77, first.stderr)
        marker = self.j.root / 'tick-0000000000000020.json'
        payload = marker.with_suffix('.npz')
        data = b'stateful payload across processes'
        self.assertFalse(marker.exists())
        self.assertEqual(payload.read_bytes(), data)
        self.assertEqual(self.j.recover(restore)[0].tick, 10)
        self.assertTrue(list(self.j.root.glob('.staging-*')))

        retry = run('retry')
        self.assertEqual(retry.returncode, 0, retry.stderr)
        self.assertEqual(self.j.inspect_tick(20),
                         dict(tick=20, identity=IDENTITY, sha256=sha256(data).hexdigest(),
                              size=len(data)))
        self.assertEqual([r['tick'] for r in self.j.inspect_history()[0]], [20, 10])

    def test_latest(self):
        self.j.commit(10, save(10)); self.j.commit(20, save(20))
        r, rejected = self.j.recover(restore)
        self.assertEqual((r.tick, rejected), (20, []))

    def test_cloned_snapshot_has_independent_history(self):
        def state(tick, value):
            return lambda path: path.write_text(json.dumps(dict(
                tick=tick, identity=IDENTITY, value=value)), encoding='utf-8')

        root = Path(self.tmp.name)
        origin = CheckpointJournal(root / 'origin', IDENTITY)
        clone = CheckpointJournal(root / 'clone', IDENTITY)
        snapshot = origin.commit(10, state(10, 'original'))
        image = snapshot.read_bytes()
        digest = sha256(image).hexdigest()
        fork = clone.commit(10, lambda path: path.write_bytes(image))
        self.assertEqual(sha256(fork.read_bytes()).hexdigest(), digest)
        clone.commit(20, state(20, 'modified clone'))
        checked_origin, origin_rejected = origin.recover(restore)
        checked_clone, clone_rejected = clone.recover(restore)
        self.assertEqual((checked_origin.tick, checked_origin.value, origin_rejected),
                         (10, 'original', []))
        self.assertEqual((checked_clone.tick, checked_clone.value, clone_rejected),
                         (20, 'modified clone', []))
        self.assertEqual(sha256(snapshot.read_bytes()).hexdigest(), digest)
        self.assertEqual(sha256(fork.read_bytes()).hexdigest(), digest)

    def test_p0_operator_cycle_forks_changes_and_restores_exact_snapshot(self):
        import subprocess
        import sys

        directory = Path(__file__).resolve().parent
        root = Path(self.tmp.name)
        source, clone = root / 'source', root / 'clone'
        journal = CheckpointJournal(source, IDENTITY)
        first = journal.commit(10, save(10))

        def cli(script, path, *args, expected_status=0):
            completed = subprocess.run(
                [sys.executable, '-B', str(directory / script), str(path), IDENTITY, *args],
                capture_output=True, text=True, timeout=10,
            )
            self.assertEqual(completed.returncode, expected_status, completed.stderr)
            return json.loads(completed.stdout)

        original = cli('checkpoint_inspect.py', source, 'show', '10')['checkpoint']
        self.assertEqual(original['sha256'], sha256(first.read_bytes()).hexdigest())
        forked = cli('checkpoint_fork.py', source, '10', str(clone))
        self.assertEqual(forked, {'checkpoint': original})
        copied = cli('checkpoint_inspect.py', source, 'compare', '10', str(clone),
                     '--require-same')
        self.assertEqual(copied, {'left': original, 'right': original, 'same_payload': True})

        # Both branches may independently publish the same next tick with different bytes.
        def publish_value(path, value):
            content = json.dumps(dict(tick=20, identity=IDENTITY, value=value))
            CheckpointJournal(path, IDENTITY).commit(
                20, lambda payload: payload.write_text(content, encoding='utf-8')
            )

        publish_value(clone, 'clone-only')
        self.assertEqual(cli('checkpoint_inspect.py', source, 'list'),
                         {'verified': [original], 'rejected': []})
        publish_value(source, 'source-only')
        clone_head = cli('checkpoint_inspect.py', clone, 'show', '20')['checkpoint']
        source_head = cli('checkpoint_inspect.py', source, 'show', '20')['checkpoint']
        self.assertNotEqual(clone_head['sha256'], source_head['sha256'])
        diverged = cli('checkpoint_inspect.py', source, 'compare', '20', str(clone),
                       '--require-same', expected_status=3)
        self.assertEqual(diverged, {'left': source_head, 'right': clone_head, 'same_payload': False})
        self.assertEqual(cli('checkpoint_inspect.py', source, 'compare', '10', str(clone),
                             '--require-same'), copied)
        for path, latest in ((source, source_head), (clone, clone_head)):
            self.assertEqual(cli('checkpoint_inspect.py', path, 'list'),
                             {'verified': [latest, original], 'rejected': []})
            reopened = CheckpointJournal(path, IDENTITY)
            self.assertEqual(reopened.recover_tick(10, restore).tick, 10)
            self.assertEqual(reopened.inspect_tick(10), original)


    def test_exact_tick_is_historical_and_never_falls_back(self):
        first = self.j.commit(10, save(10))
        self.j.commit(20, save(20))
        self.assertEqual(self.j.recover_tick(10, restore).tick, 10)
        self.assertEqual(self.j.recover(restore)[0].tick, 20)
        save(30)(Path(self.tmp.name) / 'tick-0000000000000030.npz')
        with self.assertRaises(FileNotFoundError):
            self.j.recover_tick(30, restore)
        first.write_bytes(b'corrupt')
        with self.assertRaisesRegex(ValueError, 'payload mismatch'):
            self.j.recover_tick(10, lambda path: self.fail('corrupt payload reached restore'))
        self.assertEqual(self.j.recover(restore)[0].tick, 20)

    def test_exact_tick_rejects_invalid_tick_before_restore(self):
        for tick in (True, -1, 10**16, '10'):
            with self.subTest(tick=tick), self.assertRaisesRegex(ValueError, 'invalid tick'):
                self.j.recover_tick(tick, restore)

    def test_inspect_checks_actual_bytes_without_deserializing_runtime(self):
        payload = self.j.commit(10, lambda path: path.write_bytes(b'opaque bytes'))
        image = payload.read_bytes()
        expected = dict(tick=10, identity=IDENTITY, sha256=sha256(image).hexdigest(),
                        size=len(image))
        metadata = self.j.inspect_tick(10)
        self.assertEqual(metadata, expected)
        metadata['tick'] = 11
        self.assertEqual(self.j.inspect_tick(10), expected)
        self.assertEqual(payload.read_bytes(), image)
        with self.assertRaises(FileNotFoundError):
            self.j.inspect_tick(11)
        payload.write_bytes(b'other bytes!')
        with self.assertRaisesRegex(ValueError, 'payload mismatch'):
            self.j.inspect_tick(10)

    def test_history_returns_verified_entries_and_explicit_rejections(self):
        self.assertEqual(self.j.inspect_history(), ([], []))
        self.j.commit(10, save(10))
        corrupt = self.j.commit(20, save(20))
        self.j.commit(30, save(30))
        save(40)(Path(self.tmp.name) / 'tick-0000000000000040.npz')
        corrupt.write_bytes(b'corrupt')
        self.assertEqual(self.j.inspect_history(2),
                         ([self.j.inspect_tick(30)], [{'tick': 20, 'reason': 'ValueError'}]))
        self.assertEqual(self.j.inspect_history(3),
                         ([self.j.inspect_tick(30), self.j.inspect_tick(10)],
                          [{'tick': 20, 'reason': 'ValueError'}]))
        for limit in (True, 0, 33, '2'):
            with self.subTest(limit=limit), self.assertRaisesRegex(ValueError, 'history limit'):
                self.j.inspect_history(limit)

    def test_compare_cli_reports_identical_and_divergent_verified_snapshots(self):
        import subprocess
        import sys

        root = Path(self.tmp.name)
        source = CheckpointJournal(root / 'source', IDENTITY)
        source.commit(10, save(10))
        clone = source.fork_tick(10, root / 'clone')
        source.commit(20, lambda path: path.write_bytes(b'source branch'))
        changed = clone.commit(20, lambda path: path.write_bytes(b'cloned branch'))
        script = Path(__file__).with_name('checkpoint_inspect.py')

        def compare(tick, *flags):
            return subprocess.run(
                [sys.executable, '-B', str(script), str(source.root), IDENTITY,
                 'compare', str(tick), str(clone.root), *flags],
                capture_output=True, text=True, timeout=10,
            )

        for tick, expected in ((10, True), (20, False)):
            result = compare(tick)
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertEqual(json.loads(result.stdout), {
                'left': source.inspect_tick(tick), 'right': clone.inspect_tick(tick),
                'same_payload': expected,
            })
        for tick, expected_status in ((10, 0), (20, 3)):
            guarded = compare(tick, '--require-same')
            self.assertEqual(guarded.returncode, expected_status, guarded.stderr)
            self.assertEqual(guarded.stdout, compare(tick).stdout)
        changed.write_bytes(b'corrupt')
        guarded = compare(20, '--require-same')
        self.assertEqual(guarded.returncode, 1)
        self.assertEqual(guarded.stdout, '')
        for tick in (20, 30):
            result = compare(tick)
            self.assertEqual(result.returncode, 1)
            self.assertEqual(result.stdout, '')


    def test_manifest_size_must_be_an_integer_even_when_numerically_equal(self):
        self.j.commit(10, save(10))
        latest = self.j.commit(20, lambda path: path.write_bytes(b'x'))
        marker = latest.with_suffix('.json')
        self.assertEqual(self.j.inspect_tick(20)['size'], 1)
        record = json.loads(marker.read_text())
        for wrong_size in (True, 1.0, '1', 0, -1, self.j.max_bytes + 1):
            with self.subTest(size=wrong_size, kind=type(wrong_size).__name__):
                marker.write_text(json.dumps({**record, 'size': wrong_size}))
                with self.assertRaisesRegex(ValueError, 'invalid manifest size'):
                    self.j.recover_tick(20, lambda _: self.fail('bad size reached runtime load'))
                verified, rejected = self.j.inspect_history()
                self.assertEqual([entry['tick'] for entry in verified], [10])
                self.assertEqual(rejected, [{'tick': 20, 'reason': 'ValueError'}])
                runtime, rejected_restore = self.j.recover(restore)
                self.assertEqual(runtime.tick, 10)
                self.assertEqual(rejected_restore, [(marker.name, 'ValueError')])

    def test_history_cli_pages_below_an_exclusive_tick_without_hiding_damage(self):
        import subprocess
        import sys

        for tick in (10, 20, 40, 50, 60):
            self.j.commit(tick, save(tick))
        (Path(self.tmp.name) / 'tick-0000000000000050.npz').write_bytes(b'damaged')
        script = Path(__file__).with_name('checkpoint_inspect.py')

        def page(before):
            return subprocess.run(
                [sys.executable, '-B', str(script), self.tmp.name, IDENTITY,
                 'list', '--limit', '2', '--before', str(before)],
                capture_output=True, text=True, timeout=10,
            )

        middle = page(60)
        self.assertEqual(middle.returncode, 1)
        middle_body = json.loads(middle.stdout)
        self.assertEqual([record['tick'] for record in middle_body['verified']], [40])
        self.assertEqual(middle_body['rejected'], [{'tick': 50, 'reason': 'ValueError'}])
        oldest = page(40)
        self.assertEqual(oldest.returncode, 0, oldest.stderr)
        self.assertEqual([item['tick'] for item in json.loads(oldest.stdout)['verified']], [20, 10])
        self.assertEqual(json.loads(page(10).stdout), {'verified': [], 'rejected': []})
        for bad in (-1, 10**16, True):
            with self.assertRaises(ValueError):
                self.j.inspect_history(before=bad)


    def test_corrupt_fallback(self):
        self.j.commit(10, save(10)); p = self.j.commit(20, save(20))
        p.write_bytes(b'corrupt')
        r, rejected = self.j.recover(restore)
        self.assertEqual(r.tick, 10); self.assertEqual(len(rejected), 1)

    def test_uncommitted_payload_ignored(self):
        self.j.commit(10, save(10))
        save(20)(Path(self.tmp.name) / 'tick-0000000000000020.npz')
        self.assertEqual(self.j.recover(restore)[0].tick, 10)

    def test_stale_commit(self):
        self.j.commit(10, save(10))
        with self.assertRaises(ValueError): self.j.commit(9, save(9))
        with self.assertRaises(ValueError): self.j.commit(10, save(10))

    def test_wrong_identity(self):
        self.j.commit(10, save(10))
        with self.assertRaises(RuntimeError):
            CheckpointJournal(self.tmp.name, 'b' * 64).recover(restore)

    def test_runtime_mismatch(self):
        self.j.commit(10, save(10)); self.j.commit(20, save(21))
        self.assertEqual(self.j.recover(restore)[0].tick, 10)

    def test_cli_refuses_busy_journal_and_recovers_after_writer_unlocks(self):
        import subprocess
        import sys

        self.j.commit(10, save(10))
        root = Path(self.tmp.name)
        output_dir = tempfile.TemporaryDirectory()
        self.addCleanup(output_dir.cleanup)
        new_root = Path(output_dir.name) / 'fork'
        inspect = Path(__file__).with_name('checkpoint_inspect.py')
        fork = Path(__file__).with_name('checkpoint_fork.py')

        def run(cli, *args):
            return subprocess.run([sys.executable, '-B', str(cli), str(root), IDENTITY, *args],
                                  check=False, capture_output=True, text=True, timeout=10)

        with self.j.lock():
            for command, args in [(inspect, ('show', '10')), (fork, ('10', str(new_root)))]:
                blocked = run(command, *args)
                self.assertEqual(blocked.returncode, 1)
                self.assertEqual(blocked.stdout, '')
                self.assertIn('BlockingIOError', blocked.stderr)
            self.assertFalse(new_root.exists())

        inspected = run(inspect, 'show', '10')
        self.assertEqual(inspected.returncode, 0, inspected.stderr)
        output = run(fork, '10', str(new_root))
        self.assertEqual(output.returncode, 0, output.stderr)
        self.assertEqual(json.loads(output.stdout), json.loads(inspected.stdout))
        self.assertEqual(CheckpointJournal(new_root, IDENTITY).inspect_tick(10),
                         self.j.inspect_tick(10))

    def test_writer_lock(self):
        with self.j.lock():
            with self.assertRaises(BlockingIOError): self.j.commit(10, save(10))

    def test_failed_save(self):
        self.j.commit(10, save(10))
        def fail(p):
            p.write_bytes(b'partial'); raise OSError('disk failure')
        with self.assertRaises(OSError): self.j.commit(20, fail)
        self.assertEqual(self.j.recover(restore)[0].tick, 10)

    def test_size_cap(self):
        j = CheckpointJournal(self.tmp.name, IDENTITY, max_bytes=8)
        with self.assertRaises(ValueError): j.commit(10, save(10))
        self.assertEqual(j.entries(), [])

if __name__ == '__main__': unittest.main()
