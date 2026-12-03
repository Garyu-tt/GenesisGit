import {createCochlea} from './cochlea.mjs';
const text=console.log;
function cochleaTests(make){
 const assert=(x,m="assertion")=>{if(!x)throw Error(m)};
 const reject=f=>{let ok=false;try{f()}catch(e){ok=e instanceof TypeError}assert(ok,"expected TypeError");};
 const frame=(hz=1000,sequence=0,sampleOffset=0,right=1,left=1,n=4096,extra={})=>{
   const pcm=new Float32Array(n*2);
   for(let i=0;i<n;i++){const x=.5*Math.sin(2*Math.PI*hz*(i+sampleOffset)/48000);pcm[2*i]=x*left;pcm[2*i+1]=x*right;}
   return {pcm,sequence,sampleOffset,...extra};
 };
 const cases=[
 ["silence",()=>{const r=make().encode(frame(1000,0,0,0,0));assert(r.bands.every(b=>b.left===0&&b.right===0));}],
 ["frequency selectivity",()=>{for(const hz of [250,1000,4000]){const r=make().encode(frame(hz));const peak=r.bands.reduce((a,b)=>a.left>b.left?a:b);assert(Math.abs(Math.log(peak.hz/hz))<.2,"peak "+peak.hz);}}],
 ["stereo left right asymmetry",()=>{const r=make().encode(frame(1000,0,0,.1,1));const peak=r.bands.reduce((a,b)=>a.left>b.left?a:b);assert(peak.levelDifference>.8);}],
 ["split frame continuity",()=>{const a=make(),b=make(),whole=a.encode(frame(1000,0,0,1,1,8192));const p=b.encode(frame(1000,0,0)),q=b.encode(frame(1000,1,4096));assert(whole.bands.every((v,i)=>Math.abs(v.left-Math.sqrt((p.bands[i].left**2+q.bands[i].left**2)/2))<1e-9));}],
 ["reject gaps and stale sequences",()=>{const r=make();r.encode(frame());reject(()=>r.encode(frame(1000,0,4096)));reject(()=>r.encode(frame(1000,1,5000)));assert(r.encode(frame(1000,1,4096)).reset===false);}],
 ["explicit discontinuity resets history",()=>{const a=make();a.encode(frame());const f=frame(2000,1,9000,1,1,4096,{discontinuity:true}),b=make().encode(f),c=a.encode(f);assert(c.reset&&JSON.stringify(b.bands)===JSON.stringify(c.bands));}],
 ["malformed PCM does not alter history",()=>{const a=make(),b=make();a.encode(frame());b.encode(frame());const f=frame(1000,1,4096);f.pcm[700]=NaN;reject(()=>a.encode(f));assert(JSON.stringify(a.encode(frame(1000,1,4096)))===JSON.stringify(b.encode(frame(1000,1,4096))));}],
 ["mono mode",()=>{const a=make({channels:1});const r=a.encode({pcm:new Float32Array(400),sequence:0,sampleOffset:0});assert(r.bands.every(b=>b.right===null&&b.levelDifference===null));}],
 ["invalid configuration and bounds",()=>{reject(()=>make({maxHz:25000}));reject(()=>make({bands:2}));reject(()=>make().encode(frame(1000,0,0,1,1,8193)));}],
 ["reset preserves stale-sequence gate",()=>{const a=make();a.encode(frame());a.reset();reject(()=>a.encode(frame()));assert(a.encode(frame(1000,1,20000)).reset);}]
 ];for(const [n,f] of cases){f();text("PASS "+n);}return cases.length;
}
cochleaTests(createCochlea);
