import test from 'node:test';
import {createNeuralTimeline} from './neural-timeline.mjs';
function timelineCases(make){
 const assert=(v,m="assertion")=>{if(!v)throw Error(m)};
 const reject=(f,p)=>{let e;try{f()}catch(x){e=x}assert(e&&p.test(e.message),"expected "+p+" got "+e)};
 const cfg={leaseId:"lease-1",participant:"wisp-001"};
 const batch=(kind,sequence,streamSequence,start,end,events=[],reset=false)=>({schema:"genesis.neural-input/1",...cfg,kind,sequence,streamSequence,windowStartMs:start,windowEndMs:end,events,reset,sourceDigest:"sha256:"+"a".repeat(64)});
 const event=(target,timeMs)=>({target,timeMs});
 const start=a=>{a.accept(batch("screen",0,0,0,0,[],true));a.accept(batch("audio",1,0,0,0,[],true));};
 return [
 ["hold visual events until audio watermark",()=>{const a=make(cfg);start(a);const r=a.accept(batch("screen",2,1,0,30,[event(1,10),event(1,20),event(1,30)]));assert(r.events.length===0&&r.bufferedEvents===3&&r.watermarkMs===0);}],
 ["merge overlapping windows in causal order",()=>{const a=make(cfg);start(a);a.accept(batch("screen",2,1,0,30,[event(1,10),event(1,20),event(1,30)]));const r=a.accept(batch("audio",3,1,0,25,[event(2,5),event(2,15),event(2,25)]));assert(JSON.stringify(r.events.map(e=>e.timeMs))===JSON.stringify([5,10,15,20,25]));assert(r.bufferedEvents===1&&r.watermarkMs===25);const q=a.accept(batch("audio",4,2,25,40,[event(2,35)]));assert(q.events.length===1&&q.events[0].timeMs===30&&q.bufferedEvents===1);}],
 ["first stream alone cannot advance common watermark",()=>{const a=make(cfg);a.accept(batch("screen",0,0,0,0,[],true));const r=a.accept(batch("screen",1,1,0,20,[event(1,10)]));assert(r.watermarkMs===null&&r.bufferedEvents===1);}],
 ["reject invalid windows without state change",()=>{const a=make(cfg);start(a);reject(()=>a.accept(batch("screen",2,1,1,20,[event(1,10)])),/continuity/);reject(()=>a.accept(batch("screen",2,1,0,20,[event(1,21)])),/outside/);assert(a.status().lastSequence===1);assert(a.accept(batch("screen",2,1,0,20)).bufferedEvents===0);}],
 ["explicit discontinuity can advance watermark without invented spikes",()=>{const a=make(cfg);start(a);a.accept(batch("screen",2,1,0,20,[event(1,10)]));const r=a.accept(batch("audio",3,3,50,50,[],true));assert(r.events.length===1&&r.watermarkMs===20);}],
 ["bounded buffer rejects atomically",()=>{const a=make({...cfg,maxBufferedEvents:1});start(a);reject(()=>a.accept(batch("screen",2,1,0,20,[event(1,10),event(1,20)])),/backpressure/);assert(a.status().lastSequence===1&&a.status().bufferedEvents===0);}],
 ["single configured stream can emit immediately",()=>{const a=make({...cfg,streams:["screen"]});a.accept(batch("screen",0,0,0,0,[],true));assert(a.accept(batch("screen",1,1,0,20,[event(1,10)])).events.length===1);}],
 ["wrong identity and replay are rejected",()=>{const a=make(cfg);start(a);reject(()=>a.accept({...batch("screen",2,1,0,20),participant:"other"}),/batch/);reject(()=>a.accept(batch("screen",1,1,0,20)),/batch/);assert(a.status().lastSequence===1);}]
 ];
}
for(const [name,fn] of timelineCases(createNeuralTimeline))test(name,fn);
