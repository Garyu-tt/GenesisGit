// SPDX-License-Identifier: MIT
// R08 deterministic rate-to-spike encoder; configured input addresses, no native runtime transport.
export function createNeuralInput({leaseId,participant,mapping,maxRateHz=120,maxGapMs=100}){
 const id=v=>typeof v==="string"&&/^[a-z0-9][a-z0-9_-]{0,63}$/.test(v);
 const num=(v,a,b)=>typeof v==="number"&&Number.isFinite(v)&&v>=a&&v<=b;
 const int=(v,a,b)=>Number.isSafeInteger(v)&&v>=a&&v<=b;
 const vis=new Set(["rod","on","off","temporalOn","temporalOff","redGreenPositive","redGreenNegative","blueYellowPositive","blueYellowNegative"]);
 const aud=new Set(["left","right","levelDifferencePositive","levelDifferenceNegative"]);
 if(!id(leaseId)||!id(participant)||!num(maxRateHz,1,200)||!int(maxGapMs,1,250)||!Array.isArray(mapping)||mapping.length<1||mapping.length>512)throw TypeError("invalid input configuration");
 const targets=new Set();
 const bindings=mapping.map(m=>{
   if(!m||!int(m.target,0,Number.MAX_SAFE_INTEGER)||targets.has(m.target)||!num(m.gain,0,100)||!(m.kind==="screen"&&id(m.source)&&vis.has(m.feature)||m.kind==="audio"&&int(m.source,0,95)&&num(m.hz,20,48000)&&aud.has(m.feature)))throw TypeError("invalid mapping");
   targets.add(m.target);return {kind:m.kind,source:m.source,feature:m.feature,target:m.target,gain:m.gain,hz:m.hz};
 });
 let last=-1,clock=-1;
 const states={screen:null,audio:null};
 function decode(e){
   if(!e||e.schema!=="genesis.sensory-envelope/1"||e.leaseId!==leaseId||e.participant!==participant||!["screen","audio"].includes(e.kind)||!int(e.sequence,0,Number.MAX_SAFE_INTEGER)||e.sequence<=last||!int(e.streamSequence,0,Number.MAX_SAFE_INTEGER)||!int(e.capturedAtMs,0,Number.MAX_SAFE_INTEGER)||e.capturedAtMs<clock||typeof e.sourceDigest!=="string"||!/^sha256:[a-f0-9]{64}$/.test(e.sourceDigest))throw TypeError("invalid or stale envelope");
   const f=e.features,screen=e.kind==="screen",prior=states[e.kind];
   if(!f||f.sequence!==e.streamSequence||f.schema!==(screen?"genesis.retina/1":"genesis.cochlea/1")||prior&&e.streamSequence<=prior.sequence||screen&&f.timeMs!==e.capturedAtMs||typeof f[screen?"temporalReset":"reset"]!=="boolean")throw TypeError("invalid feature identity");
   const samples=screen?f.receptors:f.bands;
   if(!Array.isArray(samples)||samples.length>(screen?2305:96))throw TypeError("invalid feature count");
   const byId=new Map();
   if(screen)for(const s of samples){if(!s||!id(s.id)||byId.has(s.id))throw TypeError("invalid receptor identity");byId.set(s.id,s);}
   const read=(s,k)=>{
     if(!s)return 0;
     const positive=k.endsWith("Positive"),negative=k.endsWith("Negative");
     const raw=s[positive?k.slice(0,-8):negative?k.slice(0,-8):k];
     if(raw===null&&["right","levelDifferencePositive","levelDifferenceNegative"].includes(k))return 0;
     if(!num(raw,-4,4)||!positive&&!negative&&raw<0)throw TypeError("invalid feature amplitude");
     return positive?Math.max(0,raw):negative?Math.max(0,-raw):raw;
   };
   const channels=bindings.filter(m=>m.kind===e.kind).map(m=>{
     const sample=screen?byId.get(m.source):samples[m.source];
     if(!screen&&(!sample||!num(sample.hz,20,48000)||Math.abs(sample.hz-m.hz)>Math.max(.001,m.hz*1e-6)))throw TypeError("audio mapping mismatch");
     const rate=Math.min(maxRateHz,Math.max(0,read(sample,m.feature)*m.gain*maxRateHz));
     return {target:m.target,rate,phase:0};
   });
   const dt=prior?e.capturedAtMs-prior.time:0;
   const reset=!prior||f[screen?"temporalReset":"reset"]||dt>maxGapMs||e.streamSequence!==prior.sequence+1;
   const events=[];
   if(!reset){
     for(let i=0;i<channels.length;i++){
       const old=prior.channels[i],acc=old.phase+old.rate*dt/1000,n=Math.floor(acc+1e-12);
       channels[i].phase=Math.max(0,acc-n);
       if(old.rate>0)for(let k=0;k<n;k++){
         const timeMs=Math.min(e.capturedAtMs,prior.time+(1-old.phase+k)*1000/old.rate);
         events.push({target:old.target,timeMs});
       }
     }
   }
   events.sort((a,b)=>a.timeMs-b.timeMs||a.target-b.target);
   states[e.kind]={sequence:e.streamSequence,time:e.capturedAtMs,channels};
   last=e.sequence;clock=e.capturedAtMs;
   return {schema:"genesis.neural-input/1",leaseId,participant,sequence:e.sequence,kind:e.kind,streamSequence:e.streamSequence,sourceDigest:e.sourceDigest,windowStartMs:reset?e.capturedAtMs:prior.time,windowEndMs:e.capturedAtMs,reset,events};
 }
 return {encode:decode,status:()=>({lastSequence:last,lastCaptureMs:clock,screenSequence:states.screen?.sequence??-1,audioSequence:states.audio?.sequence??-1})};
}
