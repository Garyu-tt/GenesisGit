// SPDX-License-Identifier: MIT
// Empirical observations are not automatically runtime parameters.
const kinds={spike_rate:'Hz',inter_spike_interval:'ms',oscillation_frequency:'Hz',burst_duration:'ms',signal_correlation:'1'};
const modalities=new Set(['mea','intracellular','eeg','ecog','simulation']);
const text=(x,max=200)=>typeof x==='string'&&x.trim().length>0&&x.length<=max&&!/[\x00-\x1f]/.test(x);
const digest=x=>typeof x==='string'&&/^sha256:[a-f0-9]{64}$/.test(x);
const exact=(x,keys)=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
export function validateNeuroprofile(p){
  if(!exact(p,['schema','dataset','analysis','modality','preparation','samplingHz','observations'])||p.schema!=='genesis.neuroprofile/1'||!modalities.has(p.modality)||!text(p.preparation)||!Number.isFinite(p.samplingHz)||p.samplingHz<=0)throw TypeError('invalid profile');
  if(!exact(p.dataset,['id','digest','license'])||!text(p.dataset.id)||!digest(p.dataset.digest)||!text(p.dataset.license))throw TypeError('dataset provenance');
  if(!exact(p.analysis,['method','digest'])||!text(p.analysis.method)||!digest(p.analysis.digest))throw TypeError('analysis provenance');
  if(!Array.isArray(p.observations)||p.observations.length<1||p.observations.length>1024)throw TypeError('observations');
  for(const o of p.observations){
    if(!exact(o,['kind','unit','region','n','estimate','lower','upper'])||!Object.hasOwn(kinds,o.kind)||kinds[o.kind]!==o.unit||!text(o.region)||!Number.isSafeInteger(o.n)||o.n<1||![o.estimate,o.lower,o.upper].every(Number.isFinite)||o.lower>o.estimate||o.estimate>o.upper)throw TypeError('invalid observation');
    if(o.kind==='signal_correlation'?o.lower< -1||o.upper>1:o.lower<0)throw TypeError('observation range');
    if(['eeg','ecog'].includes(p.modality)&&['spike_rate','inter_spike_interval'].includes(o.kind))throw TypeError('modality does not establish single-unit spikes');
    if(o.kind==='oscillation_frequency'&&o.upper>p.samplingHz/2)throw TypeError('Nyquist bound');
  }
  return JSON.parse(JSON.stringify(p));
}
