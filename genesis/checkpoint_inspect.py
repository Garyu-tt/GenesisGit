"""Inspect a trusted, private Linux checkpoint journal without restoring a runtime."""
import argparse
import json
from pathlib import Path
import sys

from checkpoint_journal import CheckpointJournal


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('directory', type=Path, help='existing local journal directory')
    parser.add_argument('identity', help='expected 64-character runtime identity')
    commands = parser.add_subparsers(dest='command', required=True)
    listing = commands.add_parser('list', help='verify the most recent published checkpoints')
    listing.add_argument('--limit', type=int, choices=range(1, 33), default=10,
                         metavar='1..32')
    show = commands.add_parser('show', help='verify one exact published tick')
    show.add_argument('tick', type=int)
    args = parser.parse_args(argv)

    try:
        if not args.directory.is_dir():
            raise FileNotFoundError()
        journal = CheckpointJournal(args.directory, args.identity)
        if args.command == 'show':
            result = {'checkpoint': journal.inspect_tick(args.tick)}
            status = 0
        else:
            verified, rejected = journal.inspect_history(args.limit)
            result = {'verified': verified, 'rejected': rejected}
            status = 1 if rejected else 0
    except (OSError, ValueError, KeyError, TypeError, AttributeError) as exc:
        print(f'Checkpoint inspection failed: {type(exc).__name__}', file=sys.stderr)
        return 1

    print(json.dumps(result, sort_keys=True))
    return status


if __name__ == '__main__':
    sys.exit(main())
