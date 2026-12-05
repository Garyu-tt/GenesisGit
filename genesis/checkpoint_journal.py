"""Linux single-writer checkpoint journal for a trusted local runtime."""
import contextlib
import fcntl
import hashlib
from itertools import islice
import json
import os
from pathlib import Path
import re
import shutil
import tempfile


class CheckpointJournal:
    def __init__(self, directory, identity, max_bytes=16 * 1024 * 1024):
        if not re.fullmatch(r'[0-9a-f]{64}', identity):
            raise ValueError('invalid identity')
        if type(max_bytes) is not int or max_bytes < 1:
            raise ValueError('invalid size limit')
        self.root = Path(directory)
        self.root.mkdir(mode=0o700, parents=True, exist_ok=True)
        self.identity = identity
        self.max_bytes = max_bytes

    @contextlib.contextmanager
    def lock(self):
        with (self.root / '.writer.lock').open('a+b') as handle:
            fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
            yield

    def sync_dir(self):
        fd = os.open(self.root, os.O_DIRECTORY)
        try:
            os.fsync(fd)
        finally:
            os.close(fd)

    def digest(self, path):
        h = hashlib.sha256()
        size = 0
        with path.open('rb') as f:
            for chunk in iter(lambda: f.read(65536), b''):
                size += len(chunk)
                if size > self.max_bytes:
                    raise ValueError('checkpoint too large')
                h.update(chunk)
        if not size:
            raise ValueError('empty checkpoint')
        return h.hexdigest(), size

    def entries(self):
        return sorted((p for p in self.root.glob('tick-*.json')
                       if re.fullmatch(r'tick-[0-9]{16}\.json', p.name)), reverse=True)

    def commit(self, tick, save, *, retry_unpublished=False):
        """Publish a tick; optionally replace its unpublished regular-file payload."""
        if type(retry_unpublished) is not bool:
            raise ValueError('invalid retry flag')
        if type(tick) is not int or not 0 <= tick < 10**16:
            raise ValueError('invalid tick')
        name = f'tick-{tick:016d}'
        target = self.root / (name + '.npz')
        marker = self.root / (name + '.json')
        with self.lock():
            entries = self.entries()
            if entries and tick <= int(entries[0].stem[5:]):
                raise ValueError('nonmonotonic commit')
            if marker.exists() or marker.is_symlink():
                raise FileExistsError(name)
            if target.exists() or target.is_symlink():
                if not retry_unpublished or target.is_symlink() or not target.is_file():
                    raise FileExistsError(name)
            with tempfile.TemporaryDirectory(prefix='.staging-', dir=self.root) as tmp:
                payload = Path(tmp) / 'state.npz'
                save(payload)
                digest, size = self.digest(payload)
                with payload.open('rb') as f:
                    os.fsync(f.fileno())
                os.replace(payload, target)
                self.sync_dir()
                manifest = Path(tmp) / 'manifest.json'
                with manifest.open('w') as f:
                    json.dump(dict(tick=tick, identity=self.identity, sha256=digest, size=size), f)
                    f.flush()
                    os.fsync(f.fileno())
                os.replace(manifest, marker)
                self.sync_dir()
        return target

    def _verify_marker(self, marker, tick):
        if marker.stat().st_size > 4096:
            raise ValueError('manifest too large')
        record = json.loads(marker.read_text())
        if (type(record.get('tick')) is not int or record['tick'] != tick
                or record.get('identity') != self.identity):
            raise ValueError('identity or tick mismatch')
        declared_size = record.get('size')
        if type(declared_size) is not int or not 1 <= declared_size <= self.max_bytes:
            raise ValueError('invalid manifest size')
        payload = marker.with_suffix('.npz')
        digest, size = self.digest(payload)
        if digest != record.get('sha256') or size != declared_size:
            raise ValueError('payload mismatch')
        return {'tick': tick, 'identity': self.identity, 'sha256': digest, 'size': size}

    def _restore_marker(self, marker, tick, restore):
        self._verify_marker(marker, tick)
        runtime = restore(marker.with_suffix('.npz'))
        if runtime.tick != tick or runtime.identity != self.identity:
            raise ValueError('runtime mismatch')
        return runtime

    def _marker_for_tick(self, tick):
        if type(tick) is not int or not 0 <= tick < 10**16:
            raise ValueError('invalid tick')
        return self.root / f'tick-{tick:016d}.json'

    def inspect_tick(self, tick):
        """Return verified metadata, without loading the payload as a runtime."""
        marker = self._marker_for_tick(tick)
        with self.lock():
            return self._verify_marker(marker, tick)

    def inspect_history(self, limit=10, *, before=None):
        """Verify the newest published checkpoints and return verified and rejected entries."""
        verified, rejected, _ = self.inspect_history_page(limit, before=before)
        return verified, rejected

    def inspect_history_page(self, limit=10, *, before=None):
        """Verify a bounded page and return the exclusive cursor only if more markers exist."""
        if type(limit) is not int or not 1 <= limit <= 32:
            raise ValueError('invalid history limit')
        if before is not None:
            self._marker_for_tick(before)
        verified, rejected = [], []
        with self.lock():
            entries = ((int(marker.stem[5:]), marker) for marker in self.entries())
            page = ((tick, marker) for tick, marker in entries if before is None or tick < before)
            last = None
            for tick, marker in islice(page, limit):
                last = tick
                try:
                    verified.append(self._verify_marker(marker, tick))
                except (OSError, ValueError, KeyError, TypeError, AttributeError) as exc:
                    rejected.append({'tick': tick, 'reason': type(exc).__name__})
            next_before = last if last is not None and next(page, None) is not None else None
        return verified, rejected, next_before

    def fork_tick(self, tick, directory):
        """Copy one verified tick into a newly created independent local journal."""
        marker = self._marker_for_tick(tick)
        directory = Path(directory).resolve()
        if directory.is_relative_to(self.root.resolve()):
            raise ValueError('fork destination must be outside the source journal')
        with self.lock():
            record = self._verify_marker(marker, tick)
            directory.mkdir(mode=0o700, exist_ok=False)
            fork = CheckpointJournal(directory, self.identity, max_bytes=self.max_bytes)

            def save(path):
                shutil.copyfile(marker.with_suffix('.npz'), path)
                if self.digest(path) != (record['sha256'], record['size']):
                    raise ValueError('fork payload mismatch')

            fork.commit(tick, save)
        return fork

    def recover_tick(self, tick, restore):
        """Restore one verified published tick, with no fallback."""
        marker = self._marker_for_tick(tick)
        with self.lock():
            return self._restore_marker(marker, tick, restore)

    def recover(self, restore):
        """restore(path) must construct a fresh instance with identity and tick attributes."""
        rejected = []
        with self.lock():
            for marker in self.entries():
                try:
                    return self._restore_marker(marker, int(marker.stem[5:]), restore), rejected
                except (OSError, ValueError, AssertionError, KeyError, TypeError, AttributeError) as exc:
                    rejected.append((marker.name, type(exc).__name__))
        raise RuntimeError(f'no valid committed checkpoint: {rejected}')
