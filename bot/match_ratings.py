"""Fixed Sevens matchup ratings. These are game tuning, not measured league statistics."""
# An edition can emphasize a football skill even before its signature fires.
# The bonuses never affect overall, card value, or the signature's unlock rule.
EDITION_FOCUS = {
    'legend:edenup': {'Catching': 5, 'Contested catch': 8},
    'legend:mr200': {'Ball tracking': 7, 'Break tackle': 4},
    'legend:frames': {'Release': 5, 'Man coverage': 3},
    'legend:jd11': {'Ball tracking': 8, 'Catching': 3},
    'legend:storm': {'Deep accuracy': 6, 'Break tackle': 4},
    'legend:sealer': {'Man coverage': 5, 'Ball skills': 7, 'Press': 4},
    'legend:kreck': {'Carrying': 5, 'Break tackle': 7},
    'legend:tasmanian': {'Break tackle': 10, 'Carrying': 4},
    'legend:flavor': {'Power moves': 6, 'Tackling': 6},
    'legend:tech': {'Release': 6, 'Ball tracking': 5},
    'legend:next': {'Release': 4, 'Break tackle': 7},
    'legend:fear': {'Contested catch': 7, 'Catching': 4, 'Carrying': 4},
    'legend:chazz': {'Release': 7, 'Ball tracking': 4},
    'legend:glitch': {'Release': 8},
    'legend:yac': {'Break tackle': 7, 'Carrying': 4},
    'legend:live': {'Pass block': 6, 'Finesse moves': 6},
    'legend:world': {'Contested catch': 6, 'Ball skills': 4},
    'legend:mvp': {'Mid accuracy': 5},
    'legend:eclipse': {'Deep accuracy': 6},
    'ranked:lunar': {'Short accuracy': 4, 'Mid accuracy': 4},
}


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
    focus = EDITION_FOCUS.get(card.get('id'), {})
    return {k: round(min(100, max(45, v + focus.get(k, 0)))) for k, v in grades.items()}

