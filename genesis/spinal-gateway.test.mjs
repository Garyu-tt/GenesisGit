import test from 'node:test';
import {createSpinalGateway} from './spinal-gateway.mjs';
function regressionCases(create){
  const assert=(x,msg="assertion")=>{if(!x)throw Error(msg);};
  const eq=(a,b)=>assert(JSON.stringify(a)===JSON.stringify(b),JSON.stringify({a,b}));
  const rejects=(f,pattern)=>{let caught;try{f();}catch(e){caught=e;}assert(caught&&pattern.test(caught.message),"expected "+pattern);};
  const fixture=()=>{
    let time=1000,state="ready",releaseOK=true,throwSend=false,next=0;const sent=[],released=[];
    const match={id:"match-1",projectId:1,commitSha:"a".repeat(40),participants:["wisp-001","wisp-002"]};
    const input={projectId:1,matchId:"match-1",participant:"wisp-001",bodyId:"vm-100",ttlMs:1000};
    const g=create({authorize:(a,p,m,w,b,r)=>p===1&&m==="match-1"&&(a==="owner"&&["bind","read"].includes(r)||a==="brain"&&r==="brain"&&w==="wisp-001"||a==="body"&&r==="body"&&b==="vm-100"),getMatch:()=>({...match,state}),now:()=>time,newLeaseId:()=>`lease-${++next}`,sendMotor:c=>{sent.push(c);if(throwSend)throw Error("unknown");},releaseAll:c=>{released.push(c);return releaseOK;}});
    const bind=()=>g.bind("owner",input);
    const start=()=>{const s=bind();state="running";return s.leaseId;};
    const frame=(seq=0)=>({sequence:seq,capturedAtMs:1000,kind:"screen",digest:"sha256:"+"b".repeat(64),bytes:512});
    const action=(seq=0,obs=0)=>({sequence:seq,observedSequence:obs,action:{type:"key",code:26,down:true}});
    return {g,input,bind,start,frame,action,sent,released,state:v=>state=v,time:v=>time=v,release:v=>releaseOK=v,failSend:()=>throwSend=true};
  };
  return [
    ["binding pins genome and body",()=>{const f=fixture(),s=f.bind();eq([s.commitSha,s.bodyId,s.status],["a".repeat(40),"vm-100","bound"]);}],
    ["no duplicate body or participant",()=>{const f=fixture();f.bind();rejects(()=>f.g.bind("owner",{...f.input,participant:"wisp-002"}),/reserved/);rejects(()=>f.g.bind("owner",{...f.input,bodyId:"vm-101"}),/reserved/);}],
    ["reject unauthorized bind and invalid participant",()=>{const f=fixture();rejects(()=>f.g.bind("brain",f.input),/forbidden/);rejects(()=>f.g.bind("owner",{...f.input,participant:"other"}),/invalid match/);}],
    ["ready match cannot actuate",()=>{const f=fixture(),s=f.bind();rejects(()=>f.g.motor("brain",s.leaseId,f.action()),/inactive/);eq(f.sent.length,0);eq(f.released.length,1);}],
    ["sensor reference, reject duplicates and untrusted actor",()=>{const f=fixture(),l=f.start();eq(f.g.sensory("body",l,f.frame()).frame,f.frame());rejects(()=>f.g.sensory("body",l,f.frame()),/invalid sensory/);rejects(()=>f.g.sensory("brain",l,f.frame(1)),/forbidden/);}],
    ["motor requires observation and valid generic HID",()=>{const f=fixture(),l=f.start();rejects(()=>f.g.motor("brain",l,f.action()),/invalid motor/);f.g.sensory("body",l,f.frame());rejects(()=>f.g.motor("brain",l,{...f.action(),action:{type:"minecraft-forward"}}),/invalid motor/);rejects(()=>f.g.motor("brain",l,{...f.action(),action:{type:"mouse-move",dx:128,dy:0}}),/invalid motor/);eq(f.sent.length,0);}],
    ["motor acknowledgement gates next action",()=>{const f=fixture(),l=f.start();f.g.sensory("body",l,f.frame());f.g.motor("brain",l,f.action());rejects(()=>f.g.motor("brain",l,f.action(1)),/pending/);rejects(()=>f.g.acknowledge("brain",l,0,true),/forbidden/);f.g.acknowledge("body",l,0,true);rejects(()=>f.g.motor("brain",l,f.action()),/invalid motor/);f.g.motor("brain",l,f.action(1));eq(f.sent.length,2);}],
    ["stale observation rejected",()=>{const f=fixture(),l=f.start();f.g.sensory("body",l,f.frame());f.g.sensory("body",l,f.frame(1));rejects(()=>f.g.motor("brain",l,f.action()),/invalid motor/);}],
    ["ambiguous motor delivery stays pending",()=>{const f=fixture(),l=f.start();f.g.sensory("body",l,f.frame());f.failSend();eq(f.g.motor("brain",l,f.action()).pending.sequence,0);rejects(()=>f.g.motor("brain",l,f.action(1)),/pending/);eq(f.sent.length,1);}],
    ["pause releases effectors and rejects further input",()=>{const f=fixture(),l=f.start();f.state("paused");eq(f.g.reconcile("owner",l).status,"released");rejects(()=>f.g.motor("brain",l,f.action()),/inactive/);eq(f.released.length,1);}],
    ["lease expiry releases and allows new binding",()=>{const f=fixture(),l=f.start();f.time(2000);eq(f.g.reconcile("owner",l).status,"released");assert(f.bind().leaseId!==l);}],
    ["uncertain release keeps body reserved until confirmation",()=>{const f=fixture(),l=f.start();f.release(false);eq(f.g.stop("owner",l).status,"release-pending");rejects(()=>f.bind(),/reserved/);rejects(()=>f.g.motor("brain",l,f.action()),/inactive/);f.release(true);eq(f.g.reconcile("owner",l).status,"released");assert(f.bind().leaseId!==l);}],
    ["negative receipt revokes lease",()=>{const f=fixture(),l=f.start();f.g.sensory("body",l,f.frame());f.g.motor("brain",l,f.action());eq(f.g.acknowledge("body",l,0,false).status,"released");eq(f.released.length,1);}],
    ["snapshots do not alias gateway state",()=>{const f=fixture(),s=f.bind();s.bodyId="other";eq(f.g.read("owner",s.leaseId).bodyId,"vm-100");}]
  ];
}
for(const [name,fn] of regressionCases(createSpinalGateway))test(name,fn);
