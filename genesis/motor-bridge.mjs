// SPDX-License-Identifier: MIT
// R09 synchronous trusted bridge; independent body-side deadman still required.
export function createMotorBridge({decoder,gateway,leaseId,brainActor,bodyActor,ownerActor}){
 if(!decoder||!gateway||["propose","acknowledge","fault","confirmRelease","status"].some(k=>typeof decoder[k]!=="function")||["motor","acknowledge","stop","read","reconcile"].some(k=>typeof gateway[k]!=="function")||decoder.status().leaseId!==leaseId)throw TypeError("invalid motor bridge");
 let busy=false;
 function synchronize(s){
   if(s?.leaseId!==leaseId)throw Error("lease mismatch");
   if(s.status!=="bound"){
     decoder.fault();
     if(s.status==="released")decoder.confirmRelease();
   }
   return s;
 }
 function halt(){
   decoder.fault();
   try{return synchronize(gateway.stop(ownerActor,leaseId));}catch(_){return null;}
 }
 function exclusive(fn){if(busy)throw Error("bridge busy");busy=true;try{return fn();}finally{busy=false;}}
 return {
   submit(window){return exclusive(()=>{
     const s=synchronize(gateway.read(ownerActor,leaseId));
     if(s.status!=="bound")throw Error("lease inactive");
     if(s.pending||decoder.status().pending)throw Error("motor pending");
     if(window?.observedSequence!==s.lastSensor)throw Error("stale sensory observation");
     const intent=decoder.propose(window);
     if(!intent)return null;
     try{
       const r=synchronize(gateway.motor(brainActor,leaseId,intent));
       if(r.status!=="bound"||r.pending?.sequence!==intent.sequence||r.pending?.observedSequence!==intent.observedSequence)throw Error("motor dispatch unconfirmed");
       return intent;
     }catch(e){halt();throw e;}
   });},
   acknowledge(sequence,applied){return exclusive(()=>{
     const p=decoder.status().pending;
     if(!p||p.sequence!==sequence||typeof applied!=="boolean")throw Error("unexpected bridge receipt");
     try{
       const s=gateway.acknowledge(bodyActor,leaseId,sequence,applied);
       if(s?.leaseId!==leaseId||s.lastReceipt?.sequence!==sequence||s.lastReceipt?.applied!==applied)throw Error("receipt mismatch");
       decoder.acknowledge(sequence,applied);
       synchronize(s);
       return decoder.status();
     }catch(e){halt();throw e;}
   });},
   stop(){return exclusive(()=>{halt();return decoder.status();});},
   reconcile(){return exclusive(()=>{
     const s=synchronize(gateway.reconcile(ownerActor,leaseId));
     if(decoder.status().faulted&&s.status==="bound")halt();
     return decoder.status();
   });},
   status(){return decoder.status();}
 };
}
