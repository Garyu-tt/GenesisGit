import test from 'node:test';
import {createMotorBridge} from './motor-bridge.mjs';
function bridgeCases(make){
 const assert=(x,m="assertion")=>{if(!x)throw Error(m)};
 const reject=(f,p)=>{let e;try{f()}catch(x){e=x}assert(e&&p.test(e.message),"expected "+p+" got "+e)};
 const fixture=()=>{
 let state={leaseId:"lease-1",status:"bound",lastSensor:7,pending:null,lastReceipt:null},d={leaseId:"lease-1",pending:null,faulted:false,held:[]},sendFail=false,release=true,badReceipt=false,stops=0;
 const copy=x=>JSON.parse(JSON.stringify(x));
 const decoder={status:()=>copy(d),propose:w=>{if(d.faulted)throw Error("faulted");d.pending={sequence:0,observedSequence:w.observedSequence,action:{type:"key",code:26,down:true}};return copy(d.pending);},acknowledge:(sequence,applied)=>{if(applied){d.held=["key:26"];d.pending=null;}else d.faulted=true;},fault:()=>{d.faulted=true;},confirmRelease:()=>{d.held=[];d.pending=null;}};
 const gateway={read:()=>copy(state),motor:(actor,l,i)=>{state.pending=i;if(sendFail)throw Error("transport uncertain");return copy(state);},acknowledge:(actor,l,sequence,applied)=>{state.lastReceipt={sequence:badReceipt?99:sequence,applied};state.pending=null;if(!applied)state.status=release?"released":"release-pending";return copy(state);},stop:()=>{stops++;state.status=release?"released":"release-pending";if(release)state.pending=null;return copy(state);},reconcile:()=>{if(state.status==="release-pending"&&release){state.status="released";state.pending=null;}return copy(state);}};
 const b=make({decoder,gateway,leaseId:"lease-1",brainActor:"brain",bodyActor:"body",ownerActor:"owner"});
 return {b,fail:()=>sendFail=true,release:v=>release=v,badReceipt:()=>badReceipt=true,stops:()=>stops,observe:v=>state.lastSensor=v};
 };
 return [
 ["stale observation rejected before proposing",()=>{const f=fixture();reject(()=>f.b.submit({observedSequence:6}),/stale/);assert(f.b.status().pending===null)}],
 ["dispatch pending until matching acknowledgement",()=>{const f=fixture(),i=f.b.submit({observedSequence:7});assert(f.b.status().held.length===0);reject(()=>f.b.submit({observedSequence:7}),/pending/);reject(()=>f.b.acknowledge(99,true),/receipt/);assert(f.b.acknowledge(i.sequence,true).held.length===1)}],
 ["uncertain dispatch faults and requests release",()=>{const f=fixture();f.fail();f.release(false);reject(()=>f.b.submit({observedSequence:7}),/uncertain/);assert(f.b.status().faulted&&f.b.status().pending!==null&&f.stops()===1);f.release(true);assert(f.b.reconcile().pending===null)}],
 ["negative receipt preserves unresolved action until confirmed release",()=>{const f=fixture(),i=f.b.submit({observedSequence:7});f.release(false);const s=f.b.acknowledge(i.sequence,false);assert(s.faulted&&s.pending!==null);f.release(true);assert(f.b.reconcile().pending===null)}],
 ["invalid runner receipt faults the bridge",()=>{const f=fixture(),i=f.b.submit({observedSequence:7});f.badReceipt();reject(()=>f.b.acknowledge(i.sequence,true),/mismatch/);assert(f.b.status().faulted&&f.stops()===1)}],
 ["operator stop does not claim release until gateway confirms",()=>{const f=fixture(),i=f.b.submit({observedSequence:7});f.b.acknowledge(i.sequence,true);f.release(false);assert(f.b.stop().held.length===1);f.release(true);assert(f.b.reconcile().held.length===0);assert(f.b.status().faulted)}]
 ];
}
for(const [name,fn] of bridgeCases(createMotorBridge))test(name,fn);
