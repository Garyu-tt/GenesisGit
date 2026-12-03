import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openRuntimeStore } from './runtime-store.mjs';
import { createRuntimeControl } from './runtime-control.mjs';

const input={projectId:1,commitSha:'a'.repeat(40),environmentId:'minecraft',participants:['wisp-001']};
function fixture(t) {
  const dir=mkdtempSync(join(tmpdir(),'genesis-runtime-'));
  const stores=[];
  t.after(()=>{for(const s of stores)s.close();rmSync(dir,{recursive:true,force:true});});
  const open=()=>{const s=openRuntimeStore(join(dir,'state.db'));stores.push(s);return s;};
  const controller=(store,dispatch=()=>{})=>createRuntimeControl({store,authorize:()=>true,resolveGenome:()=>true,dispatch,newId:()=> 'match-1'});
  return {open,controller};
}
test('pending intent is durable before dispatch; restart does not resend',t=>{
  const f=fixture(t),s=f.open(),other=f.open();let count=0, persisted;
  const a=f.controller(s,cmd=>{count++;persisted=other.get(cmd.id).pending.commandId;throw Error('delivery uncertain');});
  const j=a.create('owner',input),p=a.command('owner',1,j.id,0,'start');
  assert.equal(persisted,p.pending.commandId);
  const b=f.controller(other,()=>{count++;});
  assert.equal(b.read('owner',1,j.id).state,'starting');
  assert.throws(()=>b.command('owner',1,j.id,p.revision,'start'),/pending/);
  assert.equal(count,1);
  assert.equal(b.acknowledge('runner',1,j.id,p.pending.commandId,true).state,'running');
  assert.equal(a.read('owner',1,j.id).state,'running');
});
test('atomic CAS rejects stale state including telemetry-only changes',t=>{
  const f=fixture(t),s=f.open(),other=f.open(),a=f.controller(s);const j=a.create('owner',input);
  const first=s.get(j.id),stale=other.get(j.id);
  s.replace(first,{...first,telemetry:{sequence:1}});
  assert.throws(()=>other.replace(stale,{...stale,state:'running'}),/conflict/);
  assert.equal(other.get(j.id).telemetry.sequence,1);
});
test('failed persistence never dispatches',t=>{
  const f=fixture(t),s=f.open();let count=0;
  const a=f.controller({...s,replace(){throw Error('disk failure');}},()=>count++);const j=a.create('owner',input);
  assert.throws(()=>a.command('owner',1,j.id,0,'start'),/disk failure/);
  assert.equal(count,0);assert.equal(s.get(j.id).state,'ready');
});
test('duplicate identities and project listing',t=>{
  const f=fixture(t),s=f.open(),a=f.controller(s);a.create('owner',input);
  assert.throws(()=>f.controller(f.open()).create('owner',input),/invalid id/);
  assert.equal(s.list(1).length,1);assert.deepEqual(s.list(2),[]);
});
test('closed database reopens with pending command and checkpoint intact',t=>{
  const dir=mkdtempSync(join(tmpdir(),'genesis-reopen-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const path=join(dir,'state.db');let s=openRuntimeStore(path);
  const make=store=>createRuntimeControl({store,authorize:()=>true,resolveGenome:()=>true,dispatch:()=>{},newId:()=> 'match-1'});
  let a=make(s),j=a.create('owner',input);let p=a.command('owner',1,j.id,0,'start');
  j=a.acknowledge('runner',1,j.id,p.pending.commandId,true);p=a.command('owner',1,j.id,j.revision,'checkpoint');s.close();
  s=openRuntimeStore(path);try{a=make(s);assert.deepEqual(a.read('owner',1,j.id),p);const digest='sha256:'+'f'.repeat(64);assert.equal(a.acknowledge('runner',1,j.id,p.pending.commandId,true,digest).checkpoint,digest);}finally{s.close();}
});
