import test from 'node:test';
import assert from 'node:assert/strict';
import { createEditorSession } from './editor-session.mjs';

const commitSha='a'.repeat(40);
const graph={schema:'mechanicus.universal-graph/1',schemaVersion:1,domain:'genesis',id:'wisp',revision:1,nodes:[],edges:[],interfacePorts:[]};
const input={projectId:1,commitSha,graph};
const provider=g=>({mode:'read-only',source:{graphId:g.id,revision:g.revision,domain:g.domain},renderNodes:[],renderEdges:[],semanticEdges:[]});
test('pinned session',()=>assert.equal(createEditorSession(input,provider).commitSha,commitSha));
test('invalid project',()=>assert.throws(()=>createEditorSession({...input,projectId:0},provider),TypeError));
test('floating ref',()=>assert.throws(()=>createEditorSession({...input,commitSha:'main'},provider),TypeError));
test('foreign domain',()=>assert.throws(()=>createEditorSession({...input,graph:{...graph,domain:'program'}},provider),TypeError));
test('wrong schema',()=>assert.throws(()=>createEditorSession({...input,graph:{...graph,schemaVersion:2}},provider),TypeError));
test('wrong revision',()=>assert.throws(()=>createEditorSession(input,g=>({...provider(g),source:{...provider(g).source,revision:2}})),TypeError));
test('reject executable flow envelope',()=>assert.throws(()=>createEditorSession(input,g=>({...provider(g),flows:[]})),TypeError));
test('input graph is not mutated',()=>{createEditorSession(input,g=>{g.nodes.push({id:'changed'});return provider(g)});assert.equal(graph.nodes.length,0);});
