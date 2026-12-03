"""Local trusted Academy orchestration; not a public HTTP service."""
import hashlib
import json
import sqlite3
import urllib.parse
import urllib.request
from contextlib import closing


class BridgeError(Exception):
    pass


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        raise BridgeError('Moodle redirect refused')


class MoodleClient:
    def __init__(self, base_url, token):
        u = urllib.parse.urlsplit(base_url)
        if u.scheme != 'https' or not u.hostname or u.username or u.password or u.query or u.fragment:
            raise ValueError('Expected trusted HTTPS Moodle base URL')
        if not token:
            raise ValueError('Missing student token')
        self.url = base_url.rstrip('/') + '/webservice/rest/server.php'
        self._token = token
        self._opener = urllib.request.build_opener(NoRedirect())

    def activities(self, course_id):
        if type(course_id) is not int or course_id <= 0:
            raise ValueError('Invalid course ID')
        body = urllib.parse.urlencode(dict(wstoken=self._token, moodlewsrestformat='json',
            wsfunction='local_genesisacademy_get_activities', courseid=course_id)).encode()
        req = urllib.request.Request(self.url, data=body)
        try:
            with self._opener.open(req, timeout=15) as response:
                raw = response.read(1048577)
            if len(raw) > 1048576:
                raise BridgeError('Moodle response exceeds limit')
            data = json.loads(raw)
        except (OSError, ValueError) as exc:
            raise BridgeError('Moodle request failed') from None
        if not isinstance(data, list) or any(not isinstance(x, dict) or
                type(x.get('cmid')) is not int or x['cmid'] <= 0 or
                not isinstance(x.get('name'), str) or not isinstance(x.get('type'), str) for x in data):
            raise BridgeError('Invalid Moodle activity response')
        return data


def canonical(value):
    return json.dumps(value, sort_keys=True, separators=(',', ':'), allow_nan=False, ensure_ascii=False)


class Academy:
    """One trusted orchestrator; the student receives tasks, never this object or the DB."""
    def __init__(self, path):
        self.path = path
        with closing(sqlite3.connect(path)) as db, db:
            db.execute('CREATE TABLE IF NOT EXISTS attempts (student TEXT NOT NULL, event TEXT NOT NULL, '
                       'fingerprint TEXT NOT NULL, result TEXT NOT NULL, PRIMARY KEY(student,event))')

    def assess(self, *, student, event, task, observation, checkpoint=None):
        # task and observation must originate in the trusted scheduler/lab, not student claims.
        for value in (student, event):
            if not isinstance(value, str) or not 1 <= len(value) <= 128:
                raise ValueError('Invalid identifier')
        if task['mode'] not in ('unaided', 'tools', 'llm-assisted'):
            raise ValueError('Invalid exam mode')
        if task['rubric'] != 'exact-text-v1':
            raise ValueError('Unknown rubric')
        expected, observed = task['expected'], observation['text']
        if not isinstance(expected, str) or not isinstance(observed, str):
            raise ValueError('Expected text evidence')
        if checkpoint is not None and (not isinstance(checkpoint, str) or len(checkpoint) != 64 or
                any(c not in '0123456789abcdef' for c in checkpoint)):
            raise ValueError('Expected SHA-256 checkpoint reference')
        payload = canonical([task, observation, checkpoint])
        if len(payload.encode()) > 65536:
            raise ValueError('Evidence exceeds limit')
        fingerprint = hashlib.sha256(payload.encode()).hexdigest()
        result = dict(task=task['id'], curriculum=task['curriculum'], rubric=task['rubric'],
                      mode=task['mode'], passed=expected == observed, checkpoint=checkpoint,
                      evidence_sha256=hashlib.sha256(canonical(observation).encode()).hexdigest())
        with closing(sqlite3.connect(self.path, timeout=10)) as db, db:
            db.execute('BEGIN IMMEDIATE')
            old = db.execute('SELECT fingerprint,result FROM attempts WHERE student=? AND event=?',
                             (student, event)).fetchone()
            if old:
                if old[0] != fingerprint:
                    raise BridgeError('Conflicting retry')
                return json.loads(old[1])
            db.execute('INSERT INTO attempts VALUES (?,?,?,?)', (student,event,fingerprint,canonical(result)))
        return result

    def history(self, student):
        # Caller must be a trusted orchestrator with an authenticated student binding.
        with closing(sqlite3.connect(self.path)) as db:
            return [json.loads(r[0]) for r in db.execute(
                'SELECT result FROM attempts WHERE student=? ORDER BY rowid', (student,))]
