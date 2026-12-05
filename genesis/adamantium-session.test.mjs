import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { openGenomeProjection } from './adamantium-session.mjs';

const port=(id,direction,semantics='signal',dataType='genesis.spike@1')=>({id,direction,semantics,dataType});
const node=(id,kind,ports)=>({id,kind,typeRef:'genesis.region@1',graphRef:'',graphRefRevision:0,ports});
const edge=(id,fromNode,fromPort,toNode,toPort,semantics='signal',delayTicks=0)=>({id,fromNode,fromPort,toNode,toPort,semantics,delayTicks});
const fixture=()=>({projectId:12,commitSha:'a'.repeat(40),graph:{
  schema:'mechanicus.universal-graph/1',schemaVersion:1,id:'wisp',domain:'genesis',revision:7,interfacePorts:[],
  nodes:[node('vision','sensor',[port('out','output'),port('feedback','input'),port('dependency','output','dependency','genesis.resource@1')]),node('memory','brain-region',[port('in','input'),port('out','output'),port('dependency','input','dependency','genesis.resource@1')])],
  edges:[edge('forward','vision','out','memory','in'),edge('recurrent','memory','out','vision','feedback','signal',3),edge('dependency','vision','dependency','memory','dependency','dependency')]
}});
function blob(path){const b=readFileSync(new URL(path,import.meta.url));return createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');}
test('upstream source and license match pinned Git blobs',()=>{
  assert.equal(blob('./vendor/adamantium/editor-projection.mjs'),'3abfe623dcfd7b7646046fff119d51e970609428');
  assert.equal(blob('./vendor/adamantium/LICENSE'),'feaf1c9f38c97552ffd55dbf00177445808b8d25');
});
test('real adapter preserves identity and typed recurrent graph',()=>{const r=openGenomeProjection(fixture());assert.equal(r.projectId,12);assert.equal(r.projection.source.revision,7);assert.equal(r.projection.renderNodes.length,2);assert.equal(r.projection.renderEdges.length,2);assert.equal(r.projection.renderEdges[1].delayTicks,3);});
test('dependency remains semantic, never a deployable flow',()=>{const r=openGenomeProjection(fixture());assert.equal(r.projection.semanticEdges.length,1);assert.equal(r.projection.semanticEdges[0].semantics,'dependency');assert.equal(Object.hasOwn(r.projection,'flows'),false);});
test('dangling edges rejected',()=>{const i=fixture();i.graph.edges[0].toNode='missing';assert.throws(()=>openGenomeProjection(i),/dangling edge/);});
test('wrong typed port rejected',()=>{const i=fixture();i.graph.nodes[1].ports[0].dataType='genesis.other@1';assert.throws(()=>openGenomeProjection(i),/typed port/);});
test('duplicate node rejected',()=>{const i=fixture();i.graph.nodes.push(i.graph.nodes[0]);assert.throws(()=>openGenomeProjection(i),/duplicate node/);});
test('input unchanged and private metadata omitted',()=>{const i=fixture();i.graph.secret='not-for-editor';const old=JSON.stringify(i);const r=openGenomeProjection(i);assert.equal(JSON.stringify(i),old);assert.equal(JSON.stringify(r).includes('not-for-editor'),false);});
test('non-genome domain rejected before projection',()=>{const i=fixture();i.graph.domain='program';assert.throws(()=>openGenomeProjection(i),/genome graph/);});

test('P0 browser smoke fixture projects two nodes and one wire', () => {
  const graph = JSON.parse(readFileSync(new URL('./p0-browser-smoke-graph.json', import.meta.url), 'utf8'));
  for (const revision of [1, 2]) {
    graph.revision = revision;
    const { projection } = openGenomeProjection({ projectId: 12, commitSha: 'a'.repeat(40), graph });
    assert.equal(projection.source.graphId, 'genesis-p0-smoke');
    assert.equal(projection.source.revision, revision);
    assert.equal(projection.renderNodes.length, 2);
    assert.equal(projection.renderEdges.length, 1);
    assert.equal(projection.semanticEdges.length, 0);
  }
});
