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
    listing.add_argument('--before', type=int, metavar='TICK', help='only verify ticks below TICK')
    listing.add_argument('--with-cursor', action='store_true', help='include next_before')
    show = commands.add_parser('show', help='verify one exact published tick')
    show.add_argument('tick', type=int)
    compare = commands.add_parser('compare', help='compare one verified tick in two journals')
    compare.add_argument('tick', type=int)
    compare.add_argument('other_directory', type=Path, help='existing second private journal')
    compare.add_argument('--require-same', action='store_true', help='exit 3 on verified mismatch')
    args = parser.parse_args(argv)

    try:
        if not args.directory.is_dir():
            raise FileNotFoundError()
        journal = CheckpointJournal(args.directory, args.identity)
        if args.command == 'show':
            result = {'checkpoint': journal.inspect_tick(args.tick)}
            status = 0
        elif args.command == 'compare':
            if not args.other_directory.is_dir():
                raise FileNotFoundError()
            left = journal.inspect_tick(args.tick)
            other = CheckpointJournal(args.other_directory, args.identity)
            right = other.inspect_tick(args.tick)
            result = {'left': left, 'right': right,
                      'same_payload': (left['sha256'], left['size']) == (right['sha256'], right['size'])}
            status = 3 if args.require_same and not result['same_payload'] else 0
        else:
            verified, rejected, next_before = journal.inspect_history_page(args.limit, before=args.before)
            result = {'verified': verified, 'rejected': rejected}
            if args.with_cursor:
                result['next_before'] = next_before
            status = 1 if rejected else 0
    except (OSError, ValueError, KeyError, TypeError, AttributeError) as exc:
        print(f'Checkpoint inspection failed: {type(exc).__name__}', file=sys.stderr)
        return 1

    print(json.dumps(result, sort_keys=True))
    return status


if __name__ == '__main__':
    sys.exit(main())
