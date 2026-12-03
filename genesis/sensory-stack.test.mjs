import test from 'node:test';
import assert from 'node:assert/strict';
import { openSensoryStack, sha256 } from './sensory-stack.mjs';
import { createSpinalGateway } from './spinal-gateway.mjs';

function fixture() {
  let phase='running', delivered=[], releases=0;
  const gateway=createSpinalGateway({
    authorize:(actor,p,m,w,b,role)=> p===1&&m==='match-1'&&w==='wisp-001'&&b==='body-1'&&
      ((actor==='owner'&&['bind','read'].includes(role))||(actor==='body'&&role==='body')),
    getMatch:()=>({id:'match-1',projectId:1,commitSha:'a'.repeat(40),participants:['wisp-001'],state:phase}),
    now:()=>1000,
    sendMotor:()=>{},
    releaseAll:()=>{releases++;return true;},
    newLeaseId:()=> 'lease-1'
  });
  const leaseId=gateway.bind('owner',{projectId:1,matchId:'match-1',participant:'wisp-001',bodyId:'body-1',ttlMs:1000}).leaseId;
  const stack=openSensoryStack({gateway,bodyActor:'body',leaseId,deliver:e=>{delivered.push(e);return true;},onFault:()=>gateway.stop('owner',leaseId)});
  const rgb=new Uint8Array(64*48*3);
  const audio=new Uint8Array(4096*2*4);
  const dv=new DataView(audio.buffer);
  for(let i=0;i<4096;i++){const v=.5*Math.sin(2*Math.PI*1000*i/48000);dv.setFloat32(i*8,v,true);dv.setFloat32(i*8+4,v,true);}
  const packet=(kind,sequence=0,streamSequence=0)=>{
    const bytes=kind==='screen'?rgb:audio;
    return {sequence,streamSequence,capturedAtMs:100+sequence,kind,digest:sha256(bytes),format:kind==='screen'?{width:64,height:48,gazeX:.5,gazeY:.5}:{sampleOffset:0,discontinuity:false}};
  };
  return {gateway,stack,leaseId,rgb,audio,packet,delivered,phase:v=>phase=v,releases:()=>releases};
}
test('actual encoders and spinal gateway consume interleaved pixels and audio',()=>{
 const f=fixture();
 const s=f.stack.accept(f.packet('screen'),f.rgb);
 const a=f.stack.accept(f.packet('audio',1,0),f.audio);
 assert.equal(s.features.schema,'genesis.retina/1');
 assert.ok(s.features.receptors.length>10);
 assert.equal(a.features.schema,'genesis.cochlea/1');
 const peak=a.features.bands.reduce((x,y)=>x.left>y.left?x:y);
 assert.ok(Math.abs(Math.log(peak.hz/1000))<.2);
 assert.equal(f.gateway.read('owner',f.leaseId).lastSensor,1);
 assert.equal(f.delivered.length,2);
});
test('real SHA-256 rejects tampered bytes',()=>{
 const f=fixture(),p=f.packet('screen');f.rgb[0]=1;
 assert.throws(()=>f.stack.accept(p,f.rgb),/digest mismatch/);
 assert.equal(f.gateway.read('owner',f.leaseId).lastSensor,-1);
});
test('encoder rejection releases body through fault callback',()=>{
 const f=fixture();new DataView(f.audio.buffer).setFloat32(0,NaN,true);
 assert.throws(()=>f.stack.accept(f.packet('audio'),f.audio),/PCM/);
 assert.equal(f.gateway.read('owner',f.leaseId).status,'released');
 assert.equal(f.releases(),1);
 assert.equal(f.stack.status().failed,true);
});
test('paused match does not deliver features',()=>{
 const f=fixture();f.phase('paused');
 assert.throws(()=>f.stack.accept(f.packet('screen'),f.rgb),/inactive/);
 assert.equal(f.delivered.length,0);
 assert.equal(f.gateway.read('owner',f.leaseId).status,'released');
});
