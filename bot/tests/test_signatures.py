"""Live state contract for the two coaches and special editions."""
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'bot'))
from club import load_local
from sevens import Seven, ONLINE_QUARTER
from signatures import POWERS

league=load_local(ROOT)


def match(keys=None,solo=True):
    roster=keys or league.showcases['eclipse']['fang']
    return Seven([dict(players=[league.cards[k] for k in roster]) for _ in range(2)],solo)


class Broadcast(unittest.TestCase):
    def test_both_coaches_see_same_toss_and_opposite_kickoffs(self):
        for outcome in ('heads','tails'):
            for choice in ('receive','kickfirst'):
                g=match(solo=False)
                self.assertEqual(g.stage,'midfield')
                self.assertEqual(g.show()['captains'],[[0,1,2],[0,1,2]])
                g.tick(4)
                g.input(0,'heads')
                self.assertEqual(g.stage,'call')
                with patch('sevens.R.choice',return_value=outcome):
                    g.input(1,'heads')
                self.assertEqual(g.stage,'flip')
                self.assertIsNone(g.view(0)['show']['coin'])
                g.tick(2)
                self.assertEqual(g.view(0)['show'],g.view(1)['show'])
                winner=int(outcome=='heads')
                self.assertEqual(g.winner,winner)
                g.input(1-winner,choice)
                self.assertEqual(g.stage,'choose')
                g.input(winner,choice)
                first=winner if choice=='receive' else 1-winner
                self.assertEqual(g.show()['receiver'],first)
                g.tick(2)
                self.assertEqual((g.stage,g.time,g.attack),('kickoff',ONLINE_QUARTER,first))
                g.huddle()
                g.q,g.time=2,0
                g.end('Incomplete')
                g.tick(2)
                self.assertEqual(g.stage,'halftime')
                g.input(0,'continue')
                g.input(0,'continue')
                g.input(1,'meter')
                self.assertEqual(g.show()['votes'],[0])
                self.assertIsNone(g.meter)
                g.input(1,'continue')
                self.assertEqual((g.stage,g.attack,g.time),('kickoff',1-first,ONLINE_QUARTER))

    def test_auto_decisions_and_guest_skip(self):
        g=match(solo=False)
        for seconds in [4,6,2,6,2]:g.tick(seconds)
        self.assertEqual((g.stage,g.attack,g.time),('kickoff',g.winner,ONLINE_QUARTER))
        g=match()
        g.huddle()
        g.q,g.time=2,0
        g.points(0,3,'38 yd field goal')
        g.end('Incomplete')
        g.tick(2)
        self.assertEqual(g.show()['last']['line'],'38 yd field goal')
        g.input(0,'continue')
        self.assertEqual(g.stage,'kickoff')


class SignatureTests(unittest.TestCase):
    def test_all_cards_eligible_activate_once_and_visible_to_both(self):
        foils={k:c for k,c in league.cards.items() if c.get('foil')}
        self.assertEqual(len(foils),51)
        self.assertEqual({k for k,c in foils.items() if c.get('signature')},set(POWERS))
        self.assertEqual(len(set(c['signature'] for c in foils.values() if 'signature' in c)),40)
        self.assertEqual({k for k,c in league.cards.items() if c['speed']==100},{'legend:chazz','legend:glitch'})
        self.assertEqual({k for k in POWERS if k.startswith('event:')},{'event:'+k for k in ('jbx','quan','icczz','jipper','dongfrog')})
        for k,c in foils.items():
            if k not in POWERS:self.assertLess(c['ovr'],96)
        for key,p in POWERS.items():
            with self.subTest(key=key):
                roster=next(s['fang'] for s in league.showcases.values() if key in s['fang'])
                g=match(roster)
                i=next(j for j,c in enumerate(g.cards[0]) if c['id']==key)
                # With Frames is a continuous catch bonus, not a charge
                # to spend. Its progression is tested in test_legends_drop.
                if p.get('frames'):continue
                s=int(i>=4 or p.get('cage',False) or p.get('lockdown',False))
                name=p['name']
                g.earn(s,i,name,99)  # No progress on a kickoff.
                self.assertEqual(g.progress_for(s,i,name),0)
                g.huddle()
                g.earn(s,i,name,p['goal'])
                self.assertEqual(g.marker(s,i),2)
                g.two()
                g.snap()
                g.throw(i if 0<i<4 else 1)
                self.assertFalse(g.used)
                g.huddle()
                g.snap()
                if p.get('bench') or p.get('chains'):
                    # These use a new possession or an explicit selection (test_sideline).
                    self.assertNotIn((s,i,name),g.used)
                    continue
                if p.get('flash'):g.dash(s,i)
                elif not s:g.throw(i or 1)
                for viewer in (0,1):
                    frame=g.view(viewer)
                    self.assertIn([s,i,name],frame['fx'])
                    self.assertEqual(frame['markers'][s][i],3)
                g.tick(.04)
                g.huddle()
                self.assertFalse(g.activate(s,i,name))
                self.assertEqual(g.marker(s,i),1)

    def test_rift(self):
        g=match(league.showcases['rift']['fang'])
        g.huddle()
        self.assertEqual(g.power(),95)
        g.input(0,'form',5)
        self.assertEqual(g.power(),100)
        for i in range(1,7):g.input(0,'route',i,dict(points=[[8,i*6]]))
        self.assertEqual(g.receivers(),list(range(1,7)))
        g.snap()
        self.assertFalse(g.blocks)
        g.input(0,'throw',6)
        self.assertEqual(g.ball[0],6)
        g.huddle()
        i=next(i for i,c in enumerate(g.cards[0]) if c['foil']=='spot')
        g.earn(0,i,'Event Horizon',3)
        g.snap()
        g.throw(i,[70,8])
        g.t=g.ball[4]*.6
        g.live(0)
        self.assertEqual(g.o[i],g.ball[3])
        g=match(league.showcases['dev']['fang'])
        g.huddle()
        g.input(0,'form',5)
        self.assertEqual(g.form,0)
        j=next(i for i,c in enumerate(g.cards[0]) if c.get('foil')=='confidence')
        g.earn(0,j,'Limit Break',2)
        for delta in (14,14,0):
            g.huddle()
            g.snap()
            self.assertEqual(g.cards[0][j]['skill'],93+delta)
            self.assertEqual(league.cards['legend:confidence']['skill'],93)
            self.assertEqual(g.cards[0][j]['ovr'],92)

    def test_new_edition_mechanics(self):
        g=match()
        g.huddle()
        old=g.reach()
        g.earn(0,0,'Twin Eclipse',4)
        self.assertEqual(g.reach(),old+16)
        g.earn(0,1,'Soul Slip',2)
        g.snap()
        g.d=[[95,25] for _ in range(7)]
        g.throw(1)
        for _ in range(30):
            if not g.ball:break
            g.tick(.025)
        self.assertEqual(g.runner,1)
        self.assertEqual(g.evade,.70)
        self.assertIn('Soul Slip',g.effects)
        g.huddle()
        g.earn(0,2,'Bullfrog Bounce',2)
        g.snap()
        g.d=[[95,25] for _ in range(7)]
        g.throw(2,[40,34])
        g.t=g.ball[1]+g.ball[4]
        g.o[2]=[36,34]  # Outside an ordinary receiver's range.
        g.live(0)
        self.assertEqual(g.runner,2)
        g.live(.1)
        self.assertGreater(g.o[2][0]-36,g.speed(2)*.13)
