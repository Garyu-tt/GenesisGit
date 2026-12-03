// SPDX-License-Identifier: MIT
// R06 experimental log-spaced streaming auditory filter bank, not a biological cochlea simulation.
export function createCochlea({sampleRate=48000,bands=32,minHz=80,maxHz=8000,q=4,channels=2}={}){
 const valid=(x,a,b)=>typeof x==="number"&&Number.isFinite(x)&&x>=a&&x<=b;
 if(!Number.isInteger(sampleRate)||!valid(sampleRate,8000,96000)||!Number.isInteger(bands)||!valid(bands,4,96)||!valid(minHz,20,1000)||!valid(maxHz,minHz*2,sampleRate*.45)||!valid(q,1,16)||![1,2].includes(channels))throw TypeError("invalid cochlea configuration");
 const bank=Array.from({length:bands},(_,i)=>{
   const hz=minHz*(maxHz/minHz)**(i/(bands-1)),w=2*Math.PI*hz/sampleRate,alpha=Math.sin(w)/(2*q),a0=1+alpha;
   return {hz,b0:alpha/a0,b2:-alpha/a0,a1:-2*Math.cos(w)/a0,a2:(1-alpha)/a0,states:Array.from({length:channels},()=>({z1:0,z2:0}))};
 });
 let last=-1,expectedOffset=null;
 function resetFilters(){for(const b of bank)for(const s of b.states){s.z1=0;s.z2=0;}expectedOffset=null;}
 function encode({pcm,sequence,sampleOffset,discontinuity=false}){
   if(!(pcm instanceof Float32Array)||pcm.length<channels||pcm.length%channels!==0||pcm.length>channels*8192||!Number.isSafeInteger(sequence)||sequence<=last||!Number.isSafeInteger(sampleOffset)||sampleOffset<0||!Number.isSafeInteger(sampleOffset+pcm.length/channels)||typeof discontinuity!=="boolean")throw TypeError("invalid audio frame");
   for(const v of pcm)if(!valid(v,-1,1))throw TypeError("invalid PCM");
   if(expectedOffset!==null&&!discontinuity&&sampleOffset!==expectedOffset)throw TypeError("audio discontinuity");
   const reset=expectedOffset===null||discontinuity;
   if(reset)resetFilters();
   const frames=pcm.length/channels;
   const outputs=bank.map(b=>{
     const rms=b.states.map((s,c)=>{
       let sum=0;
       for(let i=c;i<pcm.length;i+=channels){const x=pcm[i],y=b.b0*x+s.z1;s.z1=-b.a1*y+s.z2;s.z2=b.b2*x-b.a2*y;sum+=y*y;}
       return Math.sqrt(sum/frames);
     });
     return {hz:b.hz,left:rms[0],right:channels===2?rms[1]:null,levelDifference:channels===2?(rms[0]-rms[1])/(rms[0]+rms[1]+1e-12):null};
   });
   last=sequence;expectedOffset=sampleOffset+frames;
   return {schema:"genesis.cochlea/1",sampleRate,sequence,sampleOffset,frames,reset,bands:outputs};
 }
 return {encode,reset:resetFilters};
}
