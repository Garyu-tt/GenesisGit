import {createRetina} from './retina.mjs';
const text=console.log;
function runRetinaTests(make){
 const assert=(x,m="assertion")=>{if(!x)throw Error(m)};
 const reject=f=>{let ok=false;try{f()}catch(e){ok=e instanceof TypeError}assert(ok,"expected TypeError")};
 const frame=(color=[0,0,0],sequence=0,extra={})=>{const width=64,height=48,rgb=new Uint8Array(width*height*3);for(let i=0;i<rgb.length;i+=3)rgb.set(color,i);return {width,height,rgb,sequence,timeMs:sequence*16,...extra}};
 const tests=[
 ["uniform field zero spatial contrast",()=>{const r=make().encode(frame([128,128,128]));assert(r.receptors.length>10);assert(r.receptors.every(x=>x.on<1e-12&&x.off<1e-12&&x.temporalOn===0&&x.temporalOff===0))}],
 ["red and blue opponent responses",()=>{const r=make().encode(frame([255,0,0])).receptors[0],b=make().encode(frame([0,0,255])).receptors[0];assert(r.redGreen>0&&r.blueYellow<0&&b.blueYellow>0)}],
 ["fovea contrast on bright point",()=>{const f=frame();const x=31,y=23;for(let j=y;j<=y+1;j++)for(let i=x;i<=x+1;i++)f.rgb.set([255,255,255],(j*f.width+i)*3);assert(make().encode(f).receptors[0].on>0.5)}],
 ["temporal on and off",()=>{const r=make();r.encode(frame());assert(r.encode(frame([255,255,255],1)).receptors[0].temporalOn>0);assert(r.encode(frame([0,0,0],2)).receptors[0].temporalOff>0)}],
 ["gaze change resets temporal comparison",()=>{const r=make();r.encode(frame());const x=r.encode(frame([255,255,255],1,{gazeX:0.6}));assert(x.temporalReset&&x.receptors.every(c=>c.temporalOn===0))}],
 ["explicit reset preserves sequence protection",()=>{const r=make();r.encode(frame());r.reset();reject(()=>r.encode(frame()));assert(r.encode(frame([255,255,255],1)).temporalReset)}],
 ["stale sequence and timestamps rejected",()=>{const r=make();r.encode(frame());reject(()=>r.encode(frame()));reject(()=>r.encode(frame([0,0,0],1,{timeMs:0})));assert(r.encode(frame([0,0,0],1)).sequence===1)}],
 ["invalid sizes and gaze rejected",()=>{const r=make();reject(()=>r.encode(frame([0,0,0],0,{width:4097})));reject(()=>r.encode(frame([0,0,0],0,{gazeX:-1})));reject(()=>r.encode(frame([0,0,0],0,{rgb:new Uint8Array(1)})));reject(()=>make({rings:99}))}],
 ["bounded coordinates and finite output at screen edge",()=>{const r=make().encode(frame([3,5,7],0,{gazeX:0,gazeY:0}));assert(r.receptors.every(c=>c.x>=0&&c.x<=1&&c.y>=0&&c.y<=1&&Object.values(c).filter(v=>typeof v==="number").every(Number.isFinite)))}],
 ["foveal samples more densely than periphery",()=>{const a=make().layout();assert(a[1].r<a[a.length-1].r);assert(a[0].id==="fovea-0")}],
 ["no alias to frame or internal layout",()=>{const r=make(),f=frame([255,0,0]);const a=r.layout();a[0].x=100;const b=r.encode(f);f.rgb.fill(0);assert(b.receptors[0].redGreen>0&&r.layout()[0].x===0)}]
 ];for(const [n,f] of tests){f();text("PASS "+n)}return tests.length;
}
runRetinaTests(createRetina);
