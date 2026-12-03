import test from 'node:test';
import {createMotorDecoder} from './motor-decoder.mjs';
function motorCases(make){
 const assert=(v,m="assertion")=>{if(!v)throw Error(m)};
 const reject=(f,p)=>{let e;try{f()}catch(x){e=x}assert(e&&p.test(e.message),"expected "+p+" got "+e)};
 const cfg={leaseId:"lease-1",participant:"wisp-001",mapping:[{neuron:10,type:"key",code:26},{neuron:11,type:"mouse-button",code:1},{neuron:12,type:"move-x",direction:1},{neuron:13,type:"move-y",direction:-1}]};
 const w=(seq=0,counts=[],obs=seq)=>({schema:"genesis.motor-window/1",leaseId:cfg.leaseId,participant:cfg.participant,sequence:seq,observedSequence:obs,startMs:seq*100,endMs:seq*100+100,counts:counts.map(([neuron,count])=>({neuron,count}))});
 const ack=(a,i)=>a.acknowledge(i.sequence,true);
 return [
 ["silence generates no actions",()=>{const a=make(cfg);assert(a.propose(w())===null)}],
 ["press occurs only after activity and receipt updates held state",()=>{const a=make(cfg),i=a.propose(w(0,[[10,4]]));assert(i.action.code===26&&i.action.down&&a.status().held.length===0);ack(a,i);assert(a.status().held[0]==="key:26")}],
 ["hysteresis prevents repetitive key presses",()=>{const a=make(cfg);ack(a,a.propose(w(0,[[10,4]])));assert(a.propose(w(1,[[10,2]]))===null);assert(a.propose(w(2,[[10,5]]))===null);const i=a.propose(w(3));assert(i.action.down===false);ack(a,i);assert(a.status().held.length===0)}],
 ["release priority beats new motion and presses",()=>{const a=make(cfg);ack(a,a.propose(w(0,[[10,4]])));const i=a.propose(w(1,[[11,100],[12,100]]));assert(i.action.type==="key"&&!i.action.down)}],
 ["pending command cannot be duplicated",()=>{const a=make(cfg),i=a.propose(w(0,[[10,4]]));reject(()=>a.propose(w(1)),/pending/);reject(()=>a.acknowledge(i.sequence+1,true),/receipt/);ack(a,i);assert(a.propose(w(1)).action.down===false)}],
 ["relative movements bounded and round robin",()=>{const a=make(cfg),i=a.propose(w(0,[[12,1000],[13,1000]]));assert(i.action.dx===16&&i.action.dy===0);ack(a,i);const j=a.propose(w(1,[[12,1000],[13,1000]]));assert(j.action.dx===0&&j.action.dy===-16)}],
 ["wrong identity and stale observation rejected atomically",()=>{const a=make(cfg);a.propose(w(0,[],2));reject(()=>a.propose(w(1,[],1)),/window/);reject(()=>a.propose({...w(1,[],2),participant:"other"}),/window/);assert(a.status().lastWindow===0);assert(a.propose(w(1,[],2))===null)}],
 ["missing time interval rejected",()=>{const a=make(cfg);a.propose(w());reject(()=>a.propose(w(2)),/window/);assert(a.propose(w(1))===null)}],
 ["duplicate and unknown counts rejected",()=>{const a=make(cfg);reject(()=>a.propose(w(0,[[10,2],[10,2]])),/counts/);reject(()=>a.propose(w(0,[[99,4]])),/counts/);assert(a.status().lastWindow===-1)}],
 ["negative receipt freezes commands until external release",()=>{const a=make(cfg),i=a.propose(w(0,[[10,4]]));a.acknowledge(i.sequence,false);assert(a.status().faulted&&a.status().pending!==null);reject(()=>a.propose(w(1)),/inactive/);a.confirmRelease();assert(a.status().pending===null&&a.status().faulted)}],
 ["fault preserves known held state until confirmed release",()=>{const a=make(cfg);ack(a,a.propose(w(0,[[11,5]])));reject(()=>a.confirmRelease(),/fault/);a.fault();assert(a.status().held.length===1);a.confirmRelease();assert(a.status().held.length===0)}],
 ["mapping validation and snapshot isolation",()=>{reject(()=>make({...cfg,mapping:[cfg.mapping[0],{...cfg.mapping[0],neuron:99}]}),/duplicate/);reject(()=>make({...cfg,pressHz:15,releaseHz:15}),/configuration/);const a=make(cfg),i=a.propose(w(0,[[10,5]]));i.action.down=false;ack(a,i);assert(a.status().held.length===1)}]
 ];
}
for(const [name,fn] of motorCases(createMotorDecoder))test(name,fn);
