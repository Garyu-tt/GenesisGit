// SPDX-License-Identifier: MIT
// R05 in-memory sensorimotor boundary; synchronous trusted adapters only.
export function createSpinalGateway({authorize,getMatch,now,sendMotor,releaseAll,newLeaseId}){
  if([authorize,getMatch,now,sendMotor,releaseAll,newLeaseId].some(f=>typeof f!=="function"))throw TypeError("providers required");
  const sessions=new Map(), reserved=new Map();
  const copy=x=>JSON.parse(JSON.stringify(x));
  const id=x=>typeof x==="string"&&/^[a-z0-9][a-z0-9_-]{0,63}$/.test(x);
  const number=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
  const exact=(x,keys)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
  const clock=()=>{const t=now();if(!number(t,0,Number.MAX_SAFE_INTEGER-60000))throw Error("invalid clock");return t;};
  const permission=(actor,s,role)=>{if(authorize(actor,s.projectId,s.matchId,s.participant,s.bodyId,role)!==true)throw Error("forbidden");};
  const lookup=(actor,lease,role)=>{const s=sessions.get(lease);if(!s)throw Error("unknown lease");permission(actor,s,role);return s;};
  const match=s=>{const m=getMatch(s.projectId,s.matchId);return m&&m.projectId===s.projectId&&m.id===s.matchId&&m.commitSha===s.commitSha&&Array.isArray(m.participants)&&m.participants.includes(s.participant)?m:null;};
  const revoke=(s,reason)=>{
    if(s.status==="released")return copy(s);
    s.status="release-pending";s.reason=reason;
    let ok=false;
    try{ok=releaseAll({leaseId:s.leaseId,bodyId:s.bodyId,reason})===true;}catch(_){}
    if(ok){s.status="released";s.pending=null;reserved.delete("body:"+s.bodyId);reserved.delete("participant:"+s.participant);}
    return copy(s);
  };
  const requireRunning=s=>{
    if(s.status!=="bound")throw Error("lease inactive");
    let running=false;
    try{running=clock()<s.expiresAt&&match(s)?.state==="running";}catch(_){}
    if(!running){revoke(s,"match-inactive-or-expired");throw Error("match inactive or lease expired");}
  };
  const validMotor=a=>{
    if(a?.type==="key")return exact(a,["type","code","down"])&&number(a.code,4,231)&&typeof a.down==="boolean";
    if(a?.type==="mouse-button")return exact(a,["type","button","down"])&&number(a.button,1,5)&&typeof a.down==="boolean";
    if(a?.type==="mouse-move")return exact(a,["type","dx","dy"])&&number(a.dx,-127,127)&&number(a.dy,-127,127);
    if(a?.type==="mouse-wheel")return exact(a,["type","delta"])&&number(a.delta,-127,127);
    return false;
  };
  return {
    bind(actor,input){
      const {projectId,matchId,participant,bodyId,ttlMs}=input;
      if(!number(projectId,1,Number.MAX_SAFE_INTEGER)||![matchId,participant,bodyId].every(id)||!number(ttlMs,100,60000))throw TypeError("invalid binding");
      const s={projectId,matchId,participant,bodyId};permission(actor,s,"bind");
      const m=getMatch(projectId,matchId);
      if(!m||m.projectId!==projectId||m.id!==matchId||!["ready","starting","running"].includes(m.state)||!Array.isArray(m.participants)||!m.participants.includes(participant)||typeof m.commitSha!=="string"||!/^[a-f0-9]{40}$/.test(m.commitSha))throw Error("invalid match");
      if(reserved.has("body:"+bodyId)||reserved.has("participant:"+participant))throw Error("already reserved");
      const leaseId=newLeaseId();if(!id(leaseId)||sessions.has(leaseId))throw Error("invalid lease id");
      Object.assign(s,{leaseId,commitSha:m.commitSha,expiresAt:clock()+ttlMs,status:"bound",lastSensor:-1,lastMotor:-1,lastReceipt:null,pending:null,reason:null});
      sessions.set(leaseId,s);reserved.set("body:"+bodyId,leaseId);reserved.set("participant:"+participant,leaseId);return copy(s);
    },
    read(actor,lease){return copy(lookup(actor,lease,"read"));},
    sensory(actor,lease,frame){
      const s=lookup(actor,lease,"body");requireRunning(s);
      if(!exact(frame,["sequence","capturedAtMs","kind","digest","bytes"])||!number(frame.sequence,0,Number.MAX_SAFE_INTEGER)||frame.sequence<=s.lastSensor||!number(frame.capturedAtMs,0,Number.MAX_SAFE_INTEGER)||!["screen","audio"].includes(frame.kind)||typeof frame.digest!=="string"||!/^sha256:[a-f0-9]{64}$/.test(frame.digest)||!number(frame.bytes,1,16*1024*1024))throw TypeError("invalid sensory frame");
      s.lastSensor=frame.sequence;return copy({leaseId:lease,participant:s.participant,frame});
    },
    motor(actor,lease,intent){
      const s=lookup(actor,lease,"brain");requireRunning(s);
      if(s.pending)throw Error("motor pending");
      if(!exact(intent,["sequence","observedSequence","action"])||!number(intent.sequence,0,Number.MAX_SAFE_INTEGER)||intent.sequence<=s.lastMotor||s.lastSensor<0||intent.observedSequence!==s.lastSensor||!validMotor(intent.action))throw TypeError("invalid motor intent");
      s.lastMotor=intent.sequence;s.pending=copy(intent);
      try{sendMotor(copy({leaseId:lease,bodyId:s.bodyId,...intent}));}catch(_){}
      return copy(s);
    },
    acknowledge(actor,lease,sequence,applied){
      const s=lookup(actor,lease,"body");requireRunning(s);
      if(!s.pending||s.pending.sequence!==sequence||typeof applied!=="boolean")throw Error("unexpected motor receipt");
      s.lastReceipt={sequence,applied};s.pending=null;
      if(!applied)return revoke(s,"motor-rejected");
      return copy(s);
    },
    stop(actor,lease){return revoke(lookup(actor,lease,"bind"),"operator-stop");},
    reconcile(actor,lease){
      const s=lookup(actor,lease,"bind");
      if(s.status==="release-pending")return revoke(s,s.reason);
      if(s.status==="released")return copy(s);
      let keep=false;
      try{keep=clock()<s.expiresAt&&["ready","starting","running"].includes(match(s)?.state);}catch(_){}
      return keep?copy(s):revoke(s,"match-inactive-or-expired");
    }
  };
}
