// SPDX-License-Identifier: MIT
import { createEditorSession } from './editor-session.mjs';
import { createReadOnlyProjection } from './vendor/adamantium/editor-projection.mjs';

// The caller must enforce project read access and load the graph from the exact
// authorized repository commit. This offline boundary grants no permission.
export function openGenomeProjection(input) {
  return createEditorSession(input, createReadOnlyProjection);
}
