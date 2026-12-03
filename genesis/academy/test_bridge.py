import json
import tempfile
import unittest
import urllib.parse
from pathlib import Path
from unittest.mock import MagicMock, Mock
from bridge import Academy, BridgeError, MoodleClient


class Tests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.academy = Academy(Path(self.tmp.name) / 'local.sqlite')
        self.task = dict(id='typing-01', curriculum='v1', rubric='exact-text-v1', mode='unaided', expected='hello')

    def grade(self, student='a', event='1', text='hello', checkpoint=None):
        return self.academy.assess(student=student, event=event, task=self.task,
                                   observation={'text': text}, checkpoint=checkpoint)

    def test_pass_and_fail(self):
        self.assertTrue(self.grade()['passed'])
        self.assertFalse(self.grade(event='2', text='wrong')['passed'])

    def test_retry_and_conflict(self):
        self.assertEqual(self.grade(), self.grade())
        self.assertEqual(len(self.academy.history('a')), 1)
        with self.assertRaises(BridgeError):
            self.grade(text='changed')

    def test_student_partition(self):
        self.grade()
        self.assertEqual(self.academy.history('b'), [])
        self.grade(student='b', text='wrong')
        self.assertFalse(self.academy.history('b')[0]['passed'])
        self.assertTrue(self.academy.history('a')[0]['passed'])

    def test_checkpoint(self):
        self.assertEqual(self.grade(checkpoint='a'*64)['checkpoint'], 'a'*64)
        with self.assertRaises(ValueError):
            self.grade(event='2', checkpoint='not-a-hash')

    def test_persistence(self):
        self.grade()
        reopened = Academy(self.academy.path)
        self.assertEqual(len(reopened.history('a')), 1)

    def test_moodle_request(self):
        client = MoodleClient('https://school.invalid', 'secret')
        client._opener = MagicMock()
        response = client._opener.open.return_value.__enter__.return_value = Mock()
        response.read.return_value = json.dumps([dict(cmid=1,type='page',name='Lesson')]).encode()
        self.assertEqual(client.activities(3)[0]['cmid'], 1)
        request = client._opener.open.call_args.args[0]
        self.assertNotIn('secret', request.full_url)
        self.assertEqual(urllib.parse.parse_qs(request.data.decode())['courseid'], ['3'])
        response.read.return_value = b'{"exception":"denied"}'
        with self.assertRaises(BridgeError):
            client.activities(3)

    def test_invalid_input(self):
        with self.assertRaises(ValueError):
            MoodleClient('http://school.invalid','secret')
        self.task['mode'] = 'unknown'
        with self.assertRaises(ValueError):
            self.grade()


if __name__ == '__main__':
    unittest.main()
