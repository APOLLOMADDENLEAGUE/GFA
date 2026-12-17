"""New skill controls keep party seat ownership and private huddles intact."""
import json
from types import SimpleNamespace
import unittest

from test_signatures import league
from party import Party


class PartySkills(unittest.TestCase):
    def setUp(self):
        def side(uid):
            team = 'fang' if uid in (1, 2) else 'pink-kangaroos'
            return dict(name='Test', uid=uid, team=team, away=uid > 2,
                        players=[league.cards[key] for key in league.alltime[team]])

        self.room = room = Party(side(1), 2, {})
        room.members.update({uid:side(uid) for uid in range(2, 6)})
        room.seats.update({(0, 1):2, (1, 0):3, (1, 1):4})
        self.arena = SimpleNamespace(initial=set())
        room.launch(self.arena)
        self.g = room.seven
        self.g.attack = 0
        self.g.x = 30
        self.g.huddle()

    def action(self, uid, op, n=0, **kwargs):
        self.room.action(self.arena, uid, dict(op=op, n=n, **kwargs))

    def snap(self):
        self.action(3, 'ready')
        self.action(1, 'snap')
        self.g.tick(.05)
        self.assertEqual(self.g.stage, 'live')

    def test_private_huddles_and_public_motion(self):
        self.action(1, 'play', 4)
        self.action(1, 'release', 2, style=3, option=True)
        self.action(1, 'delivery', 2)
        self.action(3, 'defend', 3)
        self.action(3, 'jamRead', 4)
        # Neither the read-only spectator nor a seat can change the captain's play.
        for uid in (2, 4, 5):
            self.action(uid, 'release', 2, style=1, option=False)
            self.action(uid, 'delivery', 0)
            self.action(uid, 'jamRead', 1)
        cache = {}
        watch, attack, defense = (self.room.view(uid, frames=cache) for uid in (5, 2, 4))
        self.assertEqual(attack['qbMove']['style'], 2)
        self.assertEqual(attack['releases'][2], (3, True))
        self.assertTrue(attack['baseRoutes'])
        self.assertEqual(defense['jamRead'], 4)
        self.assertIsNone(attack['jamRead'])
        self.assertIsNone(watch['jamRead'])
        for view in (watch, defense):
            self.assertFalse(view['releases'])
            self.assertFalse(view['baseRoutes'])
            self.assertFalse(view['qbMove'])
            self.assertEqual(view['reach'], self.g.reach())
        self.snap()
        self.action(2, 'pump')
        self.action(5, 'pump')
        self.assertTrue(self.room.view(1)['qbMove']['canPump'])
        self.action(1, 'pump')
        for uid in (3, 5):
            motion = self.room.view(uid)['qbMove']
            self.assertEqual(motion['phase'], 'pump')
            self.assertIsNone(motion['style'])
        for _ in range(9):
            self.g.tick(.05)
        self.assertTrue(self.room.view(1)['readsLive'])
        self.assertFalse(self.room.view(5)['readsLive'])
        self.action(1, 'throw', 2)
        self.assertEqual(self.room.view(5)['qbMove']['phase'], 'windup')
        json.dumps(self.room.view(5), allow_nan=False)

    def test_tackle_intent_only_for_own_seat(self):
        self.snap()
        self.g.start_run()
        self.g.blocks.clear()
        self.action(5, 'strip')
        self.action(2, 'hitstick')
        self.assertFalse(self.g.tackling)
        self.action(4, 'wrap', 0)
        self.action(3, 'ankle', 1)
        self.assertEqual({k:v[0] for k,v in self.g.tackling.items()}, {0:'ankle', 1:'wrap'})
        self.assertEqual(self.room.view(4)['selected'], 1)
        self.assertIsNone(self.room.view(5)['selected'])

