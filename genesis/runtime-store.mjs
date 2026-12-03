// SPDX-License-Identifier: MIT
import { DatabaseSync } from 'node:sqlite';

// Trusted local database, single-row atomic CAS across processes. Not an authenticated API.
export function openRuntimeStore(path) {
  const db = new DatabaseSync(path);
  db.exec('PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;');
  db.exec('CREATE TABLE IF NOT EXISTS genesis_matches (id TEXT PRIMARY KEY, project_id INTEGER NOT NULL, payload TEXT NOT NULL) STRICT;');
  const get = db.prepare('SELECT payload FROM genesis_matches WHERE id=?');
  const list = db.prepare('SELECT payload FROM genesis_matches WHERE project_id=? ORDER BY id');
  const insert = db.prepare('INSERT INTO genesis_matches(id,project_id,payload) VALUES(?,?,?)');
  const replace = db.prepare('UPDATE genesis_matches SET payload=? WHERE id=? AND project_id=? AND payload=?');
  return {
    get(id) { const row=get.get(id); return row ? JSON.parse(row.payload) : undefined; },
    list(projectId) { return list.all(projectId).map(row=>JSON.parse(row.payload)); },
    insert(j) { insert.run(j.id,j.projectId,JSON.stringify(j)); },
    replace(old,j) {
      if (old.id!==j.id || old.projectId!==j.projectId) throw Error('identity change');
      if (replace.run(JSON.stringify(j),j.id,j.projectId,JSON.stringify(old)).changes!==1) throw Error('storage conflict');
    },
    close() { db.close(); }
  };
}
