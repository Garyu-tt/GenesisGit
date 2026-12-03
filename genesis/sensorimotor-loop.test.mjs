import test from 'node:test';
import assert from 'node:assert/strict';
import {createSpinalGateway} from './spinal-gateway.mjs';
import {createRetina} from './retina.mjs';
import {createCochlea} from './cochlea.mjs';
import {createSensoryIngress} from './sensory-ingress.mjs';
import {createNeuralInput} from './neural-input.mjs';
import {createNeuralTimeline} from './neural-timeline.mjs';
import {createMotorDecoder} from './motor-decoder.mjs';
import {createMotorBridge} from './motor-bridge.mjs';
import {sha256 as digest} from './sensory-stack.mjs';

test('R10 closed sensorimotor loop with synthetic body and fixture-only relay',()=>{
 let state='running',releaseOK=true,actualHeld=false,commands=[],spikes=[],faults=[],lastObservation=-1;
 const gateway=createSpinalGateway({authorize:(actor,p,m,w,b,r)=>p===1&&m==='match-1'&&w==='wisp-001'&&b==='body-1'&&((actor==='owner'&&['bind','read'].includes(r))||(actor==='body'&&r==='body')||(actor==='brain'&&r==='brain')),getMatch:()=>({id:'match-1',projectId:1,commitSha:'a'.repeat(40),participants:['wisp-001'],state}),now:()=>1000,sendMotor:c=>commands.push(c),releaseAll:()=>{if(releaseOK)actualHeld=false;return releaseOK},newLeaseId:()=> 'lease-1'});
 const leaseId=gateway.bind('owner',{projectId:1,matchId:'match-1',participant:'wisp-001',bodyId:'body-1',ttlMs:1000}).leaseId,participant='wisp-001';
 const input=createNeuralInput({leaseId,participant,maxRateHz:100,mapping:[{kind:'screen',source:'fovea-0',feature:'rod',target:10,gain:1},{kind:'audio',source:0,hz:80,feature:'left',target:20,gain:20}]});
 const timeline=createNeuralTimeline({leaseId,participant});
 const decoder=createMotorDecoder({leaseId,participant,mapping:[{neuron:30,type:'key',code:26}]});
 const bridge=createMotorBridge({decoder,gateway,leaseId,brainActor:'brain',bodyActor:'body',ownerActor:'owner'});
 const stack=createSensoryIngress({gateway,bodyActor:'body',leaseId,retina:createRetina(),cochlea:createCochlea(),digest,deliver:e=>{const batch=timeline.accept(input.encode(e));spikes.push(...batch.events);lastObservation=e.sequence;return true;},onFault:f=>{faults.push(f);bridge.stop();}});
 const rgb=new Uint8Array(64*48*3).fill(255);
 function screen(seq,stream,t){stack.accept({sequence:seq,streamSequence:stream,capturedAtMs:t,kind:'screen',digest:digest(rgb),format:{width:64,height:48,gazeX:.5,gazeY:.5}},rgb);}
 function audio(seq,stream,t,offset){const bytes=new Uint8Array(960*8),view=new DataView(bytes.buffer);for(let i=0;i<960;i++){const v=.5*Math.sin(2*Math.PI*80*(offset+i)/48000);view.setFloat32(i*8,v,true);view.setFloat32(i*8+4,v,true)}stack.accept({sequence:seq,streamSequence:stream,capturedAtMs:t,kind:'audio',digest:digest(bytes),format:{sampleOffset:offset,discontinuity:false}},bytes);}
 screen(0,0,20);audio(1,0,20,0);screen(2,1,40);audio(3,1,40,960);
 assert.ok(spikes.some(x=>x.target===10)&&spikes.some(x=>x.target===20));
 assert.ok(spikes.every((x,i)=>i===0||spikes[i-1].timeMs<=x.timeMs));
 assert.equal(spikes.length,4);
 // Deliberately fixed test relay, never a production learning policy.
 const count=spikes.filter(x=>x.target===10).length;
 const intent=bridge.submit({schema:'genesis.motor-window/1',leaseId,participant,sequence:0,observedSequence:lastObservation,startMs:20,endMs:40,counts:[{neuron:30,count}]});
 assert.equal(intent.action.down,true);assert.equal(commands.length,1);
 actualHeld=true;rgb.fill(0);bridge.acknowledge(intent.sequence,true);
 assert.equal(bridge.status().held.length,1);
 screen(4,2,60);audio(5,2,60,1920);screen(6,3,80);audio(7,3,80,2880);
 assert.equal(spikes.filter(x=>x.target===10&&x.timeMs>60).length,0);
 const release=bridge.submit({schema:'genesis.motor-window/1',leaseId,participant,sequence:1,observedSequence:lastObservation,startMs:40,endMs:80,counts:[]});
 assert.equal(release.action.down,false);
 actualHeld=false;bridge.acknowledge(release.sequence,true);assert.equal(actualHeld,false);assert.equal(bridge.status().held.length,0);
 state='paused';releaseOK=false;bridge.reconcile();assert.equal(gateway.read('owner',leaseId).status,'release-pending');releaseOK=true;bridge.reconcile();assert.equal(gateway.read('owner',leaseId).status,'released');
 assert.equal(spikes.length,10);assert.equal(commands.length,2);assert.equal(lastObservation,7);assert.equal(timeline.status().watermarkMs,80);assert.equal(faults.length,0);
});
