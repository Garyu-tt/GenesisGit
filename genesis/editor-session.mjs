// SPDX-License-Identifier: MIT
// Pure adapter. Caller must authorize the project and resolve an immutable commit before calling. Input is parsed JSON.
export function createEditorSession({projectId,commitSha,graph},projectGraph){
  if(!Number.isSafeInteger(projectId)||projectId<1)throw new TypeError("projectId");
  if(typeof commitSha!=="string"||! /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(commitSha))throw new TypeError("commitSha");
  if(!graph||graph.schema!=="mechanicus.universal-graph/1"||graph.schemaVersion!==1||!["genesis","neural"].includes(graph.domain))throw new TypeError("genome graph");
  if(typeof projectGraph!=="function")throw new TypeError("projection provider");
  const projection=projectGraph(JSON.parse(JSON.stringify(graph)));
  if(!projection||projection.mode!=="read-only"||projection.source?.graphId!==graph.id||projection.source?.revision!==graph.revision||projection.source?.domain!==graph.domain||Object.hasOwn(projection,"flows"))throw new TypeError("projection contract");
  return {schema:"genesis.editor-session/1",projectId,commitSha,graphPath:"connectome/graph.json",mode:"read-only",projection};
}
