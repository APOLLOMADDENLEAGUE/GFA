"""Showtime and Out of Position powers are local to a single Sevens match."""
from copy import deepcopy
import unittest
from unittest.mock import patch

from test_signatures import league,match
from sevens import MAN,HOOK


def game(preset):
    g=match(league.showcases[preset]['fang'])
    g.solo=False
    g.huddle()
    return g


def slot(g,tag):
    return next(i for i,c in enumerate(g.cards[0]) if c['id']=='legend:'+tag)


def catch(g,i,x=42):
    g.d=[[98,48] for _ in g.d]
    g.throw(i,[x,25])
    g.t=g.ball[1]+g.ball[4]
    g.o[i]=g.ball[3][:]
    with patch('sevens.R.random',return_value=.99):g.live(0)


class NewPowers(unittest.TestCase):
    def test_frames_grades_catches_and_catalog_isolation(self):
        g=game('oop')
        j=slot(g,'frames')
        before=deepcopy(g.cards[0][j])
        for count in (1,2,3):
            self.assertIn([0,j,20+count*10],g.view(0)['fps'])
            g.snap()
            catch(g,j)
            self.assertEqual(g.view(1)['fps'],g.view(0)['fps'])
            self.assertIn([0,j,30+count*10],g.view(0)['fps'])
            self.assertEqual(g.view(1)['catchId'],count)
            self.assertEqual(g.view(1)['catchSlot'],j)
            g.end('Tackled',48)
            g.huddle()
            for k,v in before['attributes'].items():
                self.assertEqual(g.grade(0,j,k),v+count)
            for k in ('skill','speed','def'):
                self.assertEqual(g.cards[0][j][k],before[k]+count)
            self.assertEqual(g.cards[0][j]['ovr'],91)
            self.assertEqual(g.cards[1][j],before)
            self.assertEqual(g.original[0][j],before)
            self.assertEqual(league.cards['legend:frames'],before)
        self.assertEqual(game('oop').cards[0][j],before)

    def test_two_hundred_receiving_yards_including_yac(self):
        g=game('breakout')
        j=slot(g,'mr200')
        for yards in (65,65,69):
            g.snap()
            catch(g,j)
            self.assertEqual(g.progress_for(0,j,'Century Club'),g.stats[0]['passYds'])
            g.end('Tackled',g.x+yards)
            g.huddle()
        self.assertEqual(g.progress_for(0,j,'Century Club'),199)
        g.snap()
        catch(g,j)
        self.assertFalse(g.active(0,j))
        g.end('Tackled',g.x+1)
        self.assertEqual(g.box[0,j]['recYds'],200)
        g.huddle()
        self.assertEqual(g.marker(0,j),2)
        g.snap()
        catch(g,j)
        self.assertIn('Century Club',g.effects)
        self.assertTrue((0,j,'Century Club') in g.used)

    def test_lockdown_earns_on_defense_and_beats_an_assigned_route(self):
        g=game('champions')
        j=slot(g,'sealer')
        g.snap()
        catch(g,j)
        self.assertEqual(g.progress_for(0,j,'Lockdown'),0)
        g.interception(j,[50,30])
        g.huddle()
        g.snap()
        g.d[j]=g.o[0][:]
        g.live(0)
        self.assertEqual(g.progress_for(1,j,'Lockdown'),2)
        g.huddle()
        g.jobs[j]=(MAN,1)
        g.snap()
        self.assertEqual(g.marker(1,j),3)
        g.throw(1,[55,8])
        g.t=g.ball[4]-.18
        g.live(0)
        frame=g.view(0)
        self.assertEqual(frame['seal'][0],j)
        self.assertEqual(frame['dive'],j)
        self.assertAlmostEqual(frame['seal'][3],.5)
        g.t=g.ball[4]
        g.live(0)
        self.assertEqual(g.celebrate,[1,j,'PICK'])
        self.assertEqual(g.box[1,j]['int'],2)
        self.assertEqual(g.view(0)['seal'][3],1)
        self.assertEqual(g.view(0)['seal'],g.view(1)['seal'])
        g.huddle()
        self.assertIsNone(g.view(0)['seal'])
        self.assertEqual(g.marker(1,j),1)

    def test_lockdown_zone_has_limits(self):
        for gap in (4.9,5.1):
            g=game('champions')
            j=slot(g,'sealer')
            g.earn(1,j,'Lockdown',2)
            g.jobs[j]=(HOOK,2)
            g.snap()
            g.d=[[98,48] for _ in g.d]
            g.d[j]=[42+gap,25]
            g.conditions['wind']=0
            g.throw(1,[42,25])
            g.t=g.ball[4]
            g.o[1]=g.ball[3][:]
            with patch('sevens.R.random',return_value=.99):g.live(0)
            self.assertEqual(g.stats[1]['picks'],int(gap<5))

    def test_twister_credits_real_broken_tackles_and_expires(self):
        g=game('breakout')
        j=slot(g,'tasmanian')
        g.earn(0,j,'Twister',2)
        g.snap()
        self.assertIsNone(g.view(0)['tornado'])
        catch(g,j)
        self.assertEqual(g.view(1)['tornado'],[0,j])
        for count in (1,2):
            g.d[count]=g.o[j][:]
            g.tick(.2)
            self.assertEqual(g.stats[0]['broken'],count)
            self.assertEqual(g.stage,'live')
            self.assertGreater(g.stunned[count],g.t)
        g.t=g.caught_at+2
        self.assertIsNone(g.view(0)['tornado'])
        g.d[3]=g.o[j][:]
        # Force the tackle branch instead of a loose-ball recovery.
        with patch('sevens.R.random',return_value=.99):g.live(0)
        self.assertEqual(g.stage,'whistle')

    def test_storm_two_offensive_snaps_ignores_tries_and_defensive_series(self):
        g=game('oop')
        g.input(0,'hammer',1)
        self.assertIsNone(g.view(0)['storm'])
        g.earn(0,0,'Mjolnir',3)
        g.huddle()
        self.assertEqual(g.view(0)['storm']['plays'],2)
        g.input(0,'hammer',1)
        g.input(1,'hammer',2)
        g.input(0,'hammer',9)
        self.assertEqual(g.view(0)['storm']['mode'],1)
        self.assertIsNone(g.view(1)['storm']['mode'])
        g.input(0,'snap')
        g.input(0,'hammer',2)
        g.snap()
        frame=g.view(1)
        self.assertEqual(frame['storm']['mode'],1)
        self.assertEqual(frame['weather']['label'],'Thunderstorm')
        self.assertEqual(g.stunned[frame['storm']['slot']],1.25)
        g.end('Incomplete')
        g.two()
        g.snap()
        self.assertIsNone(g.view(0)['storm'])
        g.attack=1
        g.huddle()
        g.snap()
        self.assertIsNone(g.view(1)['storm'])
        g.attack=0
        g.x=25
        g.huddle()
        self.assertEqual(g.view(0)['storm']['plays'],1)
        g.input(0,'play',6)
        g.input(0,'hammer',2)
        g.snap()
        self.assertEqual(g.runner,0)
        self.assertTrue(g.scramble)
        self.assertTrue(g.flight_run())
        self.assertEqual(g.evade,1)
        g.d=[[98,48] for _ in g.d]
        g.tick(.5)
        self.assertGreater(g.o[0][0],g.x)
        g.tick(.5)
        self.assertFalse(g.flight_run())
        g.end('Tackled',37)
        self.assertIsNone(g.view(0)['storm'])
        self.assertEqual(g.view(0)['weather']['label'],'Sunny')
        g.huddle()
        self.assertIsNone(g.view(0)['storm'])

    def test_storm_pass(self):
        g=game('oop')
        g.earn(0,0,'Mjolnir',3)
        g.snap()
        g.d[1]=g.o[0][:]
        g.conditions['wind']=.5
        g.throw(1,[58,25])
        self.assertEqual(g.ball[3],[58,25])
        self.assertLess(g.ball[4],.4)
        self.assertIn('Mjolnir',g.effects)

    def test_kreck_rb_activates_from_mixed_touches(self):
        g=game('champions')
        i=slot(g,'kreck')
        self.assertIn(i,(1,2,3))
        g.snap()
        catch(g,i)
        g.end('Tackled',48)
        for play in (1,2):
            g.huddle()
            g.input(0,'play',6)
            g.snap()
            self.assertEqual(g.runner,i)
            if play==1:
                self.assertEqual(g.evade,0)
                g.end('Tackled',33)
                continue
            self.assertEqual(g.evade,.8)
            self.assertIn('Philly Special',g.effects)
            g.d=[[99,48] for _ in g.d]
            g.input(0,'move',data={'x':1,'y':0})
            x=g.o[i][0]
            g.tick(.1)
            self.assertAlmostEqual(g.o[i][0]-x,g.speed(i)*.15,places=1)
            g.t=1.41
            self.assertNotIn('Philly Special',g.effects)
            g.end('Tackled',34)
        self.assertEqual(g.box[0,i]['rec'],1)
        self.assertEqual(g.box[0,i]['rushYds'],17)
