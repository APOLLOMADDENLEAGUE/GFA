"""Combination plays exercise real snaps and catches, not account state."""
from copy import deepcopy
import json
import random
import sys
from pathlib import Path
import unittest
from unittest.mock import patch

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from sevens import BOOK, Seven
from pairs import lineup
from extra_modes import Schoolyard
from test_sevens_balance import squad


def side(names):
    team=squad()
    team['lockedSlots']=True
    for c,name in zip(team['players'],names):c['name']=name
    return team


def game(names,opponents=(),cls=Seven):
    g=cls([side(names),side(opponents)],False)
    g.kickoff(0,'First possession')
    g.huddle()
    return g


def state(g,key,side=0):
    return next(p['state'] for p in g.view(side)['pairs'] if p['id']==key)


def catch(g,i=1):
    g.snap()
    g.d=[[96,25] for _ in g.d]
    g.blocks.clear()
    g.conditions.update(wind=0,amount=0)
    g.input(g.attack,'throw',i)
    for _ in range(45):
        if not g.ball:break
        g.tick(.05)
    assert g.catch_slot==i,(g.note,g.catch_slot)
    g.end('Tackled',g.o[i][0])
    g.advance()


class Combinations(unittest.TestCase):
    def setUp(self):
        rng=patch('sevens.R',random.Random(214))
        rng.start()
        self.addCleanup(rng.stop)

    def test_aliases_are_exact_and_first_eligible_slot_wins(self):
        self.assertEqual(set(BOOK['pairs']),{'thunder','hexxed','chip','dna'})
        self.assertEqual(lineup(side(['Cole','Chazz','ICCZZ','CSN'])['players']),
                         {'thunder':(0,1),'chip':(2,1)})
        self.assertEqual(lineup(side(['Other','mVp','DongFrog','Dongabe'])['players']),
                         {'hexxed':(1,2)})
        self.assertFalse(lineup(side(['MvP','Dongabe','WR','WR','dong'])['players']))
        self.assertFalse(lineup(side(['Icczz','CSN'])['players']))
        self.assertFalse(lineup(side(['Seen','Kreck'])['players']))

    def test_thunder_requires_its_receiver_and_never_changes_ratings(self):
        g=game(['ColeWorld','CSN','WR','WR'],['ColeWorld','Chazz'])
        before=deepcopy(g.cards)
        catch(g,2)
        self.assertEqual(state(g,'thunder'),'charging')
        catch(g)
        self.assertEqual(state(g,'thunder'),'ready')
        self.assertEqual(state(g,'thunder',1),'charging')
        g.snap()
        g.input(0,'throw',2)
        self.assertFalse(g.view(1)['pairFx'])
        g.huddle()
        g.snap()
        g.input(0,'throw',1)
        self.assertEqual(g.arc,2)
        self.assertEqual(state(g,'thunder'),'active')
        self.assertEqual(g.view(0)['pairFx'],g.view(1)['pairFx'])
        self.assertEqual(g.view(1)['pairFx'][0]['id'],'thunder')
        g.huddle()
        catch(g)
        self.assertEqual(state(g,'thunder'),'spent')
        g.snap()
        g.input(0,'throw',1)
        self.assertEqual(g.view(0)['pairFx'],[])
        self.assertEqual(g.cards,before)

    def test_free_aim_alley_oop_improves_reach_without_claiming_a_catch(self):
        g=game(['Other','Chazz','Cole'])
        catch(g)
        g.snap()
        g.conditions.update(wind=0,amount=0)
        g.d=[[96,25] for _ in g.d]
        g.blocks.clear()
        g.input(0,'aim',data={'x':g.x+6,'y':6})
        self.assertEqual(g.view(0)['pairFx'][0]['id'],'thunder')
        self.assertEqual(g.stats[0]['completions'],1)
        with patch.object(g,'catch_matchup',wraps=g.catch_matchup) as contest:
            for _ in range(30):
                if not g.ball:break
                g.tick(.05)
            self.assertEqual(contest.call_args.args[-2:],(1.45,.13))

    def test_hex_preserves_custom_routes_and_fools_only_ai_briefly(self):
        g=game(['MvP','dong'])
        catch(g)
        self.assertEqual(state(g,'hexxed'),'ready')
        g.input(0,'play',1)
        g.input(0,'route',1,dict(points=[[12,10]]))
        g.snap()
        self.assertEqual(state(g,'hexxed'),'ready')
        self.assertEqual(g.paths[0],[[g.x+12,10]])
        g.huddle()
        g.input(0,'play',1)
        preview=g.view(0)['routes']
        self.assertEqual(g.view(1)['routes'],[])
        self.assertEqual(g.view(1)['pairFx'],[])
        self.assertEqual(len(preview[0]),3)
        g.snap()
        self.assertEqual(g.paths,preview)
        self.assertEqual(state(g,'hexxed'),'active')
        g.t=.8
        seen=deepcopy(g.origins)
        self.assertEqual(g.combos.decoy(g,seen,seen)[0][1],g.paths[0][1])
        self.assertEqual(seen,g.origins)
        g.t=1.13
        self.assertEqual(g.combos.decoy(g,seen,seen)[0],seen)
        g.huddle()
        g.input(0,'play',1)
        g.snap()
        self.assertEqual(len(g.paths[0]),1)
        self.assertEqual(state(g,'hexxed'),'spent')

    def test_chip_requires_contact_then_can_combine_with_thunder(self):
        g=game(['ColeWorld','CSN','Icczz'])
        catch(g)
        g.input(0,'play',2)
        g.snap()
        self.assertEqual(g.paths[0][-1][0],g.x+3)
        self.assertIsNone(g.view(1)['pairFx'][0]['mark'])
        for _ in range(20):
            g.tick(.05)
            if g.combos.hit:break
        defender,start=g.combos.hit
        self.assertGreater(g.stunned[defender],start)
        self.assertEqual(g.view(1)['pairFx'][0]['mark'],defender)
        g.input(0,'throw',1)
        self.assertEqual({fx['id'] for fx in g.view(1)['pairFx']},{'chip','thunder'})
        json.dumps(g.view(0),allow_nan=False)
        g.huddle()
        self.assertEqual(state(g,'chip'),'spent')

    def test_defense_can_avoid_chip_in_four_on_four(self):
        g=game(['QB','CSN','Icczz'],cls=Schoolyard)
        catch(g)
        g.input(0,'play',2)
        g.snap()
        g.d=[[98,20] for _ in g.d]
        for _ in range(25):g.tick(.05)
        self.assertIsNone(g.combos.hit)
        self.assertEqual(g.stunned,{})

    def test_takeaway_burst_is_team_bound_limited_and_does_not_stack(self):
        g=game(['QB'],['QB','Kreck','Seen'])
        g.snap()
        g.down=4
        g.end('Incomplete')
        self.assertEqual(state(g,'dna',1),'charging')
        g.huddle()
        g.snap()
        g.interception(3,[57,24])
        self.assertEqual(state(g,'dna',1),'ready')
        g.advance()
        g.snap()
        self.assertEqual(state(g,'dna',1),'active')
        self.assertEqual(g.boost(1,1),1.18)
        self.assertEqual(g.boost(1,2),1.18)
        self.assertEqual(g.boost(1,3),1)
        self.assertEqual(g.boost(0,2),1)
        g.dash(1,2)
        self.assertEqual(g.boost(1,2),1.42)
        g.t=2.01
        self.assertEqual(g.boost(1,1),1)
        self.assertEqual(state(g,'dna',1),'spent')

    def test_recoveries_also_unlock_dna(self):
        g=game(['QB'],['QB','Seen','Kreck'])
        g.snap()
        g.start_loose('fumble',[27,12],0,.3)
        g.d[1]=[27,12]
        g.t=.4
        g.recover_ball(.02)
        self.assertEqual(g.stats[1]['recoveries'],1)
        self.assertEqual(state(g,'dna',1),'ready')

    def test_disabled_contexts_do_not_spend_ready_combos(self):
        g=game(['ColeWorld','Chazz','Icczz'])
        catch(g)
        for field,value in [('trying',True),('returning',True),('drill','duel'),
                            ('trick_id',1),('bench',2)]:
            with self.subTest(field=field):
                g.huddle()
                g.input(0,'play',2)
                setattr(g,field,value)
                g.combos.snap(g)
                self.assertEqual(state(g,'chip'),'ready')
                if field!='bench':self.assertFalse(g.combos.lob(g,1))
                setattr(g,field,'' if field=='drill' else 0)
