"""Deep Cuts question snapshots built solely from the three public GFA feeds.

No active roster lookups for historical stats. The answer key is a JSON-safe
mapping from display name to alternative spellings. Keep it server-side until
an answer has been locked.
"""
from collections import defaultdict
from functools import lru_cache
from hashlib import blake2s
import unicodedata


@lru_cache(maxsize=4096)
def _key(text):
    # Disregard case, spaces, punctuation and accents without transforming
    # actual digits (e.g. 2tacos, How11e) into lookalike letters.
    return ''.join(c for c in unicodedata.normalize('NFD', text.casefold()) if c.isalnum())


def _one_edit(a, b):
    """One mistyped, extra or missing letter, or a transposed pair."""
    if len(a) < 4 or len(b) < 5 or abs(len(a)-len(b)) > 1:
        return False
    if len(a) > len(b):
        a, b = b, a
    i = next((i for i, c in enumerate(a) if c != b[i]), len(a))
    if len(a) < len(b):
        return a[i:] == b[i+1:]
    return (a[i+1:] == b[i+1:] or
            (a[i:i+2] == b[i:i+2][::-1] and a[i+2:] == b[i+2:]))


def match(question, text):
    """Return one canonical answer, never count a fuzzy tie as a hit."""
    if not isinstance(text, str) or len(text) > 96:
        return None
    value = _key(text)
    if not value or value in question.get('protected', ()):
        return None
    exact, close = set(), set()
    for name, aliases in question['answers'].items():
        for spelling in (name, *aliases):
            key = _key(spelling)
            if key == value:
                exact.add(name)
            elif not exact and _one_edit(value, key):
                close.add(name)
    hits = exact or close
    return next(iter(hits)) if len(hits) == 1 else None


class _Bank:
    def __init__(self, current, archive):
        self.questions = []
        self.seen = set()
        self.players = {}
        self.names = {}
        self.aliases = defaultdict(set)
        self.teams = {t['id']: t['name'] for t in current['teams']}
        self.team_aliases = {
            'The Burger People': ['Burger People', 'BP'],
            'Pink Kangaroos': ['PK'], 'Pink Flamingos': ['PF'],
            'Old Timers': ['OT'], 'Red Clover': ['RC'], 'Rat Pack': ['RP'],
            'Kloud Nine': ['Kloud 9', 'K9'], 'Goat Factory': ['GF'],
            'Pride': ['Rogue Warriors', 'Pride / Rogue Warriors'],
        }
        # Archive S4 standings use city + nickname, while the roster and
        # championship record use the nickname alone.
        for row in archive.get('standings', {}).get('4', []):
            team = row['team']
            for short in archive.get('rosters4', {}):
                if _key(team).endswith(_key(short)):
                    self.team_aliases[team] = [short]
                    self.team_aliases[short] = [team]
        for p in current['players']:
            self.players[p['id']] = p['name']
            self.aliases[p['name']].update(p.get('aliases', []))
            for spelling in [p['name'], *p.get('aliases', [])]:
                self.names[spelling.casefold()] = p['name']

    def player(self, name):
        # Only merge archive identities by official spelling or a confirmed
        # alias. Fuzzy input matching must never merge historical statistics.
        return self.names.setdefault(name.strip().casefold(), name.strip())

    def add(self, category, prompt, answers, extra=None, *, teams=False):
        names = frozenset(answers)
        if not 4 <= len(names) <= 35 or names in self.seen:
            return
        self.seen.add(names)
        aliases = self.team_aliases if teams else self.aliases
        key = {}
        for name in sorted(names, key=str.casefold):
            options = set(aliases.get(name, ()))
            if extra:
                options.update(extra.get(name, ()))
            spellings = {_key(s): s for s in sorted(options, reverse=True) if _key(s)}
            spellings.pop(_key(name), None)
            key[name] = sorted(spellings.values())
        qid = blake2s(prompt.encode(), digest_size=8).hexdigest()
        self.questions.append(dict(id=qid, category=category, prompt=prompt, answers=key))


    def protect_names(self):
        # An exact but ineligible name (e.g. Milky on a Milk question)
        # must not score as a typo. Index single deletions of the vocabulary
        # so snapshots need only the few actual collisions, not every name.
        def stems(word):
            return {word[:i] + word[i+1:] for i in range(len(word)+1)}

        lexicon = {_key(name) for name in self.names}
        lexicon.update(_key(s) for q in self.questions
                       for name, aliases in q['answers'].items() for s in (name, *aliases))
        nearby = defaultdict(set)
        for word in lexicon:
            if len(word) >= 4:
                for stem in stems(word):
                    nearby[stem].add(word)
        collisions = {word: {alt for stem in stems(word) for alt in nearby[stem]
                             if alt != word and _one_edit(alt, word)}
                      for word in lexicon if len(word) >= 5}
        for q in self.questions:
            eligible = {_key(s) for n, aliases in q['answers'].items() for s in (n, *aliases)}
            excluded = {alt for word in eligible for alt in collisions.get(word, ())} - eligible
            if excluded:
                q['protected'] = sorted(excluded)


def _at_least(stats, field, threshold=1):
    value = stats.get(field)
    return value is not None and value != '' and int(value) >= threshold


def _season(bank, current):
    teams, players = bank.teams, bank.players
    for tid, team in teams.items():
        bank.add('Rosters', f"Name a player on the current {team.removeprefix('The ')} roster.",
                 (p['name'] for p in current['players'] if p.get('teamId') == tid))
    for role, label in [('QB', 'a quarterback'), ('RB', 'a running back'), ('FLEX', 'a FLEX')]:
        bank.add('Rosters', f'Name {label} on a current Season I roster.',
                 (p['name'] for p in current['players']
                  if p.get('teamId') in teams and p.get('position') == role))

    games = {g['id']: g for g in current['games']
             if g['status'] == 'final' and g.get('resultType') != 'awarded'
             and g.get('statsStatus') != 'void'
             and g.get('homeScore') is not None and g.get('awayScore') is not None}
    per_game, against, per_week, appearances = (defaultdict(list) for _ in range(4))
    player_teams = defaultdict(set)
    sources = defaultdict(lambda: defaultdict(set))
    logs, shutouts, nail_biters, shootouts = [], [], [], []
    most_points = max((g['homeScore'] + g['awayScore'] for g in games.values()), default=0)
    for row in current['gameLogs']:
        game, tid = games.get(row['gameId']), row['teamId']
        if not game or tid not in teams or row.get('playerId') not in players:
            continue
        home, away = game['homeTeamId'], game['awayTeamId']
        if tid not in (home, away):
            continue
        player = players[row['playerId']]
        pair = player, row['stats']
        logs.append(pair)
        per_game[game['id']].append(pair)
        per_week[game['week']].append(pair)
        against[away if tid == home else home].append(pair)
        appearances[tid].append(player)
        player_teams[player].add(tid)
        scored, allowed = game['homeScore'], game['awayScore']
        if tid == away:
            scored, allowed = allowed, scored
        if scored > 0 and allowed == 0:
            shutouts.append(pair)
        if 0 < abs(scored - allowed) <= 3:
            nail_biters.append(pair)
        if scored + allowed == most_points:
            shootouts.append(pair)
        # A short-lived screenshot handle like Davante's "D" is valid
        # for that specific matchup only, never globally.
        if row.get('sourceName'):
            sources[game['id']][player].add(row['sourceName'])

    for tid, team in teams.items():
        bank.add('Rosters', f'Name a player who appeared for {team} in a Season I game.',
                 appearances[tid])
        for category, field, label in [
                ('Defense', 'INTs', 'picked off a pass'),
                ('In the trenches', 'Sacks', 'recorded a sack'),
                ('Offense', 'Rec TDs', 'caught a TD')]:
            bank.add(category, f'Who {label} against {team} in Season I?',
                     (name for name, s in against[tid] if _at_least(s, field)))
    bank.add('Rosters', 'Who appeared for two different teams in Season I?',
             (name for name, tids in player_teams.items() if len(tids) >= 2))

    for category, stat, label, pairs in [
            ('In the trenches', 'Sacks', 'made a sack in a shutout win', shutouts),
            ('Defense', 'INTs', 'picked off a pass in a shutout win', shutouts),
            ('Defense', 'INTs', 'made a pick in a game decided by three points or fewer', nail_biters),
            ('Offense', 'Rec TDs', 'caught a TD in a game decided by three points or fewer', nail_biters),
            ('Game day', 'Receptions', 'caught a pass in the highest-scoring game by combined points', shootouts)]:
        bank.add(category, f'Season I · Who {label}?', (name for name, s in pairs if _at_least(s, stat)))

    for gid, pairs in per_game.items():
        g = games[gid]
        game = (f"{teams[g['homeTeamId']]} {g['homeScore']}–{g['awayScore']} "
                f"{teams[g['awayTeamId']]}")
        for stat, action in [('INTs', 'picked off a pass'), ('Rec TDs', 'caught a touchdown'),
                             ('Sacks', 'recorded a sack')]:
            bank.add('Game day', f'Season I · {game}. Who {action}?',
                     (name for name, s in pairs if _at_least(s, stat)), sources[gid])

    for period, pairs in [('Season I', logs)] + [
            (f'Week {week} of Season I', records) for week, records in sorted(per_week.items())]:
        for category, field, threshold, label in [
                ('Offense', 'Rec Yards', 200, 'had 200+ receiving yards'),
                ('Offense', 'Rec Yards', 300, 'had 300+ receiving yards'),
                ('Offense', 'Receptions', 12, 'caught 12 or more passes'),
                ('Offense', 'Rec TDs', 4, 'caught at least four TDs'),
                ('Offense', 'Pass Yards', 600, 'threw for 600+ yards'),
                ('Offense', 'Pass TDs', 7, 'threw seven or more TD passes'),
                ('Offense', 'Rush TDs', 2, 'ran for multiple touchdowns'),
                ('Offense', 'Rush Yards', 150, 'ran for 150+ yards'),
                ('Offense', 'YAC', 75, 'was credited with 75+ yards after the catch'),
                ('Defense', 'Tackles', 15, 'made 15+ tackles'),
                ('Defense', 'INTs', 4, 'made at least four interceptions'),
                ('In the trenches', 'Sacks', 7, 'recorded seven or more sacks'),
                ('In the trenches', 'Blocks', 75, 'was credited with 75+ blocks'),
                ('In the trenches', 'Pancakes', 3, 'was credited with three or more pancakes')]:
            bank.add(category, f'Who {label} in one game during {period}?',
                     (name for name, stats in pairs if _at_least(stats, field, threshold)))
    for category, label, checks in [
            ('Defense', 'had at least four sacks and a pick', [('Sacks', 4), ('INTs', 1)]),
            ('Defense', 'made 10+ tackles and at least two picks', [('Tackles', 10), ('INTs', 2)]),
            ('Defense', 'caught a TD and made at least three picks', [('Rec TDs', 1), ('INTs', 3)]),
            ('Defense', 'had 200+ receiving yards and at least two picks', [('Rec Yards', 200), ('INTs', 2)]),
            ('Offense', 'passed for 400+ yards and ran for 100+', [('Pass Yards', 400), ('Rush Yards', 100)]),
            ('Offense', 'threw at least five TDs and ran for two or more', [('Pass TDs', 5), ('Rush TDs', 2)]),
            ('Offense', 'had at least ten catches and three receiving TDs', [('Receptions', 10), ('Rec TDs', 3)]),
            ('In the trenches', 'posted 60+ blocks and five or more sacks', [('Blocks', 60), ('Sacks', 5)]),
            ('In the trenches', 'had at least five sacks and ten tackles', [('Sacks', 5), ('Tackles', 10)])]:
        bank.add(category, f'Who {label} in the same Season I game?',
                 (name for name, stats in logs if all(_at_least(stats, *c) for c in checks)))

    scores = []
    for g in games.values():
        for side, other in [('home', 'away'), ('away', 'home')]:
            tid = g[side + 'TeamId']
            scores.append((teams[tid], g[side + 'Score'], g[other + 'Score'],
                           g.get('teamStats', {}).get(tid, {})))
    for label, test in [('scored 60+ points', lambda f, a: f >= 60),
                        ('shut out an opponent', lambda f, a: f > 0 and a == 0),
                        ('won by eight points or fewer', lambda f, a: 0 < f-a <= 8),
                        ('won by 40+ points', lambda f, a: f-a >= 40),
                        ('held its opponent under 10 points', lambda f, a: a < 10)]:
        bank.add('Teams', f'Name a team that {label} in a Season I game.',
                 (name for name, f, a, _ in scores if test(f, a)), teams=True)
    for field, threshold, label in [('Total Yards', 700, '700+ yards of offense'),
                                    ('INTs', 8, 'at least eight picks'),
                                    ('Sacks', 15, '15+ sacks'),
                                    ('Rush Yards', 150, '150+ rushing yards')]:
        bank.add('Teams', f'Name a team with {label} in one Season I game.',
                 (name for name, _, _, stats in scores if _at_least(stats, field, threshold)), teams=True)


def _history(bank, archive, champions):
    squads = defaultdict(set)
    roles = defaultdict(set)
    for title in champions:
        names = [bank.player(name) for _, name in title['roster']]
        for pos, name in title['roster']:
            roles['OL' if pos == 'C' else pos].add(bank.player(name))
        bank.add('Champions', f"Who won the Archive S{title['season']} title with {title['team']}?", names)
    bank.add('Champions', 'Name a GFA championship team from the S1–S4 archive.',
             (r['team'] for r in champions), teams=True)
    for role, names in roles.items():
        bank.add('Champions', f'Name a player listed at {role} on an S1–S4 championship roster.', names)

    active = set(bank.teams.values())
    history = set()
    for season, table in archive['standings'].items():
        history.update(row['team'] for row in table)
        for label, test in [('appeared in the standings', lambda r: True),
                            ('finished above .500', lambda r: int(r['w']) > int(r['l'])),
                            ('had a positive point differential', lambda r: int(r['pd']) > 0),
                            ('scored at least 300 points', lambda r: int(r['pf']) >= 300)]:
            bank.add('Teams', f'Archive S{season} regular season · Name a team that {label}.',
                     (row['team'] for row in table if test(row)), teams=True)
        bank.add('Teams', f'Name an Archive S{season} team missing from the current Season I lineup.',
                 (row['team'] for row in table if row['team'] not in active), teams=True)

    for season, clubs in [*sorted(archive.get('rosters', {}).items()), ('4', archive.get('rosters4', {}))]:
        for team, roster in clubs.items():
            names = [bank.player(name) for name in roster] if season == '4' else [
                bank.player(p['name']) for p in roster]
            bank.add('Throwbacks', f'Archive S{season} · Name a player listed on the {team} roster.', names)
            for name in names:
                squads[name].add(team)
        if season == '3':
            bank.add('Throwbacks', 'Who appears on at least three different team rosters in the S1–S3 archive?',
                     (name for name, clubs in squads.items() if len(clubs) >= 3))
    bank.add('Throwbacks', 'Who appears on four different team rosters in the S1–S4 archive?',
             (name for name, clubs in squads.items() if len(clubs) >= 4))

    positions = defaultdict(set)
    for series, category in [('players', 'Throwbacks'), ('playoffs', 'Playoffs')]:
        for season, rows in archive[series].items():
            if season == 'all' or not rows:
                continue
            postseason = series == 'playoffs'
            label = 'playoffs' if postseason else 'regular season'
            if not postseason:
                for row in rows:
                    if _at_least(row, 'Games Played'):
                        positions[bank.player(row['Player Name'])].add(row['POS'].upper())
            for field, long, short, playoff, metric in [
                    ('Pass Yards', 3000, 1600, 250, 'passing yards'),
                    ('Pass TDs', 30, 15, 3, 'passing touchdowns'),
                    ('Rush Yards', 500, 125, 50, 'rushing yards'),
                    ('Rush TDs', 10, 5, 1, 'rushing touchdowns'),
                    ('Rec Yards', 1500, 800, 150, 'receiving yards'),
                    ('Receptions', 70, 40, 10, 'catches'),
                    ('Rec TDs', 15, 8, 2, 'receiving touchdowns'),
                    ('Blocks', 600, 300, 100, 'blocks'),
                    ('Sacks', 35, 20, 5, 'sacks'),
                    ('Tackles', 90, 50, 15, 'tackles'),
                    ('INTs', 12, 8, 2, 'interceptions on defense'),
                    ('Safeties', 1, 1, 1, 'safeties')]:
                threshold = playoff if postseason else long if season in ('1', '2') else short
                target = ('a safety' if field == 'Safeties' else 'a rushing TD' if threshold == 1
                          else f'{threshold:,}+ {metric}')
                bank.add(category, f'Archive S{season} · Who had {target} in the {label}?',
                         (bank.player(row['Player Name']) for row in rows if _at_least(row, field, threshold)))
    bank.add('Throwbacks', 'Who played at both QB and WR in the S1–S4 regular-season archives?',
             (name for name, pos in positions.items() if {'QB','WR'} <= pos))

    awards = defaultdict(list)
    for row in archive.get('awards', []):
        person = row['name'] not in history
        weekly = row['label'].endswith('POTW')
        awards[row['season'], person, weekly].append(row['name'])
    for (season, person, weekly), names in awards.items():
        subject = 'player who' if person else 'team that'
        accolade = 'a weekly honor' if weekly else 'a season award'
        bank.add('Awards', f'Archive S{season} · Name a {subject} earned {accolade}.',
                 [bank.player(name) for name in names] if person else names, teams=not person)


def build(current, archive, champions):
    bank = _Bank(current, archive)
    _season(bank, current)
    _history(bank, archive, champions)
    bank.protect_names()
    return bank.questions
