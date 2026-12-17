"""Exercises the six solo variants through the same admission and score path as online."""
import sys
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch
import random
ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'bot'))
from club import load_local
from club_games import Arena, BOOK
from club_store import Problem
import extra_modes


class Modes(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.league=load_local(ROOT)
        cls.data=extra_modes.catalog(cls.league)

    def setUp(self):
        rng=patch('sevens.R',random.Random(345))
        rng.start()
        self.addCleanup(rng.stop)
        self.arena=Arena(SimpleNamespace(league=self.league,catalog={'extraModes':self.data}))

    def play(self,variant,**kwargs):
        d=dict(mode='seven',kind='demo',home='pink-kangaroos',team='fang',
               variant=variant,sevens=BOOK['version'])
        d.update(kwargs)
        uid=self.arena.enter('',d)
        return self.arena.games[uid]

    def test_moments(self):
        for story in self.data['moments']:
            match=self.play('moment',home=story['home'],team=story['team'],story=story['id'])
            frame=match.view(0,True)
            self.assertEqual((frame['score'],frame['attack'],frame['time'],frame['q']),
                             (story['score'],story['attack'],story['time'],4))
            match.seven.score[0]+=6
            self.assertNotEqual(match.seven.score,story['score'])
        self.assertEqual(self.data['moments'][0]['score'],[35,39])
        with self.assertRaises(Problem):self.play('moment',story='i-r01-g01')

    def test_variants_have_no_cost_records_or_inputs_to_other_modes(self):
        for args in ({'paid':True},{'drill':'duel'},{'kind':'quick'},{'showcase':'rift'}):
            with self.assertRaises(Problem):self.play('mayhem',**args)
        with self.assertRaises(Problem):self.play('not-a-mode')
        m=self.play('night')
        g=m.seven
        self.assertEqual(g.timeouts,[1,1])
        self.assertEqual(m.view(0,True)['sides'][0]['neon'],'cyan')
        self.assertEqual(m.view(0,True)['venue'],'tokyo')
        g.score=[21,0]
        g.whistle('TD','try')
        m.tick(.6)
        self.assertTrue(m.done)
        result=m.finish(None,None)[0]
        self.assertEqual((result['reward'],result['earned']),('ultraviolet',0))
        self.assertNotIn('reward',m.finish(None,None,0)[0])

    def test_both_mayhem_squads_precharged(self):
        for lineup in range(3):
            g=self.play('mayhem',lineup=lineup).seven
            self.assertEqual(g.period,18)
            g.huddle()
            for s in range(2):
                for i,abilities in enumerate(g.abilities[s]):
                    self.assertTrue(abilities)
                    for name in abilities:self.assertTrue(g.charged(s,i,name))
            g.snap()
            g.input(0,'throw',1)
            self.assertTrue(g.triggered)

    def test_draft_and_gauntlet_streaks(self):
        self.assertEqual(sorted(s['ovr'] for s in self.data['ladder']),[s['ovr'] for s in self.data['ladder']])
        for mode in ('draft','gauntlet'):
            ticket=None
            roster=None
            for step in self.data['ladder']:
                m=self.play(mode,seed=1234,picks=[0,1,2,0,1,0,2],continuation=ticket)
                f=m.view(0,True)
                if roster is None:roster=f['sides'][0]['cards']
                self.assertEqual(f['sides'][0]['cards'],roster)
                self.assertEqual(f['sides'][1]['team'],step['team'])
                if ticket:
                    with self.assertRaises(Problem):self.play(mode,continuation=ticket)
                m.winner=0
                final=m.finish(None,None)[0]
                ticket=final.get('continuation')
                self.assertEqual(bool(ticket),not step.get('boss'))
            self.assertCountEqual(f['sides'][1]['cards'],extra_modes.BOSS)
        with self.assertRaises(Problem):self.play('draft',picks=[1]*6,seed=12)
        with self.assertRaises(Problem):self.play('draft',picks=[3]*7,seed=32)
        self.assertNotIn('continuation',self.play('gauntlet').finish(None,None,0)[0])

    def test_yard_four_exactly(self):
        m=self.play('yard')
        g=m.seven
        f=m.view(0,True)
        self.assertEqual([len(a['cards']) for a in f['sides']],[4,4])
        self.assertEqual((len(g.o),len(g.d),g.stage,g.x),(4,4,'huddle',40))
        g.input(1,'select',6)
        g.input(0,'meter')
        self.assertEqual((g.selected,g.meter),(0,None))
        g.snap()
        self.assertEqual(g.blocks,{})
        g.input(0,'throw',1)
        for _ in range(18):g.tick(.05)
        g.end('Touchdown',100)
        g.advance()
        self.assertTrue(g.trying)
        self.assertEqual((g.x,g.stage),(98,'huddle'))
        g.end('Incomplete')
        g.advance()
        self.assertEqual((g.attack,g.x),(1,40))
        g.end('Picked',turn=5)
        g.advance()
        self.assertEqual((g.attack,g.x),(0,40))

    def test_play_to_completion(self):
        for variant,options in [('yard',{}),('mayhem',{}),('night',{}),
               ('gauntlet',{}),('draft',dict(seed=4321,picks=[0]*7)),
               ('moment',dict(home='fang',team='ghost',story='i-r04-g03'))]:
            m=self.play(variant,**options)
            g=m.seven
            for step in range(12000):
                if m.done:break
                if g.stage=='huddle' and not g.attack:
                    m.input(0,dict(op='play',n=1 if step%3 else 6))
                    m.input(0,dict(op='snap'))
                if g.stage=='live' and not g.attack and not g.returning and g.t>1:
                    m.input(0,dict(op='throw',n=1))
                m.tick(.1)
                f=m.view(0)
                if variant=='yard':
                    self.assertEqual((len(f['d']),len(f['o'])),(4,4))
                    self.assertNotIn(f['stage'],('try','flight','kickoff'))
            self.assertTrue(m.done,variant)
            self.assertEqual(m.finish(None,None)[0]['earned'],0)
