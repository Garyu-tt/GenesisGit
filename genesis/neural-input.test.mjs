import test from 'node:test';
import {createNeuralInput} from './neural-input.mjs';
function neuralCases(make){
 const assert=(v,m="assertion")=>{if(!v)throw Error(m)};
 const reject=(f,p)=>{let e;try{f()}catch(x){e=x}assert(e&&p.test(e.message),"expected "+p+" got "+e)};
 const mapping=[{kind:"screen",source:"fovea-0",feature:"rod",target:10,gain:1},{kind:"screen",source:"fovea-0",feature:"redGreenNegative",target:11,gain:1},{kind:"audio",source:0,hz:80,feature:"left",target:20,gain:1}];
 const cfg={leaseId:"lease-1",participant:"wisp-001",mapping,maxRateHz:100,maxGapMs:100};
 const screen=(seq=0,stream=0,time=0,rod=1,rg=0,reset=false)=>({schema:"genesis.sensory-envelope/1",leaseId:"lease-1",participant:"wisp-001",sequence:seq,streamSequence:stream,capturedAtMs:time,kind:"screen",sourceDigest:"sha256:"+"a".repeat(64),features:{schema:"genesis.retina/1",sequence:stream,timeMs:time,temporalReset:reset,receptors:[{id:"fovea-0",rod,redGreen:rg}]}});
 const audio=(seq=0,stream=0,time=0,left=1,hz=80,reset=false)=>({schema:"genesis.sensory-envelope/1",leaseId:"lease-1",participant:"wisp-001",sequence:seq,streamSequence:stream,capturedAtMs:time,kind:"audio",sourceDigest:"sha256:"+"b".repeat(64),features:{schema:"genesis.cochlea/1",sequence:stream,reset,bands:[{hz,left}]}});
 return [
 ["first frame primes rate without invented history",()=>{const r=make(cfg).encode(screen());assert(r.reset&&r.events.length===0&&r.windowStartMs===0)}],
 ["rate integrates elapsed time and ordered target events",()=>{const a=make(cfg);a.encode(screen(0,0,0,1,-1));const r=a.encode(screen(1,1,25,0,0));assert(r.events.length===4);assert(JSON.stringify(r.events)===JSON.stringify([{target:10,timeMs:10},{target:11,timeMs:10},{target:10,timeMs:20},{target:11,timeMs:20}]));}],
 ["fractional phase survives adjacent windows",()=>{const a=make(cfg);a.encode(screen(0,0,0,.5));assert(a.encode(screen(1,1,11,.5)).events.length===0);const r=a.encode(screen(2,2,21,.5));assert(r.events.length===1&&Math.abs(r.events[0].timeMs-20)<1e-9);}],
 ["zero signal produces no events",()=>{const a=make(cfg);a.encode(screen(0,0,0,0));assert(a.encode(screen(1,1,100,0)).events.length===0)}],
 ["separate sensory time windows",()=>{const a=make(cfg);a.encode(screen());a.encode(audio(1,0,5));assert(a.encode(screen(2,1,20)).events.length===2);const r=a.encode(audio(3,1,25));assert(r.events.length===2&&r.events.every(e=>e.target===20));}],
 ["capture gap drops history",()=>{const a=make(cfg);a.encode(screen());const r=a.encode(screen(1,1,101));assert(r.reset&&r.events.length===0)}],
 ["dropped stream frame resets history",()=>{const a=make(cfg);a.encode(screen());assert(a.encode(screen(1,2,20)).reset)}],
 ["explicit encoder reset clears history",()=>{const a=make(cfg);a.encode(screen());assert(a.encode(screen(1,1,20,1,0,true)).events.length===0)}],
 ["invalid envelope never advances state",()=>{const a=make(cfg);a.encode(screen());const p=screen(1,1,20);p.features.receptors[0].rod=NaN;reject(()=>a.encode(p),/amplitude/);assert(a.status().lastSequence===0);assert(a.encode(screen(1,1,20)).events.length===2)}],
 ["reject wrong participant and stale sequence",()=>{const a=make(cfg);const p=screen();p.participant="other";reject(()=>a.encode(p),/envelope/);a.encode(screen());reject(()=>a.encode(screen()),/stale/);}],
 ["frequency mapping cannot silently drift",()=>{const a=make(cfg);reject(()=>a.encode(audio(0,0,0,1,90)),/mapping/);assert(a.encode(audio()).reset)}],
 ["absent offscreen receptor clears next rate",()=>{const a=make(cfg);a.encode(screen());const p=screen(1,1,20);p.features.receptors=[];assert(a.encode(p).events.length===2);assert(a.encode(screen(2,2,40)).events.length===0)}],
 ["duplicate destination and excessive rate rejected",()=>{reject(()=>make({...cfg,mapping:[mapping[0],mapping[0]]}),/mapping/);reject(()=>make({...cfg,maxRateHz:201}),/configuration/)}],
 ["bounded rate saturates",()=>{const a=make({...cfg,mapping:[{...mapping[0],gain:100}]});a.encode(screen());assert(a.encode(screen(1,1,100)).events.length===10)}]
 ];
}
for(const [name,fn] of neuralCases(createNeuralInput))test(name,fn);
