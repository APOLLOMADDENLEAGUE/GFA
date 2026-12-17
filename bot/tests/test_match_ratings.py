"""Card catalog and active match must use the same fixed matchup ratings."""
from copy import deepcopy
import unittest

from test_signatures import league, match
from club_league import football
from match_ratings import match_ratings


class MatchRatings(unittest.TestCase):
    def test_all_cards_have_seventeen_matchup_ratings(self):
        fields = set(league.cards['I:csn']['ratings'])
        self.assertEqual(len(fields), 17)
        for card in league.cards.values():
            self.assertEqual(set(card['ratings']), fields, card['id'])
            self.assertTrue(fields.isdisjoint(card['attributes']))
            for value in card['ratings'].values():
                self.assertTrue(isinstance(value, int) and 45 <= value <= 100, card['id'])

    def test_live_grades_use_printed_values_and_are_isolated(self):
        g = match(league.showcases['oop']['fang'])
        for slot, card in enumerate(g.cards[0]):
            for k, value in card['ratings'].items():
                self.assertEqual(g.grade(0, slot, k), value)
        slot = next(i for i,c in enumerate(g.cards[0]) if c['id']=='legend:frames')
        original = deepcopy(g.cards[0][slot])
        g.frame_catch(0, slot)
        for k, value in original['ratings'].items():
            self.assertEqual(g.grade(0, slot, k), value+1)
            self.assertEqual(g.grade(1, slot, k), value)
            self.assertEqual(g.cards[0][slot]['ratings'][k], value+1)
        self.assertEqual(g.cards[0][slot]['ovr'], original['ovr'])
        self.assertEqual(league.cards[original['id']], original)

    def test_different_receivers_can_win_different_matchups_at_same_ovr(self):
        player = dict(gp=6, skill=94, speed=94, ovr=94, role='WR', pos='WR', stats={}, **{'def':94})
        core = football(player)
        possession = match_ratings(player, core, {'Receptions':60, 'Rec Yards':900})
        deep = match_ratings(player, core, {'Receptions':36, 'Rec Yards':1008})
        self.assertGreater(possession['Catching'], deep['Catching'])
        self.assertGreater(deep['Ball tracking'], possession['Ball tracking'])
        self.assertEqual(deep['Man coverage'], possession['Man coverage'])

    def test_unknown_evidence_is_neutral_and_small_samples_are_tempered(self):
        player = dict(gp=6, skill=86, speed=86, ovr=86, pos='QB', role='QB', **{'def':86})
        core = football(player)
        neutral = match_ratings(player, core, {})
        self.assertEqual(match_ratings(player, core, {'YAC':None,'Attempts':0,'Completions':0}), neutral)
        self.assertEqual(match_ratings(player, core, {'Attempts':1,'Completions':1}), neutral)
        good = {'Attempts':100, 'Completions':85}
        self.assertGreater(match_ratings(player, core, good)['Short accuracy'],
                           match_ratings(dict(player, gp=1), core, good)['Short accuracy'])
        self.assertLess(match_ratings(player, core, {'Attempts':100, 'Completions':0})['Short accuracy'],
                        neutral['Short accuracy'])

    def test_edition_focus_follows_the_card_and_not_the_player_name(self):
        card = league.cards['legend:jd11']
        base = match_ratings(dict(card, id='example'), card['attributes'])
        self.assertGreater(card['ratings']['Ball tracking'], base['Ball tracking'])
        self.assertEqual(card['ratings']['Deep accuracy'], base['Deep accuracy'])

