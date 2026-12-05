"""Rehearse the Genome page in headless Chromium with local synthetic data."""
import argparse
from functools import partial
from html import escape
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
from shutil import copyfile
import subprocess
import tempfile
from threading import Thread

REPO = Path(__file__).resolve().parent.parent
ENTRY = 'app/assets/javascripts/pages/projects/genomes/show/index.js'
MODULES = (ENTRY, 'genesis/adamantium-session.mjs', 'genesis/editor-session.mjs',
           'genesis/vendor/adamantium/editor-projection.mjs')
FIXTURE = 'genesis/p0-browser-smoke-graph.json'
HTML = """<!doctype html><meta charset="utf-8"><section id="js-genesis-genome-panel"
data-project-id="42" data-commit-sha="{sha}" data-graph="{graph}"><p>Loading</p></section>
<script type="module" src="/{entry}"></script>"""


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def rehearse(browser, scratch):
    public = scratch / 'static'
    for rel in MODULES:
        target = public / rel
        target.parent.mkdir(parents=True, exist_ok=True)
        copyfile(REPO / rel, target)
    graph = json.loads((REPO / FIXTURE).read_text(encoding='utf-8'))
    invalid = {**graph, 'edges': [{**graph['edges'][0], 'toPort': 'not-a-port'}]}
    # Keep the original valid wire, and add independent, uniquely named nodes.
    limit_nodes = graph['nodes'] + [
        {**graph['nodes'][0], 'id': f'limit-{i}'} for i in range(2, 201)
    ]
    mixed_nodes = [
        {**node, 'ports': [*node['ports'], {**node['ports'][0],
         'id': 'relationship', 'semantics': 'dependency'}]} for node in graph['nodes']
    ]
    wire = graph['edges'][0]
    mixed_edges = [
        {**wire, 'id': f'wire-{i}'} for i in range(500)
    ] + [
        {**wire, 'id': f'overlay-{i}', 'fromPort': 'relationship',
         'toPort': 'relationship', 'semantics': 'dependency'} for i in range(501)
    ]
    nodes_label = 'aria-label="Genome nodes"'
    wires_label = 'aria-label="Genome wires"'
    semantic_label = 'aria-label="Genome semantic links"'
    labels = (nodes_label, wires_label)
    cases = [
        ('first', graph, ('Genome graph (read-only)', 'revision 1', 'input.out', 'memory.in', *labels)),
        ('second', {**graph, 'revision': 2},
         ('Genome graph (read-only)', 'revision 2', 'input.out', 'memory.in', *labels)),
        ('at-node-limit', {**graph, 'nodes': limit_nodes[:200]},
         ('200 nodes', '<li>limit-199', *labels)),
        ('over-node-limit', {**graph, 'nodes': limit_nodes},
         ('201 nodes', 'Preview limit reached. Use a smaller region graph.')),
        ('at-link-limit', {**graph, 'nodes': mixed_nodes, 'edges': mixed_edges[:1000]},
         ('500 wires', '500 semantic links', '<li>input.relationship', *labels, semantic_label)),
        ('over-link-limit', {**graph, 'nodes': mixed_nodes, 'edges': mixed_edges},
         ('500 wires', '501 semantic links', 'Preview limit reached. Use a smaller region graph.')),
        ('semantic-only', {**graph, 'nodes': mixed_nodes, 'edges': mixed_edges[500:501]},
         ('0 wires', '1 semantic links', 'input.relationship', nodes_label, semantic_label)),
        ('node-only', {**graph, 'edges': []},
         ('This genome revision has no links.', '<li>input', '<li>memory', labels[0])),
        ('empty', {**graph, 'nodes': [], 'edges': []},
         ('Genome graph (read-only)', 'revision 1', 'This genome revision has no nodes or links.')),
        ('invalid', invalid, ('Genome projection rejected.',)),
    ]
    expected_items = {'at-node-limit': 201, 'at-link-limit': 1002, 'node-only': 2, 'semantic-only': 3}
    summaries_only = {'over-node-limit', 'over-link-limit', 'empty'}
    for name, value, _ in cases:
        (public / f'{name}.html').write_text(
            HTML.format(sha='a'*40, graph=escape(json.dumps(value), quote=True), entry=ENTRY),
            encoding='utf-8')
    handler = partial(QuietHandler, directory=str(public))
    with ThreadingHTTPServer(('127.0.0.1', 0), handler) as server:
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            for name, _, required in cases:
                address = f'http://127.0.0.1:{server.server_port}/{name}.html'
                result = subprocess.run(
                    [str(browser), '--headless', '--disable-gpu', '--no-first-run',
                     '--disable-background-networking', '--disable-component-update',
                     '--disable-sync', '--no-default-browser-check',
                     f'--user-data-dir={scratch / ("profile-" + name)}', '--dump-dom', address],
                    capture_output=True, encoding='utf-8', errors='replace', timeout=30, check=True)
                if (not all(value in result.stdout for value in required)
                        or '<p>Loading</p>' in result.stdout
                        or (name == 'invalid' and '<h2>' in result.stdout)
                        or (name in expected_items and result.stdout.count('<li>') != expected_items[name])
                        or (name in ('node-only', 'semantic-only') and wires_label in result.stdout)
                        or (name in ('first', 'second', 'at-node-limit', 'node-only')
                            and semantic_label in result.stdout)
                        or (name in summaries_only and ('<li>' in result.stdout
                            or any(label in result.stdout for label in (*labels, semantic_label))))):
                    raise ValueError(f'{name}: unexpected browser DOM')
                print(f'PASS {name}: Genome DOM rendered by Chromium')
        finally:
            server.shutdown()
            thread.join()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('chromium', type=Path, help='path to an installed Chromium executable')
    args = parser.parse_args()
    browser = args.chromium.resolve()
    if not browser.is_file():
        parser.error('Chromium path must name an existing executable')
    with tempfile.TemporaryDirectory(prefix='genesis-genome-chromium-') as folder:
        rehearse(browser, Path(folder))


if __name__ == '__main__':
    main()
