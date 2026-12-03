// SPDX-License-Identifier: MIT
// R09 pure motor output decoder; no OS input calls or game-specific policy.
export function createMotorDecoder({leaseId,participant,mapping,pressHz=35,releaseHz=15,maxMove=16}){
 const id=v=>typeof v==="string"&&/^[a-z0-9][a-z0-9_-]{0,63}$/.test(v);
 const int=(v,a,b)=>Number.isSafeInteger(v)&&v>=a&&v<=b;
 const num=(v,a,b)=>typeof v==="number"&&Number.isFinite(v)&&v>=a&&v<=b;
 const exact=(v,k)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
 if(!id(leaseId)||!id(participant)||!num(pressHz,1,200)||!num(releaseHz,0,pressHz)||releaseHz>=pressHz||!int(maxMove,1,127)||!Array.isArray(mapping)||mapping.length<1||mapping.length>256)throw TypeError("invalid motor configuration");
 const neurons=new Set(),effectors=new Set();
 const bindings=mapping.map(m=>{
   if(!m||!int(m.neuron,0,Number.MAX_SAFE_INTEGER)||neurons.has(m.neuron))throw TypeError("invalid motor binding");
   const digital=m.type==="key"||m.type==="mouse-button";
   if(digital?!int(m.code,m.type==="key"?4:1,m.type==="key"?231:5):!["move-x","move-y","wheel"].includes(m.type)||![-1,1].includes(m.direction))throw TypeError("invalid effector");
   const effect=m.type+":"+(digital?m.code:m.direction);
   if(effectors.has(effect))throw TypeError("duplicate effector");
   neurons.add(m.neuron);effectors.add(effect);
   return {neuron:m.neuron,type:m.type,code:m.code,direction:m.direction,digital,effect};
 });
 const held=new Set();
 let lastWindow=-1,lastObservation=-1,lastEnd=null,next=0,cursor=0,pending=null,faulted=false;
 const copy=v=>JSON.parse(JSON.stringify(v));
 const status=()=>({leaseId,participant,lastWindow,lastObservation,lastEnd,nextSequence:next,held:[...held].sort(),pending:pending?copy(pending.intent):null,faulted});
 return {
   propose(w){
     if(faulted||pending)throw Error("motor inactive or pending");
     if(!exact(w,["schema","leaseId","participant","sequence","observedSequence","startMs","endMs","counts"])||w.schema!=="genesis.motor-window/1"||w.leaseId!==leaseId||w.participant!==participant||!int(w.sequence,0,Number.MAX_SAFE_INTEGER)||w.sequence<=lastWindow||!int(w.observedSequence,0,Number.MAX_SAFE_INTEGER)||w.observedSequence<lastObservation||!int(w.startMs,0,Number.MAX_SAFE_INTEGER)||!int(w.endMs,0,Number.MAX_SAFE_INTEGER)||!int(w.endMs-w.startMs,10,250)||lastEnd!==null&&w.startMs!==lastEnd||!Array.isArray(w.counts)||w.counts.length>bindings.length)throw TypeError("invalid motor window");
     const counts=new Map();
     for(const c of w.counts){
       if(!exact(c,["neuron","count"])||!neurons.has(c.neuron)||counts.has(c.neuron)||!int(c.count,0,1000))throw TypeError("invalid spike counts");
       counts.set(c.neuron,c.count);
     }
     const duration=w.endMs-w.startMs;
     const rates=bindings.map(m=>(counts.get(m.neuron)??0)*1000/duration);
     const digitalAction=(m,down)=>m.type==="key"?{type:"key",code:m.code,down}:{type:"mouse-button",button:m.code,down};
     // Releases always precede new presses or relative movement.
     let choice=null;
     for(let i=0;i<bindings.length;i++){
       const m=bindings[i];
       if(m.digital&&held.has(m.effect)&&rates[i]<=releaseHz){choice={i,m,action:digitalAction(m,false)};break;}
     }
     if(!choice)for(let k=0;k<bindings.length;k++){
       const i=(cursor+k)%bindings.length,m=bindings[i],rate=rates[i];
       if(rate<pressHz||m.digital&&held.has(m.effect))continue;
       if(m.digital){choice={i,m,action:digitalAction(m,true)};break;}
       const step=m.direction*Math.max(1,Math.min(maxMove,Math.round(maxMove*rate/200)));
       const action=m.type==="wheel"?{type:"mouse-wheel",delta:step}:{type:"mouse-move",dx:m.type==="move-x"?step:0,dy:m.type==="move-y"?step:0};
       choice={i,m,action};break;
     }
     if(choice&&!int(next,0,Number.MAX_SAFE_INTEGER-1))throw Error("sequence exhausted");
     lastWindow=w.sequence;lastObservation=w.observedSequence;lastEnd=w.endMs;
     if(!choice)return null;
     const intent={sequence:next++,observedSequence:w.observedSequence,action:choice.action};
     pending={intent,effect:choice.m.effect,digital:choice.m.digital};cursor=(choice.i+1)%bindings.length;
     return copy(intent);
   },
   acknowledge(sequence,applied){
     if(faulted||!pending||sequence!==pending.intent.sequence||typeof applied!=="boolean")throw Error("unexpected motor receipt");
     if(!applied){faulted=true;return status();}
     if(pending.digital){if(pending.intent.action.down)held.add(pending.effect);else held.delete(pending.effect);}
     pending=null;return status();
   },
   fault(){faulted=true;return status();},
   confirmRelease(){if(!faulted)throw Error("release confirmation requires fault");held.clear();pending=null;return status();},
   status
 };
}
