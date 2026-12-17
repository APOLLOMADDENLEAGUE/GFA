"""Exercise Club entry, server slot validation and reconnect payloads."""
import json
import sys
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace

ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'bot'))
from club import Club,load_local
from sevens import BOOK
import club_store as s

league=load_local(ROOT)


class Exhibitions(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.club=Club(SimpleNamespace(db_path=Path(tmp.name)/'test.db',admin_ids=[]))
        self.club.install(league,s.now())
        self.arena=self.club.arena
        self.features=self.club.catalog['showcase']

    def enter(self,token='',kind='demo',**data):
        req=dict(kind=kind,mode='seven',home='pink-kangaroos',team='fang',sevens=BOOK['version'])
        req.update(data)
        uid=self.arena.enter(token,req)
        return self.arena.games[uid]

    def accounts(self,n):
        with self.club.store.transaction() as db:
            for i in range(n):
                uid,_=s.create(db,'Sevens'+str(i),discord=str(i+1))
                token=s.session(db,uid,'discord')
                s.lineup_action(db,s.member(db,token),dict(team='pink-kangaroos',
                    cards=['I:csn','I:lunar']),league,'starter')
                yield token

    def test_all_features_use_real_players_without_altering_club_or_league(self):
        before=json.dumps([league.cards,league.season],sort_keys=True)
        self.assertEqual({'Weekly','Records','What If','Duos','Flashbacks','Honors'},{f['group'] for f in self.features})
        for row in self.features:
            with self.subTest(feature=row['id']):
                game=self.enter(feature=row['id'],slots=row['lineup'])
                self.assertFalse(game.fee)
                self.assertEqual(game.view(0,True)['sides'][0]['cards'],row['lineup'])
                self.assertEqual([c['id'] for c in game.seven.cards[0]],row['lineup'])
                self.assertEqual(len(set(row['lineup'])),7)
                self.assertTrue(all(k in self.club.catalog['cards'] for k in row['lineup']))
                game.tick(.05)
                self.assertEqual(game.finish(self.club.store,league)[0]['earned'],0)
        self.assertEqual(before,json.dumps([league.cards,league.season],sort_keys=True))
        with self.club.store.transaction() as db:
            for table in ('members','inventory','pending','journal','records','coach_cards'):
                self.assertFalse(db.execute('SELECT 1 FROM '+table).fetchone())

    def test_what_if_only_swaps_the_seven_published_players(self):
        view=self.enter(feature='what-if').view(0,True)
        slots=view['sides'][0]['cards']
        self.assertEqual([slots[i] for i in (0,1,4)],['I:csn','I:lunar','I:mvp'])
        slots[0],slots[6]=slots[6],slots[0]
        self.assertEqual(self.enter(feature='what-if',slots=slots).seven.cards[0][0]['id'],slots[0])
        for extra in [dict(slots=slots[:-1]),dict(slots=slots[1:]+['legend:eclipse']),
                      dict(paid=True),dict(variant='draft'),dict(drill='lab')]:
            with self.assertRaises(s.Problem):self.enter(feature='what-if',**extra)
        with self.assertRaises(s.Problem):self.enter(feature='records',slots=slots)

    def test_free_rules_are_room_specific(self):
        a,b,c,d=self.accounts(4)
        standard=self.enter(a,'quick')
        short=self.enter(b,'quick',rules='redzone',penalties=True,lockSlot=4)
        self.assertFalse(standard.playing or short.playing or short.penalties)
        self.arena.sockets[short.sides[0]['uid']]=object()
        game=self.enter(c,'quick',rules='redzone',lockSlot=0)
        self.assertIs(game,short)
        self.assertEqual(game.seven.locks,[4,0])
        self.assertEqual(game.seven.x,80)
        self.assertIs(self.enter(b,'resume'),short)
        self.assertFalse(standard.playing)
        with self.assertRaises(s.Problem):self.enter(d,'solo',rules='sudden',paid=True)
        with self.assertRaises(s.Problem):self.enter(d,'solo',lockSlot=7)
        with self.assertRaises(s.Problem):self.enter(d,'solo',feature='what-if')

    def test_private_host_controls_flags(self):
        a,b=self.accounts(2)
        host=self.enter(a,'private',rules='sudden',penalties=True)
        self.arena.sockets[host.sides[0]['uid']]=object()
        game=self.enter(b,'join',code=host.code,lockSlot=1)
        self.assertTrue(game.seven.penalties)
        self.assertEqual(game.seven.rules,'sudden')
        self.assertEqual(game.seven.locks,[None,1])
        self.assertTrue(all('assetIds' not in side for side in game.view(1,True)['sides']))
