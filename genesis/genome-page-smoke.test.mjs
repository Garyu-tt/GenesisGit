import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const entry = new URL('../app/assets/javascripts/pages/projects/genomes/show/index.js', import.meta.url);
const fixture = JSON.parse(await readFile(new URL('./p0-browser-smoke-graph.json', import.meta.url), 'utf8'));

const createElement = (tagName) => ({
  tagName,
  textContent: '',
  children: [],
  attributes: new Map(),
  setAttribute(name, value) { this.attributes.set(name, value); },
  appendChild(child) { this.children.push(child); },
  replaceChildren() { this.children.length = 0; },
});

async function runEntry(t, root) {
  const oldDocument = globalThis.document;
  globalThis.document = {
    createElement,
    getElementById(id) {
      assert.equal(id, 'js-genesis-genome-panel');
      return root;
    },
  };
  try {
    const url = new URL(entry);
    url.searchParams.set('case', t.name);
    await import(url.href);
  } finally {
    if (oldDocument === undefined) delete globalThis.document;
    else globalThis.document = oldDocument;
  }
}

function panel(graph) {
  const root = createElement('section');
  root.dataset = { projectId: '42', commitSha: 'a'.repeat(40), graph };
  const loading = createElement('p');
  loading.textContent = 'Loading';
  root.appendChild(loading);
  return root;
}

test('Genome page replaces loading with the selected graph revision and edges', async (t) => {
  const root = panel(JSON.stringify({ ...fixture, revision: 2 }));
  await runEntry(t, root);
  assert.deepEqual(root.children.map(({ tagName }) => tagName), ['h2', 'p', 'p', 'ul', 'ul']);
  assert.equal(root.children[0].textContent, 'Genome graph (read-only)');
  assert.match(root.children[1].textContent, /genesis-p0-smoke.*revision 2/);
  assert.equal(root.children[2].textContent, '2 nodes · 1 wires · 0 semantic links');
  assert.equal(root.children[3].attributes.get('aria-label'), 'Genome nodes');
  assert.equal(root.children[4].attributes.get('aria-label'), 'Genome wires');
  assert.equal(root.children[3].children.length, 2);
  assert.equal(root.children[4].children.length, 1);
  assert.match(root.children[4].children[0].textContent, /input\.out.*memory\.in.*signal.*delay 0/);
});

test('Genome page replaces loading with a generic refusal for an invalid graph', async (t) => {
  const root = panel(JSON.stringify({ ...fixture, edges: [{ ...fixture.edges[0], toPort: 'not-a-port' }] }));
  await runEntry(t, root);
  assert.deepEqual(root.children.map(({ tagName, textContent }) => [tagName, textContent]), [
    ['p', 'Genome projection rejected. Check the graph schema and typed ports.'],
  ]);
});

test('Genome page distinguishes a valid empty revision from a rejection', async (t) => {
  const root = panel(JSON.stringify({ ...fixture, nodes: [], edges: [] }));
  await runEntry(t, root);
  assert.deepEqual(root.children.map(({ tagName }) => tagName), ['h2', 'p', 'p', 'p']);
  assert.match(root.children[1].textContent, /revision 1/);
  assert.equal(root.children[3].textContent, 'This genome revision has no nodes or links.');
});

test('Genome page keeps nodes but explains the absence of links', async (t) => {
  const root = panel(JSON.stringify({ ...fixture, edges: [] }));
  await runEntry(t, root);
  assert.deepEqual(root.children.map(({ tagName }) => tagName), ['h2', 'p', 'p', 'ul', 'p']);
  assert.equal(root.children[3].attributes.get('aria-label'), 'Genome nodes');
  assert.equal(root.children[3].children.length, 2);
  assert.equal(root.children[4].textContent, 'This genome revision has no links.');
});

test('Genome page is inert when its root is absent', async (t) => {
  await runEntry(t, null);
});
