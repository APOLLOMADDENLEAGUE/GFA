"""Deep Cuts solo games against the real Club database and a controlled clock."""
from datetime import datetime
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import club_store as s
from deep_cuts import EAST, Game, yards


class DeepCutsSolo(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.now = datetime(2026, 3, 8, tzinfo=EAST).timestamp()
        clock = patch.object(s, 'now', lambda: int(self.now))
        clock.start()
        self.addCleanup(clock.stop)
        self.store = s.Store(Path(tmp.name) / 'club.db')
        self.game = Game(self.store)
        self.users = {}
        with self.store.transaction() as db:
            for name in ('First', 'Second'):
                uid, _ = s.create(db, name, discord=name)
                self.users[name] = dict(id=uid, handle=name)
        categories = ['Rosters', 'Offense', 'Teams', 'Game day', 'Throwbacks', 'Defense', 'Awards']
        self.bank = [dict(id=str(i), category=c, prompt=f'Question {i}',
                          answers={'CSN': ['Chazz'], 'Sean706': ['SeanAyy'], f'Choice {i}': []})
                     for i, c in enumerate(categories)]

    def act(self, op, who='First', **fields):
        with self.store.transaction() as db:
            return self.game.request(db, self.users.get(who), dict(op=op, guest=who, **fields),
                                     self.bank, self.now)

    def answer(self, state, who='First', text='CSN', **fields):
        data = {k: state[k] for k in ('mode', 'session', 'round')}
        return self.act('submit', who, text=text, **{**data, **fields})

    def finish(self, who='First', text='CSN', mode='daily'):
        state = self.act(mode, who)
        for _ in range(state['round'], 7):
            state = self.answer(state, who, text)
        self.assertTrue(state['done'])
        self.assertIsNone(state['question'])
        return state

    def test_unique_and_exact_percentage_boundaries(self):
        self.assertEqual(yards(0, 0), 0)
        self.assertEqual(yards(1, 1), 99)
        self.assertEqual([yards(n, 200) for n in (0, 1, 2, 3, 4, 9, 10, 29, 30, 59, 60, 200)],
                         [0, 99, 85, 85, 60, 60, 35, 35, 15, 15, 5, 5])

    def test_pinned_answer_key_and_no_unplayed_answers(self):
        start = self.act('daily')
        self.assertEqual(set(start['question']), {'category', 'prompt'})
        self.assertNotIn('CSN', json.dumps(start))
        self.assertNotIn('Question 1', json.dumps(start))
        self.game = Game(self.store)
        self.bank[0].update(prompt='New roster', answers={'Other': []})
        self.assertEqual(self.act('daily', 'Second')['question'], start['question'])
        after = self.answer(start, text='Chazz')
        self.assertEqual(after['results'][0]['answer'], 'CSN')
        self.assertIn('Choice 0', after['results'][0]['answers'])
        self.assertNotIn('Choice 1', json.dumps(after))
        self.game = Game(self.store)
        self.assertEqual(after['results'], self.act('daily')['results'])

    def test_server_owns_score_and_rejects_out_of_sequence_submissions(self):
        start = self.act('daily')
        for fields in [dict(round=1), dict(round=False), dict(session='wrong'), dict(mode='room'),
                       dict(text=['CSN']), dict(text='X'*97)]:
            with self.assertRaises(s.Problem):
                self.answer(start, **fields)
        issued = self.answer(start, text='unknown raw answer', yards=99, earned=50, owner=2)
        self.assertNotIn('unknown raw answer', json.dumps(issued))
        self.assertEqual((issued['round'], issued['yards'], issued['earned']), (1, 0, 0))
        with self.assertRaises(s.Problem):
            self.answer(start)
        self.assertEqual(self.act('home', 'Second')['played'], 0)
        self.assertEqual(self.finish(text='')['earned'], 0)

    def test_alias_reprices_prior_entries_and_tied_board_without_guest_votes(self):
        self.assertEqual(self.finish()['yards'], 693)
        with self.assertRaises(s.Problem):
            self.act('daily', 'not-a-guest-key')
        guest = self.finish('a'*32)
        self.assertFalse(guest['ranked'])
        self.assertEqual((guest['earned'], guest['balance']), (0, None))
        self.assertEqual(self.act('home', 'b'*32)['played'], 0)
        self.assertEqual(self.act('board')['daily'][0]['yards'], 693)
        self.answer(self.act('daily', 'Second'), 'Second', 'Chazz')
        board = self.act('board')['daily']
        self.assertEqual([(row['handle'], row['yards']) for row in board], [('First', 599)])
        self.finish('Second', 'Chazz')
        self.assertEqual(self.act('daily')['yards'], 35)
        self.assertEqual([(r['place'], r['yards'], r['me']) for r in self.act('board')['daily']],
                         [(1, 35, True), (1, 35, False)])

    def test_active_guest_streak_survives_daily_cleanup(self):
        for n in range(1, 6):
            result = self.finish('c'*32)
            self.assertEqual(result['profile']['streak'], n)
            self.now = result['reset']
        self.assertEqual(self.act('board')['alltime'], [])

    def test_arcade_cap_and_exactly_once_completion(self):
        with self.store.transaction() as db:
            s.move(db, self.users['First']['id'], 288, 'Arcade reward', 'other-game')
        state = self.act('daily')
        for _ in range(6):
            state = self.answer(state)
        self.assertEqual(state['balance'], s.START + 288)
        final = self.answer(state)
        self.assertEqual((final['earned'], final['balance']), (12, s.START + 300))
        with self.assertRaises(s.Problem):
            self.answer(state)
        self.game = Game(self.store)
        saved = self.act('daily')
        self.assertEqual(saved['balance'], final['balance'])
        self.assertEqual(saved['profile'], dict(games=1, correct=7, perfect=1, streak=1))

    def test_eastern_midnight_streaks_and_frozen_standings(self):
        first = self.finish()
        self.assertEqual(first['reset'] - self.now, 23*3600)
        self.now = first['reset'] - .01
        old = self.act('daily', 'Second')
        self.now = first['reset']
        with self.assertRaises(s.Problem):
            self.answer(old, 'Second')
        self.assertEqual(self.act('home')['profile']['streak'], 1)
        second = self.finish()
        self.assertEqual((second['earned'], second['profile']['streak']), (50, 2))
        boards = self.act('board')
        self.assertEqual(boards['yesterday'][0]['yards'], 693)
        self.assertEqual(boards['alltime'][0]['yards'], 1386)
        self.now += 2*86400
        self.assertEqual(self.act('home')['profile']['streak'], 0)
        self.assertEqual(self.finish()['profile']['streak'], 1)
        self.now = datetime(2026, 11, 1, tzinfo=EAST).timestamp()
        self.assertEqual(self.act('home')['reset'] - self.now, 25*3600)

    def test_unlimited_replays_are_isolated_and_cannot_stuff_the_vote(self):
        start = self.act('unlimited')
        with self.assertRaises(s.Problem):
            self.answer(start, 'Second')
        self.act('unlimited', new=True)
        with self.assertRaises(s.Problem):
            self.answer(start)
        first = self.finish(mode='unlimited')
        self.assertEqual((first['balance'], first['profile']['streak']), (s.START, 0))
        replay = self.answer(self.act('unlimited', new=True), text='SeanAyy')
        self.assertEqual(replay['results'][0]['total'], 1)
        other = self.answer(self.act('unlimited', 'Second'), 'Second', 'Chazz')
        self.assertEqual((other['yards'], other['results'][0]['count']), (5, 2))
        self.assertEqual(self.act('board')['alltime'], [])
        self.assertEqual(self.answer(self.act('daily'))['yards'], 99)
        self.now += 3601
        with self.assertRaises(s.Problem):
            self.answer(replay)
