// SPDX-License-Identifier: MIT
// R08 in-process event-time merge. No clock synthesis or native runtime delivery.
export function createNeuralTimeline({leaseId,participant,streams=["screen","audio"],maxBufferedEvents=32768}){
 const validId=x=>typeof x==="string"&&/^[a-z0-9][a-z0-9_-]{0,63}$/.test(x);
 const integer=(x,min=0)=>Number.isSafeInteger(x)&&x>=min;
 if(!validId(leaseId)||!validId(participant)||!Array.isArray(streams)||streams.length<1||streams.length>2||new Set(streams).size!==streams.length||streams.some(s=>!["screen","audio"].includes(s))||!integer(maxBufferedEvents,1)||maxBufferedEvents>262144)throw TypeError("invalid timeline configuration");
 const active=[...streams],state=new Map(active.map(s=>[s,null]));
 let pending=[],lastSequence=-1,watermark=null;
 const sort=(a,b)=>a.timeMs-b.timeMs||a.target-b.target||a.sequence-b.sequence;
 return {
   accept(b){
     if(!b||b.schema!=="genesis.neural-input/1"||b.leaseId!==leaseId||b.participant!==participant||!state.has(b.kind)||!integer(b.sequence)||b.sequence<=lastSequence||!integer(b.streamSequence)||!integer(b.windowStartMs)||!integer(b.windowEndMs)||b.windowEndMs<b.windowStartMs||typeof b.reset!=="boolean"||typeof b.sourceDigest!=="string"||!/^sha256:[a-f0-9]{64}$/.test(b.sourceDigest)||!Array.isArray(b.events)||b.events.length>25600)throw TypeError("invalid batch");
     const prev=state.get(b.kind);
     if(!prev&&!b.reset||prev&&(b.streamSequence<=prev.sequence||b.windowStartMs<prev.end||!b.reset&&(b.windowStartMs!==prev.end||b.streamSequence!==prev.sequence+1))||b.reset&&(b.windowStartMs!==b.windowEndMs||b.events.length!==0))throw TypeError("invalid window continuity");
     const newEvents=b.events.map(e=>{
       if(!e||!integer(e.target)||typeof e.timeMs!=="number"||!Number.isFinite(e.timeMs)||e.timeMs<=b.windowStartMs||e.timeMs>b.windowEndMs||watermark!==null&&e.timeMs<=watermark)throw TypeError("event outside uncommitted window");
       return {target:e.target,timeMs:e.timeMs,sequence:b.sequence,kind:b.kind,sourceDigest:b.sourceDigest};
     });
     const nextEnds=active.map(s=>s===b.kind?b.windowEndMs:state.get(s)?.end??null);
     const nextWatermark=nextEnds.includes(null)?null:Math.min(...nextEnds);
     const combined=pending.concat(newEvents).sort(sort);
     const emitted=nextWatermark===null?[]:combined.filter(e=>e.timeMs<=nextWatermark);
     const remaining=nextWatermark===null?combined:combined.filter(e=>e.timeMs>nextWatermark);
     if(remaining.length>maxBufferedEvents)throw Error("timeline backpressure");
     state.set(b.kind,{sequence:b.streamSequence,end:b.windowEndMs});
     lastSequence=b.sequence;watermark=nextWatermark;pending=remaining;
     return {schema:"genesis.neural-timeline/1",leaseId,participant,watermarkMs:watermark,bufferedEvents:pending.length,events:emitted};
   },
   status(){return {watermarkMs:watermark,lastSequence,bufferedEvents:pending.length,streams:active.map(kind=>({kind,endMs:state.get(kind)?.end??null}))};}
 };
}
