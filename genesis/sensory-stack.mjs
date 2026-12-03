// SPDX-License-Identifier: MIT
import { createHash } from 'node:crypto';
import { createRetina } from './retina.mjs';
import { createCochlea } from './cochlea.mjs';
import { createSensoryIngress } from './sensory-ingress.mjs';

export const sha256 = bytes => 'sha256:' + createHash('sha256').update(bytes).digest('hex');

// Instantiate exactly once for a fresh authorized body lease. The caller owns
// authentication, capture, lease fencing and motor release on fault.
export function openSensoryStack({ gateway, bodyActor, leaseId, deliver, onFault, vision, hearing }) {
  return createSensoryIngress({
    gateway, bodyActor, leaseId, deliver, onFault,
    retina: createRetina(vision),
    cochlea: createCochlea(hearing),
    digest: sha256
  });
}
