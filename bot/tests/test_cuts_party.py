"""Clock, privacy and scoring boundaries for the unranked Deep Cuts lobby."""
import json
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from club_store import Problem
from cuts_party import Rooms


def draw():
    return [dict(id=str(i), category='Game day', prompt=f'Play {i}',
                 answers={'Sean706': ['SeanAyy'], 'ColeWorld': ['Cole'], 'MvP': []})
            for i in range(7)]


def score(count, total):
    assert 1 <= count <= total
    return 99 if count == 1 else (5 if 100 * count >= 30 * total else 15)


class DeepCutsRooms(unittest.TestCase):
    def setUp(self):
        self.rooms = Rooms()
        self.now = 1700000000.25
        self.code = None
        self.code = self.act('host')['code']

    def act(self, op, user=1, **data):
        handle = 'Coach' if user == 1 else None
        return self.rooms.request('private-id-' + str(user), handle,
                                  dict({'op':op, 'code':self.code}, **data), draw, score, self.now)

    def start(self, seats=2):
        for user in range(2, seats+1):
            self.act('join', user)
        return self.act('start')

    def test_guest_join_host_controls_and_capacity(self):
        self.assertRegex(self.code, r'^[A-HJ-NP-Z2-9]{6}$')
        self.assertEqual(self.act('host')['code'], self.code)
        self.assertNotIn('question', self.act('poll'))
        with self.assertRaises(Problem):
            self.act('start')
        view = self.act('join', 2, code=' ' + self.code.lower() + ' ', handle='Coach')
        self.assertEqual([p['name'] for p in view['players']], ['Coach', 'Guest 1'])
        with self.assertRaises(Problem):
            self.act('start', 2, host=True)
        for user in range(3, 13):
            self.act('join', user)
        self.assertEqual(len(self.act('join', 12)['players']), 12)
        with self.assertRaises(Problem):
            self.act('join', 13)
        self.act('leave', 3)
        self.assertEqual(len({p['name'] for p in self.act('join', 13)['players']}), 12)
        self.act('leave')
        self.assertTrue(self.act('poll', 2)['host'])
        self.assertEqual(self.act('start', 2)['phase'], 'question')

    def test_canonical_picks_only_after_all_lock(self):
        view = self.start(4)
        self.assertEqual(view['until'], self.now + 25)
        self.assertEqual(view['question'], dict(category='Game day', prompt='Play 0'))
        self.act('lock', round=0, text='SeanAyy')
        self.act('lock', round=0, text='Cole')  # A retry cannot overwrite.
        self.act('lock', 2, round=0, text='Sean706')
        waiting = self.act('lock', 3, round=0, text='raw invalid guess')
        self.assertTrue(waiting['locked'])
        self.assertEqual(waiting['results'], [])
        self.assertEqual(waiting['yards'], 0)
        for secret in ('private-id-', 'Play 1', 'Sean', 'Cole', 'MvP', 'raw invalid guess'):
            self.assertNotIn(secret, json.dumps(waiting))
        result = self.act('lock', 4, round=0, text='Cole')
        self.assertEqual((result['phase'], result['until']), ('reveal', self.now+7))
        self.assertEqual([p['gain'] for p in result['players']], [5, 5, 0, 99])
        self.assertEqual([p['answer'] for p in result['players']], ['Sean706','Sean706','','ColeWorld'])
        self.assertNotIn('raw invalid guess', json.dumps(result))
        self.assertNotIn('SeanAyy', json.dumps(result))
        self.assertEqual(self.act('poll')['results'][0]['count'], 2)
        self.assertEqual(result['results'][0], dict(prompt='Play 0', category='Game day',
                         answer='ColeWorld', answers=['Sean706', 'ColeWorld', 'MvP'], count=1, total=4, yards=99))

    def test_timeout_reconnect_and_delayed_locks(self):
        view = self.start()
        self.act('lock', round=0, text='MvP')
        self.now += 10
        self.assertEqual(self.act('start')['until'], view['until'])
        self.assertTrue(self.act('join')['locked'])
        self.now += 15
        late = self.act('lock', 2, round=0, text='MvP')
        self.assertEqual(late['results'][0]['yards'], 0)
        self.assertEqual(self.act('poll')['yards'], 99)
        self.now += 7
        stale = self.act('lock', 2, round=0, text='Cole')
        self.assertEqual(stale['round'], 1)
        self.assertFalse(stale['locked'])
        self.assertNotIn('answer', stale['players'][0])
        self.now += 32*6
        done = self.act('poll')
        self.assertEqual((done['phase'], done['round'], done['until']), ('done', 6, 0))
        self.assertEqual([r['yards'] for r in done['results']], [99]+[0]*6)
        self.assertNotIn('question', done)
        self.now += 600
        with self.assertRaises(Problem):
            self.act('poll')

    def test_manual_leave_preserves_previous_lock_and_does_not_stall(self):
        self.start(3)
        self.act('lock', round=0, text='Sean706')
        self.act('leave')
        self.assertTrue(self.act('lock', 2, round=0, text='SeanAyy')['host'])
        self.assertEqual(self.act('lock', 3, round=0, text='')['phase'], 'reveal')
        self.assertEqual(self.act('poll', 2)['yards'], 5)
        self.now += 7
        self.act('lock', 2, round=1, text='MvP')
        self.act('leave', 3)
        self.assertEqual(self.act('poll', 2)['yards'], 104)
        self.act('leave', 2)
        self.assertFalse(self.rooms.rooms)

    def test_abandoned_lobby_and_expiry(self):
        self.now += 20
        self.act('join', 2)
        self.now += 26
        self.assertTrue(self.act('poll', 2)['host'])
        self.assertFalse(self.act('join')['host'])
        with patch('cuts_party.MAX_ROOMS', 1):
            with self.assertRaises(Problem):
                self.act('host', 3)
            self.now += 50
            self.assertNotEqual(self.act('host', 3)['code'], self.code)
            self.assertNotIn(self.code, self.rooms.rooms)

    def test_unauthorized_or_invalid_operations(self):
        self.start()
        for op in ('join', 'start', 'poll', 'leave', 'lock'):
            with self.assertRaises(Problem):
                self.act(op, 3, round=0, text='MvP')
        for code in (None, 10, [], '123', '１２３４５６'):
            with self.assertRaises(Problem):
                self.act('poll', code=code)
        for data in (dict(round=False), dict(round=-1), dict(round=1), dict(round=0, text=[]),
                     dict(round=0, text='X'*97), {}):
            with self.assertRaises(Problem):
                self.act('lock', **data)
        self.assertFalse(self.act('poll')['locked'])
