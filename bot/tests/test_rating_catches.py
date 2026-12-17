"""Compare identical throws while changing a single Sevens grade."""
import random
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from sevens import Seven
from test_sevens_balance import squad


class CatchRatings(unittest.TestCase):
    def snap(self, covered=False):
        with patch('sevens.R', random.Random(302)):
            game = Seven([squad(), squad()], False)
            game.kickoff(0, '')
            game.huddle()
            game.input(0, 'secure')
            game.snap()
            game.conditions.update(wind=0, amount=0)
            game.throw(1, [48, 25])
        game.o[1] = game.ball[3][:]
        game.d = [[88, 30] for _ in game.d]
        if covered:
            game.d[0] = game.ball[3][:]
        game.grades[0][1].update({'Catching': 83, 'Ball tracking': 83, 'Contested catch': 83})
        game.grades[1][0]['Ball skills'] = 83
        return game

    def finish(self, game, roll):
        game.t = game.ball[1] + game.ball[4]
        with patch('sevens.R.random', return_value=roll):
            game.live(0)
        return game.duel['result']

    def test_catching_extends_reach_without_random_open_drops(self):
        for rating, expected in [(50, 'Incomplete'), (99, 'Diving')]:
            game = self.snap()
            game.grades[0][1]['Catching'] = rating
            game.o[1][0] -= 2.7
            self.assertEqual(self.finish(game, .99), expected)
            game = self.snap()
            game.grades[0][1]['Catching'] = rating
            self.assertEqual(self.finish(game, 0), 'Possession')

    def test_contested_catch_improves_security_only_in_traffic(self):
        game = self.snap(covered=True)
        def odds(rating, covered):
            game.grades[0][1]['Contested catch'] = rating
            return game.catch_matchup(1, 0, 0, 0, covered, False, 0, 0)
        self.assertEqual(odds(50, False), odds(99, False))
        low, high = odds(50, True), odds(99, True)
        self.assertEqual(high[1], low[1])
        self.assertLess(high[2], low[2])
        self.assertLess(high[3], low[3])

    def test_ball_skills_improve_interceptions_and_swats(self):
        for rating, pick, swat in [(50, 'Possession', 'Won in traffic'),
                                   (99, 'Picked', 'Swatted')]:
            game = self.snap(covered=True)
            game.grades[1][0]['Ball skills'] = rating
            self.assertEqual(self.finish(game, .19), pick)
            game = self.snap(covered=True)
            game.grades[1][0]['Ball skills'] = rating
            game.t = game.ball[4] - .22
            game.input(1, 'swat')
            self.assertEqual(self.finish(game, .8), swat)
            self.assertEqual(game.stats[1]['picks'], 0)

    def test_ball_tracking_closes_gap_but_never_steers_a_locked_receiver(self):
        def distance_run(rating, locked=False, thunder=False):
            game = self.snap()
            game.grades[0][1]['Ball tracking'] = rating
            game.o[1][0] -= 4
            if locked:
                game.locks[0] = 1
            if thunder:
                game.combos.active['thunder'] = game.t
            start = game.o[1][0]
            game.tick(.05)
            return game.o[1][0] - start
        self.assertGreater(distance_run(99), distance_run(50))
        self.assertEqual(distance_run(99, locked=True), 0)
        self.assertGreater(distance_run(50, thunder=True), distance_run(99))
        self.assertAlmostEqual(distance_run(99, thunder=True), distance_run(50, thunder=True))
