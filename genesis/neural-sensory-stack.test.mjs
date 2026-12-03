import test from 'node:test';
import assert from 'node:assert/strict';
import {openNeuralSensoryStack} from './neural-sensory-stack.mjs';
import {sha256} from './sensory-stack.mjs';
import {createSpinalGateway} from './spinal-gateway.mjs';

test('real retina and cochlea feed ordered neural events through the bound body',()=>{
 const gateway=createSpinalGateway({
   authorize:(actor,p,m,w,b,role)=>p===1&&m==='match-1'&&w==='wisp-001'&&b==='body-1'&&((actor==='owner'&&role==='bind')||(actor==='body'&&role==='body')),
   getMatch:()=>({id:'match-1',projectId:1,commitSha:'a'.repeat(40),participants:['wisp-001'],state:'running'}),
   now:()=>1000,sendMotor:()=>{},releaseAll:()=>true,newLeaseId:()=> 'lease-1'
 });
 const leaseId=gateway.bind('owner',{projectId:1,matchId:'match-1',participant:'wisp-001',bodyId:'body-1',ttlMs:1000}).leaseId;
 const batches=[],faults=[];
 const stack=openNeuralSensoryStack({
   gateway,bodyActor:'body',leaseId,participant:'wisp-001',maxRateHz:100,
   mapping:[{kind:'screen',source:'fovea-0',feature:'rod',target:10,gain:1},{kind:'audio',source:0,hz:80,feature:'left',target:20,gain:20}],
   deliver:b=>{batches.push(b);return true;},onFault:f=>faults.push(f)
 });
 const rgb=new Uint8Array(64*48*3).fill(255);
 function screen(sequence,streamSequence,time){
   return stack.accept({sequence,streamSequence,capturedAtMs:time,kind:'screen',digest:sha256(rgb),format:{width:64,height:48,gazeX:.5,gazeY:.5}},rgb);
 }
 function audio(sequence,streamSequence,time,offset){
   const bytes=new Uint8Array(960*2*4),v=new DataView(bytes.buffer);
   for(let i=0;i<960;i++){const x=.5*Math.sin(2*Math.PI*80*(offset+i)/48000);v.setFloat32(i*8,x,true);v.setFloat32(i*8+4,x,true);}
   return stack.accept({sequence,streamSequence,capturedAtMs:time,kind:'audio',digest:sha256(bytes),format:{sampleOffset:offset,discontinuity:false}},bytes);
 }
 screen(0,0,20);audio(1,0,20,0);screen(2,1,40);
 assert.equal(batches[2].events.length,0);
 audio(3,1,40,960);
 const events=batches[3].events;
 assert.ok(events.some(e=>e.target===10));
 assert.ok(events.some(e=>e.target===20));
 assert.ok(events.every((e,i)=>i===0||events[i-1].timeMs<=e.timeMs));
 assert.equal(batches[3].watermarkMs,40);
 assert.equal(stack.status().ingress.failed,false);
 assert.equal(faults.length,0);
});
