// SPDX-License-Identifier: MIT
import {openSensoryStack} from './sensory-stack.mjs';
import {createNeuralInput} from './neural-input.mjs';
import {createNeuralTimeline} from './neural-timeline.mjs';

// Trusted in-process composition only. The receiver must atomically accept the
// complete timeline batch or fail the lease. A true return is not a hardware ACK.
export function openNeuralSensoryStack({
  gateway, bodyActor, leaseId, participant, mapping, vision, hearing,
  streams=['screen','audio'], maxRateHz=120, maxGapMs=100,
  maxBufferedEvents=32768, deliver, onFault
}) {
  if(typeof deliver!=='function'||typeof onFault!=='function')throw TypeError('providers required');
  const input=createNeuralInput({leaseId,participant,mapping,maxRateHz,maxGapMs});
  const timeline=createNeuralTimeline({leaseId,participant,streams,maxBufferedEvents});
  const activeStreams=[...streams];
  const stack=openSensoryStack({
    gateway,bodyActor,leaseId,vision,hearing,onFault,
    deliver(envelope){
      const batch=input.encode(envelope);
      const ordered=timeline.accept(batch);
      return deliver(ordered)===true;
    }
  });
  return {
    accept(packet,payload){
      if(!activeStreams.includes(packet?.kind))throw TypeError('inactive sensory stream');
      return stack.accept(packet,payload);
    },
    status(){return {ingress:stack.status(),input:input.status(),timeline:timeline.status()};}
  };
}
