import { openGenomeProjection } from '../../../../../../../genesis/adamantium-session.mjs';

const root = document.getElementById('js-genesis-genome-panel');

function appendText(parent, tag, value) {
  const element = document.createElement(tag);
  element.textContent = value;
  parent.appendChild(element);
  return element;
}

function renderProjection(element) {
  const session = openGenomeProjection({
    projectId: Number(element.dataset.projectId),
    commitSha: element.dataset.commitSha,
    graph: JSON.parse(element.dataset.graph),
  });
  const { projection } = session;
  element.replaceChildren();
  appendText(element, 'h2', 'Genome graph (read-only)');
  appendText(element, 'p', `${projection.source.graphId} · revision ${projection.source.revision}`);
  appendText(element, 'p', `${projection.renderNodes.length} nodes · ${projection.renderEdges.length} wires · ${projection.semanticEdges.length} semantic links`);
  if (projection.renderNodes.length > 200 || projection.renderEdges.length + projection.semanticEdges.length > 1000) {
    appendText(element, 'p', 'Preview limit reached. Use a smaller region graph.');
    return;
  }
  if (projection.renderNodes.length === 0) {
    appendText(element, 'p', 'This genome revision has no nodes or links.');
    return;
  }
  const nodes = appendText(element, 'ul', '');
  nodes.setAttribute('aria-label', 'Genome nodes');
  projection.renderNodes.forEach((node) => {
    appendText(nodes, 'li', `${node.id} · ${node.kind} · ${node.typeRef || node.graphRef} · ${node.ports.length} ports`);
  });
  if (projection.renderEdges.length === 0 && projection.semanticEdges.length === 0) {
    appendText(element, 'p', 'This genome revision has no links.');
    return;
  }
  for (const [label, links] of [
    ['Genome wires', projection.renderEdges],
    ['Genome semantic links', projection.semanticEdges],
  ]) {
    if (!links.length) continue;
    const edges = appendText(element, 'ul', '');
    edges.setAttribute('aria-label', label);
    links.forEach((edge) => {
      appendText(edges, 'li', `${edge.fromNode}.${edge.fromPort} → ${edge.toNode}.${edge.toPort} · ${edge.semantics} · delay ${edge.delayTicks}`);
    });
  }
}

if (root) {
  try {
    renderProjection(root);
  } catch {
    root.replaceChildren();
    appendText(root, 'p', 'Genome projection rejected. Check the graph schema and typed ports.');
  }
}
