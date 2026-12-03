import test from 'node:test';
import {createSensoryIngress} from './sensory-ingress.mjs';
function sensoryCases(make){
 const assert=(v,m="assertion")=>{if(!v)throw Error(m)};
 const reject=(f,p)=>{let e;try{f()}catch(x){e=x}assert(e&&p.test(e.message),"expected "+p+" got "+e)};
 const fixture=()=>{
   let allowed=true,delivery=true,failEncoder=false;const seen=[],encoded=[],out=[],faults=[];
   const digest=b=>"sha256:"+Array.from(b).reduce((a,v)=>(a+v)%256,0).toString(16).padStart(64,"0");
   const gateway={read(){return {}},sensory(actor,lease,frame){if(!allowed)throw Error("forbidden");seen.push(frame);return {leaseId:lease,participant:"wisp-001",frame};}};
   const encoder=k=>({encode(x){encoded.push({k,x});if(failEncoder)throw Error("encoder failure");return {kind:k,sequence:x.sequence};}});
   const g=make({gateway,bodyActor:"body",leaseId:"lease-1",retina:encoder("screen"),cochlea:encoder("audio"),digest,deliver:x=>{out.push(x);return delivery;},onFault:x=>faults.push(x)});
   const rgb=new Uint8Array(12),audio=new Uint8Array(8);new DataView(audio.buffer).setFloat32(0,0.5,true);
   const p=(kind,sequence=0,streamSequence=0)=>({sequence,streamSequence,capturedAtMs:100+sequence,kind,digest:digest(kind==="screen"?rgb:audio),format:kind==="screen"?{width:2,height:2,gazeX:.5,gazeY:.5}:{sampleOffset:0,discontinuity:false}});
   return {g,rgb,audio,p,seen,encoded,out,faults,deny:()=>allowed=false,drop:()=>delivery=false,breakEncoder:()=>failEncoder=true};
 };
 return [
 ["screen and audio use separate sequence domains",()=>{const f=fixture();f.g.accept(f.p("screen"),f.rgb);f.g.accept(f.p("audio",1,0),f.audio);assert(f.g.status().lastScreen===0&&f.g.status().lastAudio===0&&f.g.status().lastGlobal===1);}],
 ["PCM little endian decode",()=>{const f=fixture();f.g.accept(f.p("audio"),f.audio);assert(f.encoded[0].x.pcm[0]===.5);}],
 ["digest mismatch does not reach gateway",()=>{const f=fixture(),p=f.p("screen");p.digest="sha256:"+"f".repeat(64);reject(()=>f.g.accept(p,f.rgb),/digest/);assert(f.seen.length===0&&f.encoded.length===0);}],
 ["authorization precedes encoder",()=>{const f=fixture();f.deny();reject(()=>f.g.accept(f.p("screen"),f.rgb),/forbidden/);assert(f.encoded.length===0&&f.out.length===0);}],
 ["reject duplicate global and stream sequences",()=>{const f=fixture();f.g.accept(f.p("screen"),f.rgb);reject(()=>f.g.accept(f.p("audio"),f.audio),/invalid packet/);reject(()=>f.g.accept(f.p("screen",1,0),f.rgb),/stale stream/);assert(f.seen.length===1);}],
 ["reject malformed formats",()=>{const f=fixture(),p=f.p("screen");p.format.width=4;reject(()=>f.g.accept(p,f.rgb),/RGB/);const a=f.p("audio");a.format.sampleOffset=-1;reject(()=>f.g.accept(a,f.audio),/PCM/);assert(f.seen.length===0);}],
 ["delivery failure latches ingress",()=>{const f=fixture();f.drop();reject(()=>f.g.accept(f.p("screen"),f.rgb),/unconfirmed/);assert(f.g.status().failed&&f.faults.length===1);reject(()=>f.g.accept(f.p("audio",1),f.audio),/inactive/);assert(f.seen.length===1);}],
 ["encoder failure latches ingress",()=>{const f=fixture();f.breakEncoder();reject(()=>f.g.accept(f.p("screen"),f.rgb),/encoder failure/);assert(f.g.status().failed&&f.faults.length===1);}],
 ["feature envelope preserves source identity",()=>{const f=fixture(),p=f.p("screen"),r=f.g.accept(p,f.rgb);assert(r.sourceDigest===p.digest&&r.participant==="wisp-001"&&r.leaseId==="lease-1"&&r.schema==="genesis.sensory-envelope/1");r.features.sequence=99;assert(f.out[0].features.sequence===0);}],
 ["timestamp regression rejected before gateway",()=>{const f=fixture();f.g.accept(f.p("screen"),f.rgb);const p=f.p("audio",1);p.capturedAtMs=99;reject(()=>f.g.accept(p,f.audio),/invalid packet/);assert(f.seen.length===1);}]
 ];
}
for(const [name,fn] of sensoryCases(createSensoryIngress))test(name,fn);
