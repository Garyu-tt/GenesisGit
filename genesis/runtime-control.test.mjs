import test from 'node:test';
import assert from 'node:assert/strict';
import { createRuntimeControl } from './runtime-control.mjs';

const input={projectId:1,commitSha:'a'.repeat(40),environmentId:'minecraft',participants:['wisp-001','wisp-002']};
function fixture(failDispatch=false){
  let seq=0; const sent=[];
  const api=createRuntimeControl({
    authorize:(actor,p,action)=> (p===1 && ((actor==='owner'&&['read','run'].includes(action))||(actor==='viewer'&&action==='read')||(actor==='worker'&&action==='runner')))||(actor==='other'&&p===2&&action==='read'),
    resolveGenome:(p,sha)=>p===1&&sha===input.commitSha,
    dispatch:cmd=>{sent.push(cmd);if(failDispatch)throw Error('delivery unknown');},
    newId:()=>`match-${++seq}`
  });
  return {api,sent,job:api.create('owner',input)};
}
function issue(f,action){const j=f.api.read('owner',1,f.job.id);return f.api.command('owner',1,j.id,j.revision,action);}
function ack(f,j,ok=true,checkpoint){return f.api.acknowledge('worker',1,j.id,j.pending.commandId,ok,checkpoint);}
function start(f){return ack(f,issue(f,'start'));}
test('pinned genome and participants, initial ready',()=>{const f=fixture();assert.equal(f.job.state,'ready');assert.deepEqual(f.job.participants,input.participants);assert.equal(f.job.commitSha,input.commitSha);});
test('reject floating and unknown commits',()=>{const f=fixture();assert.throws(()=>f.api.create('owner',{...input,commitSha:'main'}),/invalid/);assert.throws(()=>f.api.create('owner',{...input,commitSha:'b'.repeat(40)}),/unverified/);});
test('reject duplicate participants',()=>{const f=fixture();assert.throws(()=>f.api.create('owner',{...input,participants:['wisp-001','wisp-001']}),/invalid/);});
test('project and read/run permissions',()=>{const f=fixture();assert.equal(f.api.list('viewer',1).length,1);assert.deepEqual(f.api.list('other',2),[]);assert.throws(()=>f.api.read('other',2,f.job.id),/not found/);assert.throws(()=>f.api.read('other',1,f.job.id),/forbidden/);assert.throws(()=>f.api.command('viewer',1,f.job.id,0,'start'),/forbidden/);});
test('start requires runner receipt',()=>{const f=fixture();const p=issue(f,'start');assert.equal(p.state,'starting');assert.equal(f.sent.length,1);assert.equal(f.sent[0].commitSha,input.commitSha);assert.equal(ack(f,p).state,'running');});
test('pause resume stop lifecycle',()=>{const f=fixture();start(f);assert.equal(ack(f,issue(f,'pause')).state,'paused');assert.equal(ack(f,issue(f,'resume')).state,'running');assert.equal(ack(f,issue(f,'stop')).state,'stopped');assert.throws(()=>issue(f,'start'),/illegal/);});
test('paused checkpoint preserves pause',()=>{const f=fixture();start(f);ack(f,issue(f,'pause'));const p=issue(f,'checkpoint');assert.throws(()=>ack(f,p,true,'bad'),/invalid checkpoint/);const s=ack(f,p,true,'sha256:'+'c'.repeat(64));assert.equal(s.state,'paused');assert.equal(s.checkpoint,'sha256:'+'c'.repeat(64));assert.equal(ack(f,issue(f,'stop')).state,'stopped');});
test('stale revision and pending command rejected',()=>{const f=fixture();issue(f,'start');assert.throws(()=>f.api.command('owner',1,f.job.id,0,'start'),/stale/);assert.throws(()=>issue(f,'stop'),/pending/);assert.equal(f.sent.length,1);});
test('runner receipt authorization and replay rejection',()=>{const f=fixture();const p=issue(f,'start');assert.throws(()=>f.api.acknowledge('owner',1,p.id,p.pending.commandId,true),/forbidden/);assert.throws(()=>f.api.acknowledge('worker',1,p.id,'wrong',true),/unexpected/);ack(f,p);assert.throws(()=>ack(f,p),/unexpected/);});
test('unknown delivery retains pending without retransmission',()=>{const f=fixture(true);const p=issue(f,'start');assert.equal(p.state,'starting');assert.throws(()=>issue(f,'start'),/pending/);assert.equal(f.sent.length,1);assert.equal(ack(f,p).state,'running');});
test('negative acknowledgement is failed not stopped',()=>{const f=fixture();assert.equal(ack(f,issue(f,'start'),false).state,'failed');});
test('telemetry monotonicity and authorization',()=>{const f=fixture();start(f);const sample={sequence:1,activeNeurons:12,eventsPerSecond:50};assert.deepEqual(f.api.observe('worker',1,f.job.id,sample).telemetry,sample);assert.throws(()=>f.api.observe('worker',1,f.job.id,sample),/invalid/);assert.throws(()=>f.api.observe('owner',1,f.job.id,{...sample,sequence:2}),/forbidden/);assert.throws(()=>f.api.observe('worker',1,f.job.id,{...sample,sequence:2,eventsPerSecond:Infinity}),/invalid/);});
test('read and dispatch snapshots do not mutate internal state',()=>{const f=fixture();f.job.participants.push('bad');issue(f,'start');f.sent[0].participants.push('bad');assert.deepEqual(f.api.read('owner',1,f.job.id).participants,input.participants);});
