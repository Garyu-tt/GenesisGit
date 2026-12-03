// SPDX-License-Identifier: MIT
// R04 control plane. Synchronous trusted providers only.
// Optional transactional store persists intent before dispatch; no process execution.
export function createRuntimeControl({authorize,resolveGenome,dispatch,newId,store}){
  if([authorize,resolveGenome,dispatch,newId].some(f=>typeof f!=="function"))throw new TypeError("providers required");
  const jobs=new Map();
  const clone=v=>JSON.parse(JSON.stringify(v));
  const db=store??{get:id=>jobs.has(id)?clone(jobs.get(id)):undefined,insert:j=>{if(jobs.has(j.id))throw Error("duplicate id");jobs.set(j.id,clone(j));},replace:(old,j)=>{if(JSON.stringify(jobs.get(j.id))!==JSON.stringify(old))throw Error("storage conflict");jobs.set(j.id,clone(j));},list:projectId=>[...jobs.values()].filter(j=>j.projectId===projectId).map(clone)};
  const transitions={start:["ready","starting","running"],pause:["running","pausing","paused"],resume:["paused","resuming","running"],stop:["running","stopping","stopped"],checkpoint:["running","checkpointing","running"]};
  const requireAccess=(actor,projectId,action)=>{if(authorize(actor,projectId,action)!==true)throw new Error("forbidden");};
  const get=(actor,projectId,id,action)=>{requireAccess(actor,projectId,action);const j=db.get(id);if(!j||j.projectId!==projectId)throw new Error("not found");return j;};
  return {
    create(actor,input){
      const {projectId,commitSha,environmentId,participants}=input;
      if(!Number.isSafeInteger(projectId)||projectId<1||typeof commitSha!=="string"||!/^[a-f0-9]{40}$/.test(commitSha)||typeof environmentId!=="string"||!/^[a-z0-9][a-z0-9_-]{0,63}$/.test(environmentId)||!Array.isArray(participants)||participants.length<1||participants.length>16||participants.some(x=>typeof x!=="string"||!/^[a-z0-9][a-z0-9_-]{0,63}$/.test(x))||new Set(participants).size!==participants.length)throw new TypeError("invalid match");
      requireAccess(actor,projectId,"run");
      if(resolveGenome(projectId,commitSha)!==true)throw new Error("unverified genome");
      const id=newId();if(typeof id!=="string"||!/^[a-z0-9][a-z0-9_-]{0,63}$/.test(id)||db.get(id))throw new Error("invalid id");
      const j={id,projectId,commitSha,environmentId,participants:[...participants],state:"ready",revision:0,pending:null,checkpoint:null,telemetry:null};db.insert(j);return clone(j);
    },
    read(actor,projectId,id){return clone(get(actor,projectId,id,"read"));},
    list(actor,projectId){requireAccess(actor,projectId,"read");return db.list(projectId).map(clone);},
    command(actor,projectId,id,revision,action){
      const j=get(actor,projectId,id,"run");
      if(j.revision!==revision||j.pending)throw new Error("stale revision or command pending");
      const t=Object.hasOwn(transitions,action)?transitions[action]:null;
      if(!t||!(j.state===t[0]||(action==="stop"&&j.state==="paused")||(action==="checkpoint"&&j.state==="paused")))throw new Error("illegal transition");
      const before=clone(j);
      const prior=j.state;
      const commandId=id+"-"+(j.revision+1);
      j.pending={commandId,action,prior,target:action==="checkpoint"?prior:t[2]};
      j.state=t[1];j.revision++;
      db.replace(before,j);
      // A dispatch exception has an ambiguous delivery outcome. Keep pending;
      // reconcile with the trusted runner rather than dispatching again.
      try{dispatch(clone({id,projectId,commitSha:j.commitSha,environmentId:j.environmentId,participants:j.participants,commandId,action}));}catch(_){return clone(j);}
      return clone(j);
    },
    acknowledge(runner,projectId,id,commandId,ok,checkpoint){
      const j=get(runner,projectId,id,"runner");
      if(!j.pending||j.pending.commandId!==commandId||typeof ok!=="boolean")throw new Error("unexpected receipt");
      const before=clone(j);
      if(ok&&j.pending.action==="checkpoint"){
        if(typeof checkpoint!=="string"||!/^sha256:[a-f0-9]{64}$/.test(checkpoint))throw new Error("invalid checkpoint receipt");
        j.checkpoint=checkpoint;
      }
      j.state=ok?j.pending.target:"failed";
      j.pending=null;j.revision++;db.replace(before,j);return clone(j);
    },
    observe(runner,projectId,id,sample){
      const j=get(runner,projectId,id,"runner");
      if(!["running","paused","checkpointing"].includes(j.state)||!sample||!Number.isSafeInteger(sample.sequence)||sample.sequence<0||!Number.isSafeInteger(sample.activeNeurons)||sample.activeNeurons<0||!Number.isFinite(sample.eventsPerSecond)||sample.eventsPerSecond<0||sample.sequence<=(j.telemetry?.sequence??-1))throw new Error("invalid telemetry");
      const before=clone(j);
      j.telemetry={sequence:sample.sequence,activeNeurons:sample.activeNeurons,eventsPerSecond:sample.eventsPerSecond};db.replace(before,j);return clone(j);
    }
  };
}
