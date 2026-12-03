// SPDX-License-Identifier: MIT
// R07 synchronous trusted in-process sensor ingress; no network endpoint.
export function createSensoryIngress({gateway,bodyActor,leaseId,retina,cochlea,digest,deliver,onFault}){
  if(!gateway||typeof gateway.sensory!=="function"||typeof gateway.read!=="function"||typeof retina?.encode!=="function"||typeof cochlea?.encode!=="function"||[digest,deliver,onFault].some(f=>typeof f!=="function"))throw TypeError("providers required");
  const validInt=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
  const exact=(v,ks)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===ks.length&&ks.every(k=>Object.hasOwn(v,k));
  const clone=v=>JSON.parse(JSON.stringify(v));
  let failed=false,busy=false,lastGlobal=-1,lastScreen=-1,lastAudio=-1,lastCapture=-1;
  const fail=(e)=>{failed=true;try{onFault({leaseId,reason:"sensory-processing-failed"});}catch(_){}throw e;};
  return {
    accept(packet,payload){
      if(failed||busy)throw Error("ingress inactive or busy");
      if(!exact(packet,["sequence","streamSequence","capturedAtMs","kind","digest","format"])||!validInt(packet.sequence,0,Number.MAX_SAFE_INTEGER)||packet.sequence<=lastGlobal||!validInt(packet.streamSequence,0,Number.MAX_SAFE_INTEGER)||!validInt(packet.capturedAtMs,0,Number.MAX_SAFE_INTEGER)||packet.capturedAtMs<lastCapture||!["screen","audio"].includes(packet.kind)||typeof packet.digest!=="string"||!/^sha256:[a-f0-9]{64}$/.test(packet.digest)||!(payload instanceof Uint8Array)||payload.length<1||payload.length>16*1024*1024)throw TypeError("invalid packet");
      const isScreen=packet.kind==="screen",f=packet.format;
      if(packet.streamSequence<=(isScreen?lastScreen:lastAudio))throw TypeError("stale stream");
      if(isScreen){
        if(!exact(f,["width","height","gazeX","gazeY"])||!validInt(f.width,2,4096)||!validInt(f.height,2,4096)||f.width*f.height*3!==payload.length||![f.gazeX,f.gazeY].every(v=>typeof v==="number"&&Number.isFinite(v)&&v>=0&&v<=1))throw TypeError("invalid RGB format");
      }else if(!exact(f,["sampleOffset","discontinuity"])||!validInt(f.sampleOffset,0,Number.MAX_SAFE_INTEGER)||typeof f.discontinuity!=="boolean"||payload.length%4!==0||payload.length>2*8192*4)throw TypeError("invalid PCM format");
      busy=true;
      try{
        const bytes=new Uint8Array(payload);
        if(digest(bytes)!==packet.digest)throw TypeError("payload digest mismatch");
        // No encoder state may change until the authoritative gateway accepts this body and lease.
        const receipt=gateway.sensory(bodyActor,leaseId,{sequence:packet.sequence,capturedAtMs:packet.capturedAtMs,kind:packet.kind,digest:packet.digest,bytes:bytes.length});
        try{
          if(receipt?.leaseId!==leaseId||receipt.frame?.sequence!==packet.sequence||receipt.frame?.digest!==packet.digest)throw Error("gateway receipt mismatch");
          let features;
          if(isScreen){
            features=retina.encode({width:f.width,height:f.height,rgb:bytes,sequence:packet.streamSequence,timeMs:packet.capturedAtMs,gazeX:f.gazeX,gazeY:f.gazeY});
          }else{
            const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),pcm=new Float32Array(bytes.length/4);
            for(let i=0;i<pcm.length;i++)pcm[i]=view.getFloat32(i*4,true);
            features=cochlea.encode({pcm,sequence:packet.streamSequence,sampleOffset:f.sampleOffset,discontinuity:f.discontinuity});
          }
          const envelope={schema:"genesis.sensory-envelope/1",leaseId,participant:receipt.participant,sequence:packet.sequence,streamSequence:packet.streamSequence,capturedAtMs:packet.capturedAtMs,kind:packet.kind,sourceDigest:packet.digest,features};
          if(deliver(clone(envelope))!==true)throw Error("delivery unconfirmed");
          lastGlobal=packet.sequence;lastCapture=packet.capturedAtMs;
          if(isScreen)lastScreen=packet.streamSequence;else lastAudio=packet.streamSequence;
          return clone(envelope);
        }catch(e){return fail(e);}
      }finally{busy=false;}
    },
    status(){return {leaseId,failed,lastGlobal,lastScreen,lastAudio,lastCapture};}
  };
}
