"""Sevens card fronts and detailed ratings, before any in-game boosts."""
import json
import unittest
from itertools import combinations

from test_signatures import ROOT, league
from club_league import catalog
from signatures import UNIQUE
from match_ratings import PROFILES, match_ratings


class RatingLimits(unittest.TestCase):
    def test_printed_limits_and_only_two_speed_exceptions(self):
        speedsters = {'legend:chazz': 'Chazz', 'legend:glitch': 'Jimmy Numbers'}
        self.assertEqual({k:c['name'] for k,c in league.cards.items() if c['speed'] == 100},
                         speedsters)
        self.assertEqual({k for k,c in league.cards.items() if c['ovr'] == 100}, set(UNIQUE))
        for key, card in league.cards.items():
            with self.subTest(card=key):
                self.assertEqual(card['id'], key)
                limit = 100 if key in UNIQUE else 99
                self.assertIs(type(card['speed']), int)
                self.assertLessEqual(card['speed'], 100 if key in speedsters else 99)
                front = {k:card[k] for k in ('ovr','skill','def')}
                if 'power' in card or card['role'] == 'QB':
                    front['power'] = card['power']
                for grades in (front, card['attributes'], card['ratings']):
                    for field, value in grades.items():
                        self.assertIs(type(value), int, field)
                        self.assertLessEqual(value, limit, field)

    def test_regular_and_archive_ids_and_overalls_survive_edition_tuning(self):
        # Recompute the base pool so new games and roster updates can still
        # change live cards. Special ID and OVR contracts live in test_club.
        archive = json.loads((ROOT/'data.json').read_text(encoding='utf-8'))
        _, base = catalog(league.season, archive, league.champions)
        self.assertEqual({k for k,c in base.items() if c['season']=='I'},
                         {'I:'+p['id'] for p in league.season['players']})
        expected = {k:min(98, round(.72*c['skill']+.16*c['def']+.12*c['speed']))
                    for k,c in base.items()}
        actual = {k:c['ovr'] for k,c in league.cards.items() if c['season']!='special'}
        self.assertEqual(actual, expected)

    def test_99_fronts_are_distinct(self):
        # The card front displays throw power in place of skill for a QB.
        seen = {}
        for key, card in league.cards.items():
            if card['ovr'] != 99:
                continue
            line = card.get('power',card['skill']), card['speed'], card['def']
            self.assertNotIn(line, seen, f'{key} duplicates {seen.get(line)}')
            seen[line] = key

    def test_99s_offer_role_specific_tradeoffs(self):
        groups = {
            'QB': ('Short accuracy','Mid accuracy','Deep accuracy','Pocket'),
            'WR': ('Release','Catching','Contested catch','Ball tracking','Break tackle'),
            'OL': ('Pass block','Power moves','Finesse moves','Strength','Rush'),
        }
        for role, fields in groups.items():
            with self.subTest(role=role):
                cards = [c for c in league.cards.values() if c['ovr']==99 and c['role']==role]
                grades = [{**c['attributes'], **c['ratings']} for c in cards]
                profiles = [tuple(g[f] for f in fields) for g in grades]
                self.assertGreater(len(set(profiles)), 1)
                # At least one pair should each win a different matchup.
                choices = [p + (c['speed'],c['def']) for p,c in zip(profiles,cards)]
                self.assertTrue(any(any(x>y for x,y in zip(a,b)) and
                                    any(x<y for x,y in zip(a,b))
                                    for a,b in combinations(choices,2)), choices)

    def test_edition_focus_is_valid_and_applied(self):
        specials = {k for k,c in league.cards.items() if c['season']=='special'}
        self.assertEqual(set(PROFILES), specials)
        for key, (specialty, focus) in PROFILES.items():
            card = league.cards[key]
            self.assertEqual(card['specialty'], specialty)
            self.assertTrue(focus.items() <= {**card['attributes'], **card['ratings']}.items(), key)

    def test_lightly_scouted_editions_trade_points_without_changing_the_budget(self):
        for key, c in league.cards.items():
            if c['season']=='special' or c['gp']>=2:
                continue
            # Remove the edition marker only. Keep the same production inputs.
            evidence = {}
            neutral = match_ratings(dict(c, season=None), c['attributes'], evidence)
            grades = match_ratings(c, c['attributes'], evidence)
            self.assertEqual(grades, match_ratings(dict(c), c['attributes'], evidence), key)
            self.assertEqual(sum(grades.values()), sum(neutral.values()), key)
            self.assertTrue(all(abs(n-neutral[k])<=4 for k,n in grades.items()), key)

    def test_99_receivers_have_distinct_winning_matchups(self):
        cards = league.cards
        sparks, frog, yac = (cards['legend:'+k] for k in ('sparks','bullfrog','yac'))
        self.assertGreater(sparks['speed'], frog['speed'])
        self.assertGreater(frog['ratings']['Contested catch'], sparks['ratings']['Contested catch'])
        self.assertGreater(yac['ratings']['Break tackle'], frog['ratings']['Break tackle'])
        self.assertGreater(sparks['ratings']['Ball tracking'], yac['ratings']['Ball tracking'])
        self.assertGreater(len({c['speed'] for c in cards.values() if c['ovr']==99}), 5)
