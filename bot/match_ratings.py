"""Fixed Sevens matchup ratings. These are game tuning, not measured league statistics."""
from hashlib import sha256

# Only pin the grades that define an edition or its tradeoffs. All remaining
# grades come from the same football formulas as regular cards. Use edition
# IDs so tuning a special never changes another print of the same player.
PROFILES = {
    # Mythic quarterbacks
    'legend:shaq': ('Scrambling QB', {
        'Short accuracy': 99, 'Deep accuracy': 88, 'Pocket': 89, 'Routes': 83, 'Carrying': 98, 'Break tackle': 94, 'Agility': 97}),
    'legend:mvp': ('Pocket passer', {
        'Mid accuracy': 99, 'Short accuracy': 98, 'Deep accuracy': 94, 'Pocket': 99, 'Routes': 78, 'Agility': 85, 'Break tackle': 79}),
    'legend:gunslinger': ('Deep passer', {
        'Deep accuracy': 99, 'Mid accuracy': 95, 'Short accuracy': 89, 'Pocket': 90, 'Routes': 77, 'Carrying': 85}),
    # Mythic receivers and two-way players
    'legend:dootmean': ('Zone ball hawk', {
        'Zone coverage': 99, 'Ball skills': 99, 'Man coverage': 96, 'Press': 88, 'Routes': 91, 'Contested catch': 92, 'Release': 89}),
    'legend:mai': ('Route technician', {
        'Routes': 99, 'Catching': 99, 'Release': 98, 'Contested catch': 94, 'Break tackle': 84, 'Strength': 84}),
    'legend:sparks': ('Deep threat', {
        'Ball tracking': 99, 'Release': 97, 'Jump': 91, 'Contested catch': 86, 'Strength': 82, 'Routes': 91}),
    'legend:reaper': ('Slot separator', {
        'Agility': 99, 'Release': 99, 'Routes': 97, 'Strength': 80, 'Contested catch': 84, 'Break tackle': 86}),
    'legend:bullfrog': ('Jump ball specialist', {
        'Jump': 99, 'Contested catch': 99, 'Strength': 98, 'Catching': 97, 'Agility': 87, 'Release': 85}),
    'legend:world': ('Press corner', {
        'Man coverage': 99, 'Press': 99, 'Ball skills': 97, 'Zone coverage': 87, 'Catching': 95, 'Ball tracking': 88}),
    'legend:yac': ('Yards after catch', {
        'Break tackle': 99, 'Agility': 99, 'Carrying': 97, 'Strength': 95, 'Contested catch': 85, 'Release': 90, 'Jump': 84}),
    'legend:next': ('Catch and run', {
        'Release': 98, 'Ball tracking': 97, 'Break tackle': 96, 'Carrying': 99, 'Routes': 89, 'Press': 82, 'Zone coverage': 83}),
    'legend:fear': ('Possession receiver', {
        'Catching': 99, 'Contested catch': 99, 'Carrying': 99, 'Awareness': 98, 'Routes': 94, 'Zone coverage': 97, 'Jump': 93,
        'Release': 88, 'Break tackle': 89}),
    # Mythic linemen
    'legend:sandal': ('Speed rusher', {
        'Finesse moves': 99, 'Rush': 99, 'Agility': 96, 'Tackling': 98, 'Power moves': 88, 'Pass block': 88, 'Strength': 91}),
    'legend:flavor': ('Power lineman', {
        'Strength': 99, 'Power moves': 99, 'Pass block': 99, 'Tackling': 98, 'Finesse moves': 87, 'Agility': 82}),
    # One of ones
    'legend:eclipse': ('Vertical passer', {'Deep accuracy': 100, 'Mid accuracy': 100, 'Pocket': 100, 'Routes': 89, 'Man coverage': 91, 'Agility': 95, 'Carrying': 93}),
    'legend:spot': ('Deep ball specialist', {'Catching': 100, 'Ball tracking': 100, 'Contested catch': 100, 'Press': 90}),
    'legend:creator': ('Two-way playmaker', {'Ball skills': 100, 'Routes': 95, 'Man coverage': 100, 'Agility': 100, 'Break tackle': 100, 'Contested catch': 95}),
    # Signature editions
    'legend:glitch': ('Vertical receiver', {'Ball tracking': 98, 'Release': 95, 'Contested catch': 78, 'Routes': 85}),
    'legend:chazz': ('Explosive route runner', {'Agility': 98, 'Release': 99, 'Routes': 97, 'Ball tracking': 94, 'Strength': 81}),
    'legend:viking': ('Bull rusher', {'Power moves': 99, 'Rush': 99, 'Tackling': 99, 'Pass block': 92, 'Finesse moves': 91}),
    'legend:confidence': ('Physical receiver', {'Strength': 97, 'Contested catch': 96, 'Break tackle': 95, 'Release': 84}),
    'legend:live': ('Pass protector', {'Pass block': 99, 'Finesse moves': 97, 'Awareness': 99, 'Power moves': 88}),
    'legend:scrim': ('Pressure passer', {'Pocket': 99, 'Mid accuracy': 98, 'Deep accuracy': 90, 'Break tackle': 82}),
    'legend:doom': ('Physical corner', {'Press': 98, 'Tackling': 97, 'Strength': 97, 'Zone coverage': 87}),
    'legend:bench': ('Receiving back', {'Catching': 99, 'Carrying': 98, 'Routes': 97, 'Jump': 86, 'Break tackle': 92}),
    'legend:banned': ('Man coverage specialist', {'Man coverage': 99, 'Ball skills': 98, 'Press': 94, 'Zone coverage': 90, 'Catching': 91}),
    'legend:edenup': ('Traffic catches', {'Catching': 98, 'Contested catch': 98, 'Jump': 96, 'Release': 87, 'Break tackle': 83}),
    'legend:mr200': ('Big play receiver', {'Ball tracking': 97, 'Break tackle': 94, 'Carrying': 94, 'Contested catch': 82}),
    'legend:frames': ('Quick release', {'Release': 96, 'Routes': 94, 'Man coverage': 93, 'Strength': 80, 'Ball tracking': 88}),
    'legend:sealer': ('Interception specialist', {'Ball skills': 99, 'Man coverage': 99, 'Zone coverage': 97, 'Press': 90, 'Break tackle': 86}),
    'legend:kreck': ('Sweep specialist', {'Carrying': 99, 'Break tackle': 99, 'Agility': 97, 'Contested catch': 84}),
    'legend:tasmanian': ('Tackle breaker', {'Break tackle': 99, 'Agility': 97, 'Carrying': 94, 'Routes': 85, 'Jump': 83}),
    'legend:tech': ('Lead pass specialist', {'Ball tracking': 99, 'Release': 98, 'Routes': 96, 'Strength': 83, 'Carrying': 88}),
    'legend:storm': ('Dual threat QB', {'Deep accuracy': 97, 'Break tackle': 96, 'Jump': 97, 'Pocket': 85, 'Short accuracy': 89}),
    'legend:jd11': ('Deep ball tracker', {'Ball tracking': 99, 'Catching': 95, 'Jump': 95, 'Release': 87, 'Break tackle': 82}),
    # Tournament, alternate position and reward editions
    'event:jbx': ('Mobile passer', {'Mid accuracy': 98, 'Agility': 98, 'Pocket': 87}),
    'event:dongfrog': ('Red zone target', {'Catching': 95, 'Contested catch': 97, 'Ball tracking': 85}),
    'event:eden-hh': ('Deep ball tracker', {'Ball tracking': 94, 'Catching': 91, 'Strength': 76}),
    'event:flows': ('Route runner', {'Routes': 95, 'Release': 93, 'Break tackle': 79}),
    'event:sushi': ('Speed rusher', {'Finesse moves': 95, 'Agility': 90, 'Power moves': 83}),
    'event:deion': ('Open field tackler', {'Tackling': 95, 'Finesse moves': 92, 'Pass block': 82}),
    'event:vishy': ('Power rusher', {'Power moves': 96, 'Rush': 94, 'Finesse moves': 81}),
    'event:icczz': ('Quick passer', {'Short accuracy': 97, 'Carrying': 95, 'Deep accuracy': 84}),
    'event:kenny': ('Elusive runner', {'Agility': 94, 'Break tackle': 93, 'Contested catch': 81}),
    'event:death': ('Sideline target', {'Catching': 95, 'Jump': 94, 'Carrying': 82}),
    'event:eden-tb': ('Possession receiver', {'Contested catch': 95, 'Carrying': 93, 'Release': 80}),
    'event:velcarus': ('Pursuit specialist', {'Agility': 93, 'Tackling': 92, 'Strength': 83}),
    'event:rj': ('Finesse rusher', {'Finesse moves': 96, 'Pass block': 92, 'Power moves': 83}),
    'event:stach': ('Interior anchor', {'Strength': 97, 'Pass block': 95, 'Agility': 76}),
    'event:quan': ('Short passer', {'Short accuracy': 98, 'Mid accuracy': 96, 'Pocket': 86, 'Deep accuracy': 87}),
    'event:jipper': ('Deep passer', {'Deep accuracy': 99, 'Pocket': 95, 'Short accuracy': 89}),
    'ranked:lunar': ('Precision passer', {'Short accuracy': 99, 'Mid accuracy': 99, 'Deep accuracy': 93, 'Carrying': 86}),
    'winter:csn': ('Deep threat', {'Release': 98, 'Ball tracking': 99, 'Break tackle': 88}),
    'winter:pulzy': ('Power rusher', {'Strength': 99, 'Power moves': 99, 'Agility': 80}),
    'winter:jett': ('Zone defender', {'Zone coverage': 99, 'Ball skills': 97, 'Press': 86}),
}


def printed(card, values):
    """Apply edition grades and the printed cap before any match-only effects."""
    overrides = PROFILES.get(card.get('id'), ('', {}))[1]
    limit = 100 if card['ovr'] == 100 else 99
    # An elite edition's hands or blocking skill shouldn't also make it an
    # elite pocket passer on trick plays.
    if 'Pocket' in values and card.get('id') in PROFILES and card['role'] != 'QB':
        values = {**values, 'Pocket': values['Pocket'] - (18 if card['role'] == 'OL' else 12)}
    return {k: round(min(limit, max(45, overrides.get(k, v)))) for k, v in values.items()}


# Roster-only cards and one-game samples often have identical inputs. Give
# each edition a fixed play style until there is enough league evidence.
# The pairs are zero-sum. No extra rating budget for any player or copy.
EARLY_PAIRS = {
    'QB': (('Short accuracy', 'Deep accuracy'), ('Mid accuracy', 'Carrying'),
           ('Break tackle', 'Tackling'), ('Man coverage', 'Zone coverage'), ('Press', 'Ball skills')),
    'WR': (('Release', 'Catching'), ('Ball tracking', 'Contested catch'),
           ('Carrying', 'Break tackle'), ('Man coverage', 'Zone coverage'), ('Press', 'Ball skills')),
    'OL': (('Power moves', 'Finesse moves'), ('Pass block', 'Tackling'),
           ('Carrying', 'Break tackle'), ('Press', 'Ball skills'), ('Pass block', 'Power moves')),
}


def early_grades(card, grades):
    # Stable across reloads, ownership changes, and roster order. Transfer
    # only the available points so even a grade near the floor stays fair.
    seed = sha256(card['id'].encode()).digest()
    base = grades.copy()
    for (a, b), byte in zip(EARLY_PAIRS[card['role']], seed):
        if byte & 1:
            a, b = b, a
        points = min(1 + (byte >> 1) % 4, min(99, base[a] + 4) - grades[a],
                     grades[b] - max(45, base[b] - 4))
        grades[a] += points
        grades[b] -= points
    return grades



def match_ratings(card, base, evidence=None):
    """Blend existing skills with bounded, sample-weighted tendencies.

    Missing inputs are neutral. A one-game appearance has at most one sixth
    of the effect of six games. Never use results from a Sevens match.
    """
    stats = card.get('stats', {}) if evidence is None else evidence
    games = card.get('gp', 0) or 0
    weight = min(1, games / 6)

    def tendency(key, center, slope, limit=5, denominator=None, minimum=1):
        value = stats.get(key)
        count = stats.get(denominator) if denominator else games
        if not games or value is None or count is None or count < minimum:
            return 0
        delta = (value / count - center) * slope
        return weight * max(-limit, min(limit, delta))

    role = card['role']
    qb, line = role == 'QB', role == 'OL'
    rb = (card.get('pos') or '').upper().split('/')[0] == 'RB'
    hands, speed, defense = card['skill'], card['speed'], card['def']
    arm = card.get('power', hands)
    iq, jump, strength = base['Awareness'], base['Jump'], base['Strength']
    agility, routes, rush = base['Agility'], base['Routes'], base['Rush']

    volume = tendency('Receptions', 7, 1.05) if role == 'WR' else 0
    depth = tendency('Rec Yards', 20, 1.15, 6, 'Receptions', 10)
    after = tendency('YAC', 3.5, 1.5, 6, 'Receptions', 10)
    scoring = tendency('Rec TDs', .18, 45, 4, 'Receptions', 10)
    stops = tendency('Tackles', 7, 1.25)
    picks = tendency('INTs', 1.3, 3.5, 6)
    accuracy = tendency('Completions', .72, 48, 6, 'Attempts', 24) if qb else 0
    air = tendency('Pass Yards', 16, 1.6, 6, 'Attempts', 24) if qb else 0
    blocks = tendency('Blocks', 48, .27) if line else 0
    power = tendency('Pancakes', 1.3, 2.6) if line else 0
    sacks = tendency('Sacks', 2, 1.8) if line else 0
    # Role penalties keep a high blocking or passing skill from turning into
    # elite hands, and still allow trick throws and out-of-position lineups.
    receiving = 12 if line else 6 if qb else 0
    throwing = 0 if qb else 20 if line else 13
    coverage = 10 if line else 0
    grades = {
        'Release': .44*routes + .32*agility + .24*speed + volume - receiving - 3,
        'Catching': .66*hands + .34*iq + volume - receiving - 2,
        'Contested catch': .4*hands + .33*jump + .27*strength + scoring + .5*depth - receiving - 2,
        'Ball tracking': .4*speed + .34*iq + .26*hands + depth - receiving - 2,
        'Carrying': .5*hands + .3*iq + .2*strength + 3*rb + .45*after - 2,
        'Break tackle': .48*strength + .32*agility + .2*speed + after + 4*rb - 5*line,
        'Short accuracy': .65*hands + .35*iq + accuracy - throwing,
        'Mid accuracy': .55*hands + .45*base['Pocket'] + .7*accuracy - throwing - 2,
        'Deep accuracy': .54*arm + .31*hands + .15*iq + air - throwing - 4,
        'Press': .52*strength + .32*defense + .16*agility + .8*stops - coverage,
        'Man coverage': .48*defense + .32*speed + .2*agility + stops - coverage - 2,
        'Zone coverage': .55*defense + .45*iq + .75*picks - coverage - 3,
        'Ball skills': .48*defense + .25*jump + .27*iq + picks - coverage - 3,
        'Tackling': .55*defense + .45*strength + stops - 1,
        'Pass block': .56*hands + .24*strength + .2*iq + blocks - (3 if line else 13),
        'Power moves': .48*strength + .52*rush + power - (2 if line else 6),
        'Finesse moves': .56*rush + .28*agility + .16*speed + sacks - (2 if line else 4),
    }
    grades = printed(card, grades)
    if games < 2 and card.get('season') and card['season'] != 'special' and card.get('id'):
        return early_grades(card, grades)
    return grades
