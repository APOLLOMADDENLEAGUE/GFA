"""Run normal snaps through the authoritative Sevens input and frame paths."""
import copy
import json
import random
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from sevens import Seven
from party import PartySeven
from test_sevens_balance import squad


class CatchDuels(unittest.TestCase):
    def setUp(self):
        rolls=patch('sevens.R',random.Random(787))
        rolls.start()
        self.addCleanup(rolls.stop)
        self.teams=[squad(),squad()]
        self.cards=copy.deepcopy(self.teams)

    def tearDown(self):
        self.assertEqual(self.teams,self.cards)

    def snap(self,y=23,choice='auto',covered=True,seats=None):
        g=Seven(self.teams,False) if seats is None else PartySeven(self.teams,seats)
        g.kickoff(0,'')
        g.huddle()
        g.input(0,choice)
        g.snap()
        g.conditions.update(wind=0,amount=0)
        g.throw(1,[48,y])
        g.o[1]=g.ball[3][:]
        g.d=[[91,25] for _ in g.d]
        if covered:g.d[0]=g.ball[3][:]
        return g

    def land(self,g,roll=.99,dt=0):
        g.t=g.ball[1]+g.ball[4]
        with patch('sevens.R.random',return_value=roll):g.live(dt)
        for side in (0,1):json.dumps(g.view(side),allow_nan=False)
        return g.view(0)['duel']

    def test_one_hand_extends_reach_but_costs_grip(self):
        g=self.snap(covered=False)
        before=g.catch_matchup(1,0,2,1,True,False,0,0)
        g.input(0,'onehand')
        after=g.catch_matchup(1,0,2,1,True,False,0,0)
        self.assertGreater(after[1],before[1])
        self.assertGreater(after[3],before[3])
        g.o[1][0]-=3.25
        self.assertEqual(self.land(g)['result'],'One-handed')
        self.assertEqual(g.view(1)['catchFx']['kind'],'One-handed')
        g=self.snap(choice='onehand',covered=False)
        self.assertEqual(self.land(g,.015)['result'],'Dropped')
        self.assertEqual(g.analytics[0]['drops'],1)
        self.assertEqual(g.stats[0]['completions'],0)

    def test_both_boundaries_plant_feet_and_stop_clock(self):
        for y in (0,2.6,47.4,50):
            g=self.snap(y,'toe',False)
            self.assertEqual(g.view(0)['approach'],'toe')
            self.assertEqual(g.view(1)['approach'],'auto')
            self.assertEqual(self.land(g)['result'],'Toe tap')
            self.assertTrue(.21<g.o[1][1]<49.79)
            self.assertFalse(g.winding)
            self.assertEqual(g.stage,'whistle')
            self.assertEqual(g.stats[0]['completions'],1)
        g=self.snap(25,'toe',False)
        self.assertEqual(self.land(g)['result'],'Possession')
        self.assertTrue(g.winding)

    def test_dive_uses_stick_at_launch_and_will_miss_in_wrong_direction(self):
        for dx,expected in ((1,'Diving'),(-1,'Incomplete'),(0,'Diving')):
            g=self.snap(covered=False)
            g.o[1][0]-=5
            g.t=g.ball[4]-.25
            g.input(0,'move',data={'x':dx,'y':0})
            g.input(0,'catchDive',data={'vx':9999,'duration':22})
            g.input(0,'move',data={'x':-dx,'y':0})
            g.input(0,'catchDive')
            g.input(0,'jump')
            self.assertNotIn((0,1),g.leaps)
            self.assertFalse(g.can_dash(0,1))
            self.assertEqual(g.view(1)['duel']['dive'][2],dx or 1)
            self.assertEqual(self.land(g,dt=.25)['result'],expected)
            self.assertLessEqual(abs(43-g.o[1][0]),g.speed(1)*.25*1.34+.001)

    def test_defender_locks_choice_and_cannot_swat_for_an_interception(self):
        for op,kind in [('swat','Swatted'),('pick','Picked')]:
            g=self.snap()
            g.t=g.ball[4]-.22
            g.input(1,op)
            g.input(1,'pick' if op=='swat' else 'swat')
            self.assertEqual(g.view(0)['duel']['db'],[[0,op,0]])
            event=self.land(g,.03)
            self.assertEqual(event['result'],kind)
            self.assertEqual(g.stats[1]['picks'],int(op=='pick'))
            self.assertEqual(g.stats[0]['completions'],0)
            self.assertEqual(g.analytics[0]['drops'],0)
            self.assertEqual(g.next[0],'change' if op=='pick' else 'scrimmage')
            g.tick(.71)
            self.assertIsNone(g.view(0)['duel'])

    def test_coverage_uses_active_reach_and_skips_bound_defenders(self):
        g=self.snap()
        point=g.ball[3]
        g.d[0][0]+=1.95
        g.d[1]=[point[0]+2.15,point[1]]
        g.input(1,'select',1)
        g.t=g.ball[4]-.22
        g.input(1,'swat')
        g.t=g.ball[4]
        self.assertEqual(g.contest_defender(point)[0],1)
        g.bound[1]=1
        self.assertFalse(g.contest_defender(point)[2])

    def test_ordinary_catch_does_not_phase_through_the_tackle(self):
        g=self.snap(choice='rac')
        g.d[0][0]+=.7
        g.input(1,'move',data={'x':-1})
        self.land(g)
        self.assertEqual(g.stats[0]['completions'],1)
        g.tick(.05)
        self.assertEqual(g.stage,'whistle')
        self.assertEqual(g.box[1,0]['tkl'],1)
        self.assertLessEqual(g.analytics[0]['yac'],1)

    def test_clean_breakup_is_neither_a_pick_nor_a_receiver_drop(self):
        g=self.snap()
        g.grades[1][0]['Ball skills']=80
        g.grades[0][1]['Contested catch']=80
        self.assertEqual(self.land(g,.215)['result'],'Swatted')
        self.assertEqual(g.stats[1]['picks'],0)
        self.assertEqual(g.analytics[0]['drops'],0)
        self.assertEqual(g.stats[0]['completions'],0)
        g=self.snap(covered=False)
        self.assertNotEqual(self.land(g,.215)['result'],'Swatted')
        self.assertEqual(g.stats[0]['completions'],1)

    def test_reaching_for_a_swat_can_save_a_ball_outside_pick_range(self):
        for move,covered in [('swat',True),('pick',False)]:
            g=self.snap()
            g.d[0][0]+=2.92
            g.t=g.ball[4]-.22
            g.input(1,move)
            g.t=g.ball[4]
            self.assertEqual(g.contest_defender(g.ball[3])[2],covered)

    def test_no_post_catch_rac_or_second_rip(self):
        g=self.snap(covered=False)
        self.land(g)
        g.input(0,'rac')
        g.input(0,'rip')
        self.assertEqual(g.approach,'auto')
        self.assertIsNone(g.rip_eta)

    def test_bullet_can_be_batted_down_midflight(self):
        g=self.snap(covered=False)
        g.arc=1
        g.t=g.ball[4]*.5-.22
        g.d[0]=[(x+y)/2 for x,y in zip(g.ball[2],g.ball[3])]
        g.input(1,'swat')
        g.t+=.22
        g.live(0)
        self.assertEqual(g.view(0)['duel']['result'],'Swatted')
        self.assertEqual(g.next[0],'scrimmage')
        self.assertEqual(g.stats[1]['picks'],0)

    def test_jump_battle_timing_and_contact_carry_through_landing(self):
        for a,b,winner in [(.22,.5,'won'),(.5,.22,'lost'),(.22,.22,'even')]:
            g=self.snap()
            for side,lead in sorted(enumerate([a,b]),key=lambda t:-t[1]):
                g.t=g.ball[4]-lead
                g.input(side,'jump')
            result=self.land(g)
            self.assertEqual(result['jump'],winner)
            self.assertTrue(result['collision'])
            self.assertEqual(result['result'],'Won in traffic')
            self.assertGreater(g.stunned[0],g.t)
            self.assertGreater(g.landing_until,g.t)
            self.assertEqual(g.analytics[0]['won'],1)

    def test_rip_window_and_single_credit(self):
        for lead,won in [(.30,False),(.10,True)]:
            g=self.snap()
            g.t=g.ball[4]-lead
            g.input(0,'rip',data={'eta':.10})
            g.t=g.ball[4]-.1
            g.input(0,'rip')
            self.assertTrue(g.view(0)['duel']['rip'])
            self.assertFalse(g.view(1)['duel']['rip'])
            result=self.land(g,.01)
            self.assertEqual(result['result'],'Ripped back' if won else 'Picked')
            self.assertEqual(g.stats[1]['picks'],int(not won))
            self.assertEqual(g.stats[0]['completions'],int(won))
            self.assertEqual(g.box[0,0].get('passINT',0),int(not won))
            self.assertEqual(g.box.get((0,1),{}).get('rec',0),int(won))
            self.assertEqual(g.catch_id,int(won))
            g.huddle()
            self.assertIsNone(g.rip_eta)
            self.assertIsNone(g.view(0)['duel'])

    def test_cannot_rip_from_out_of_reach_or_beat_a_swat(self):
        for move in ['swat','pick']:
            g=self.snap()
            g.t=g.ball[4]-.22
            g.input(1,move)
            if move=='pick':g.o[1][0]-=10
            g.t=g.ball[4]-.1
            g.input(0,'rip')
            self.assertEqual(self.land(g,.01)['result'],'Picked' if move=='pick' else 'Swatted')

    def test_locked_and_party_controls_belong_to_target_and_selected_db(self):
        g=self.snap()
        g.locks[0]=2
        for op in ['rip','catchDive','onehand']:g.input(0,op)
        self.assertIsNone(g.catch_dive)
        self.assertIsNone(g.rip_eta)
        self.assertEqual(g.approach,'auto')
        g=self.snap(seats={(0,0):1,(0,1):2,(1,0):3,(1,2):4})
        g.command(0,0,{'op':'catchDive'})
        self.assertIsNone(g.catch_dive)
        g.command(0,1,{'op':'move','x':-1,'y':0})
        g.command(0,1,{'op':'catchDive'})
        g.command(1,2,{'op':'pick'})
        g.command(0,1,{'op':'swat'})
        g.command(1,0,{'op':'rip'})
        self.assertIsNone(g.rip_eta)
        self.assertEqual(g.view(0)['duel']['dive'],[1,0,-1,0])
        self.assertEqual(g.view(0)['duel']['db'],[[2,'pick',0]])
        self.assertEqual(g.selected,0)
    def test_cpu_reads_once_then_competes_under_same_rules(self):
        g=self.snap()
        g.solo=True
        g.t=g.ball[4]-.37
        with patch('sevens.R.random',side_effect=[.03,.5,.85]) as roll:
            g.cpu_duel(roll)
            self.assertFalse(g.leaps)
            g.t=g.ball[4]-.22
            g.input(0,'jump')
            g.cpu_duel(roll)
            g.cpu_duel(roll)
            self.assertEqual(roll.call_count,3)
        self.assertEqual(g.view(0)['duel']['db'],[[0,'pick',0]])
        self.assertEqual(self.land(g,.99)['jump'],'even')
        self.assertEqual(g.stats[0]['completions'],1)
        self.assertEqual(g.stats[1]['picks'],0)

    def test_cpu_receiver_can_time_a_jump_but_never_controls_a_person(self):
        for online in (False,True):
            g=Seven(self.teams,not online)
            g.kickoff(1,'')
            g.huddle()
            g.play=0
            g.set_lines()
            g.snap()
            g.conditions.update(wind=0,amount=0)
            g.throw(1,[48,23])
            g.o[1]=g.ball[3][:]
            g.d[0]=g.ball[3][:]
            g.t=g.ball[4]-.10
            g.input(0,'pick')
            with patch('sevens.R.random',return_value=0):g.live(0)
            self.assertEqual((1,1) in g.leaps,not online)
            self.assertNotIn((0,1),g.leaps)

    def test_cpu_declines_short_and_uncontested_balls_without_rerolling(self):
        g=self.snap()
        g.solo=True
        g.t=.05
        with patch('sevens.R.random',return_value=.99) as roll:
            g.cpu_duel(roll)
            self.assertFalse(g.air_read)
            for eta in [.38,.26,.22,.14,.08]:
                g.t=g.ball[4]-eta
                g.cpu_duel(roll)
            self.assertEqual(roll.call_count,1)
            self.assertFalse(g.leaps)
        g=self.snap(covered=False)
        g.solo=True
        g.t=g.ball[4]-.23
        with patch('sevens.R.random',return_value=0) as roll:
            g.cpu_duel(roll)
            self.assertFalse(g.leaps)
            self.assertFalse(roll.called)

