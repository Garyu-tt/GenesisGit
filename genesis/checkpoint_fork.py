"""Copy one verified checkpoint into a new, independent local Linux journal."""
import argparse
import json
from pathlib import Path
import sys

from checkpoint_journal import CheckpointJournal


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('directory', type=Path, help='existing private journal directory')
    parser.add_argument('identity', help='expected 64-character runtime identity')
    parser.add_argument('tick', type=int, help='exact published tick to copy')
    parser.add_argument('destination', type=Path, help='new private journal directory')
    args = parser.parse_args(argv)

    try:
        if not args.directory.is_dir():
            raise FileNotFoundError()
        journal = CheckpointJournal(args.directory, args.identity)
        fork = journal.fork_tick(args.tick, args.destination)
        result = {'checkpoint': fork.inspect_tick(args.tick)}
    except (OSError, ValueError, KeyError, TypeError, AttributeError) as exc:
        print(f'Checkpoint fork failed: {type(exc).__name__}', file=sys.stderr)
        return 1

    print(json.dumps(result, sort_keys=True))
    return 0


if __name__ == '__main__':
    sys.exit(main())
