"""Real-feed checks for Deep Cuts. No Club database, network or game state."""
from copy import deepcopy
import json
from pathlib import Path
import sys
import unittest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'bot'))
from cuts_questions import build, match


class DeepCutsQuestions(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.current, cls.archive, cls.champs = [
            json.loads((ROOT / filename).read_text(encoding='utf-8'))
            for filename in ('current-season.json', 'data.json', 'champions.json')]
        cls.bank = build(cls.current, cls.archive, cls.champs)

    def find(self, *fragments, bank=None):
        found = [q for q in (bank if bank is not None else self.bank)
                 if all(part in q['prompt'] for part in fragments)]
        self.assertEqual(len(found), 1, fragments)
        return found[0]

    def test_snapshots_round_trip_and_do_not_change_feed(self):
        inputs = self.current, self.archive, self.champs
        untouched = deepcopy(inputs)
        self.assertEqual(self.bank, json.loads(json.dumps(build(*inputs))))
        self.assertEqual(untouched, inputs)
        self.assertGreater(len(self.bank), 300)
        self.assertEqual({q['category'] for q in self.bank}, {
            'Rosters', 'Defense', 'Teams', 'Offense', 'In the trenches',
            'Game day', 'Throwbacks', 'Champions', 'Awards', 'Playoffs'})
        self.assertEqual(len(self.bank), len({q['id'] for q in self.bank}))
        self.assertEqual(len(self.bank), len({frozenset(q['answers']) for q in self.bank}))
        for q in self.bank:
            self.assertTrue(4 <= len(q['answers']) <= 35)
            for name, aliases in q['answers'].items():
                for spelling in [name, *aliases]:
                    self.assertEqual(match(q, spelling), name, (q['prompt'], spelling))

    def test_hexxed_primetime_box_score_and_aliases(self):
        picks = self.find('Hexxed 74–28 Primetime', 'picked off')
        self.assertEqual(set(picks['answers']), {'MvP', 'Avatard', 'Conr', 'dong', 'Yoloswag', 'Papa Shock'})
        self.assertEqual(match(picks, 'BbQ-pringle'), 'Avatard')
        self.assertEqual(match(picks, 'DONG FROG'), 'dong')
        self.assertIsNone(match(picks, 'Qwack'))
        sacks = self.find('Hexxed 74–28 Primetime', 'sack')
        self.assertEqual(match(sacks, 'sean ayy'), 'Sean706')
        self.assertEqual(match(sacks, 'Aidan (Washed)'), 'Aiden(Washed)')
        self.assertEqual(match(sacks, 'chicken'), 'Chicken-')
        self.assertNotIn('dong', sacks['answers'])

    def test_corrections_and_game_specific_handles(self):
        picks = self.find('Pink Kangaroos 34–27', 'picked off')
        self.assertEqual(match(picks, '  c h A z z '), 'CSN')
        self.assertEqual(match(picks, 'Cole'), 'ColeWorld')
        self.assertEqual(match(picks, 'Cole-World'), 'ColeWorld')
        self.assertEqual(match(picks, 'Jettatron'), 'Jett')
        self.assertEqual(match(self.find('Nobles 24–68', 'picked off'), 'D'), 'Davante')
        self.assertIsNone(match(self.find('current Hellhounds roster'), 'D'))

    def test_recorded_teams_survive_roster_change(self):
        feeds = deepcopy(self.current)
        for p in feeds['players']:
            if p['id'] in ('qwack', 'sean706'):
                p['teamId'] = 'primetime'
        bank = build(feeds, self.archive, self.champs)
        for text in ('Qwack', 'SeanAyy'):
            self.assertTrue(match(self.find('current Primetime roster', bank=bank), text))
            self.assertFalse(match(self.find('current Pink Flamingos roster', bank=bank), text))
            self.assertTrue(match(self.find('appeared for Pink Flamingos', bank=bank), text))

    def test_voided_logs_and_unknowns_cannot_qualify(self):
        # Even a stale visible score and residual log on an overturned
        # result must contribute neither player answers nor a shutout.
        for reason in ({'resultType': 'awarded'}, {'statsStatus': 'void'}, {'status': 'scheduled'}):
            feeds = deepcopy(self.current)
            feeds['games'].append(dict(id='fake', week=1, homeTeamId='alien', awayTeamId='nobles',
                                       homeScore=500, awayScore=0, **{'status': 'final', **reason}))
            feeds['gameLogs'].append(dict(gameId='fake', teamId='alien', playerId='csn',
                                          stats={'Sacks': 99, 'YAC': 99, 'Receptions': 1}))
            self.assertEqual(build(feeds, self.archive, self.champs), self.bank)
        # Fix the window to completed Week 1. The whole-season prompt
        # rotates out once more than 35 players reach the threshold.
        q = self.find('75+ yards after', 'during Week 1 of Season I')
        week = {g['id'] for g in self.current['games'] if g['week'] == 1
                and g['status'] == 'final' and g.get('statsStatus') != 'void'
                and g.get('resultType') != 'awarded'}
        expected = {r['playerId'] for r in self.current['gameLogs']
                    if r['gameId'] in week and r['stats'].get('YAC') is not None and r['stats']['YAC'] >= 75}
        self.assertEqual(set(q['answers']), {p['name'] for p in self.current['players'] if p['id'] in expected})

    def test_archive_and_champion_records_stay_distinct(self):
        self.assertEqual(match(self.find('S4', 'Dragons roster'), 'Chazz'), 'CSN')
        self.assertEqual(match(self.find('S4', 'Dragons roster'), 'CSN'), 'CSN')
        self.assertIsNone(match(self.find('S4', '800+ receiving yards'), 'Chazz'))  # 789
        self.assertEqual(match(self.find('S2 title'), 'Seen'), 'Seen')
        self.assertEqual(match(self.find('S4 title'), 'Alto'), '[300] Alto')
        self.assertEqual(match(self.find('S4', 'Road Runners roster'), 'yak'), 'Spxrks')
        self.assertIsNone(match(self.find('S4 title'), 'yak'))
        title = self.find('GFA championship team')
        self.assertEqual(match(title, 'Toronto Roadrunners'), 'Road Runners')
        self.assertEqual(match(self.find('S4', 'appeared in the standings'), 'X-factor'), 'Las Vegas X Factor')
        self.assertNotIn('Alien', self.find('S1 team missing')['answers'])

    def test_aliases_and_unique_typos_only(self):
        for name, text in [('JBL', 'sjw'), ('Black Fish', 'uf3'), ('Gardner', 'Gardinho'),
                           ('Spxrks', 'Sparks'), ('Spxrks', 'yak'), ('Sean706', 'SeanAyy')]:
            q = next(q for q in self.bank if name in q['answers'])
            self.assertEqual(match(q, text), name)
        q = dict(answers={'Matteh': [], 'Mattes': [], 'CSN': ['Chazz'], 'Miskie': []})
        for text in ('miskie', 'Miskkie', 'Mistie', 'Miski', 'Miksie', 'MIS-KÍE'):
            self.assertEqual(match(q, text), 'Miskie')
        self.assertEqual(match(q, 'Matteh'), 'Matteh')
        for text in ('Matte', 'Mattex', 'CNN', 'CS', 'CSNN', 'mi', 'mispia', 'C S N Miskie',
                     '', '    ', '---', 'a' * 97, None, [], 15):
            self.assertIsNone(match(q, text), text)
        q = dict(answers={'Abby': ['Star'], 'Abe': ['Star']})
        self.assertIsNone(match(q, 'Star'))
        # A close match to a different player should not become a free point.
        q = next(q for q in self.bank if 'Milky' in q['answers'] and 'Milk' not in q['answers'])
        self.assertIsNone(match(q, 'Milk'))
        q = next(q for q in self.bank if 'Flows' in q['answers'] and 'Flow' not in q['answers'])
        self.assertIsNone(match(q, 'flow'))


if __name__ == '__main__':
    unittest.main()
