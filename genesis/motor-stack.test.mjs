import test from 'node:test';
import assert from 'node:assert/strict';
import {createMotorDecoder} from './motor-decoder.mjs';
import {createMotorBridge} from './motor-bridge.mjs';
import {createSpinalGateway} from './spinal-gateway.mjs';

test('motor activity, body receipt and release through actual gateway',()=>{
  let phase='running',releaseOK=false;
  const sent=[];
  const gateway=createSpinalGateway({
    authorize:(actor,p,m,w,b,r)=>p===1&&m==='match-1'&&w==='wisp-001'&&b==='body-1'&&((actor==='owner'&&['bind','read'].includes(r))||(actor==='brain'&&r==='brain')||(actor==='body'&&r==='body')),
    getMatch:()=>({id:'match-1',projectId:1,commitSha:'a'.repeat(40),participants:['wisp-001'],state:phase}),
    now:()=>1000,sendMotor:c=>sent.push(c),releaseAll:()=>releaseOK,newLeaseId:()=> 'lease-1'
  });
  const leaseId=gateway.bind('owner',{projectId:1,matchId:'match-1',participant:'wisp-001',bodyId:'body-1',ttlMs:1000}).leaseId;
  const decoder=createMotorDecoder({leaseId,participant:'wisp-001',mapping:[{neuron:10,type:'key',code:26}]});
  const bridge=createMotorBridge({decoder,gateway,leaseId,ownerActor:'owner',bodyActor:'body',brainActor:'brain'});
  gateway.sensory('body',leaseId,{sequence:0,capturedAtMs:1000,kind:'screen',digest:'sha256:'+'b'.repeat(64),bytes:512});
  const i=bridge.submit({schema:'genesis.motor-window/1',leaseId,participant:'wisp-001',sequence:0,observedSequence:0,startMs:0,endMs:100,counts:[{neuron:10,count:4}]});
  assert.equal(sent.length,1);
  assert.equal(i.action.down,true);
  assert.equal(bridge.acknowledge(i.sequence,true).held.length,1);
  phase='paused';
  assert.equal(bridge.reconcile().held.length,1);
  assert.equal(gateway.read('owner',leaseId).status,'release-pending');
  releaseOK=true;
  assert.equal(bridge.reconcile().held.length,0);
  assert.equal(gateway.read('owner',leaseId).status,'released');
  assert.equal(bridge.status().faulted,true);
});
