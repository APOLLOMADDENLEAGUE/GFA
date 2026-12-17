"""Record the five Season I results submitted December 15 and DEVIL's confirmed move."""
import json
from copy import deepcopy
from pathlib import Path

from stat_rules import apply_touchdown_defaults, rebuild_player_totals

path = Path(__file__).resolve().parent.parent / 'current-season.json'
season = json.loads(path.read_text())
players = {p['id']: p for p in season['players']}
games = {g['id']: g for g in season['games']}
pk, bp, gh, al = 'pink-kangaroos', 'the-burger-people', 'ghost', 'alien'
hh, ma, rc, fa = 'hellhounds', 'mambas', 'red-clover', 'fang'
results = []

# Only change the active profile on first import. The role for this game is saved separately.
if games['i-r09-g05']['status'] == 'scheduled':
    assert players['devil']['teamId'] in ['pink-flamingos', ma]
    players['devil'].update(teamId=ma, position='WR')

GROUPS = [('Completions', 'Attempts', 'Pass Yards', 'Pass TDs'),
          ('Rush Attempts', 'Rush Yards', 'Rush TDs'),
          ('Receptions', 'Rec Yards', 'YAC', 'Rec TDs'),
          ('Tackles', 'Sacks', 'INTs'), ('Blocks', 'Pancakes')]
TEAM_FIELDS = ['Completions', 'Attempts', 'Pass Yards', 'Rush Yards', 'Tackles',
               'Sacks', 'INTs', 'Blocks', 'Pancakes', 'YAC', 'Total Yards']


def rows(team, source):
    """Each row holds passing, rushing, receiving, defense, then blocking. Sacks count once."""
    result = []
    for pid, name, role, *values in source:
        assert pid in players and len(values) == len(GROUPS), pid
        stats = {'Games Played': 1}
        for keys, supplied in zip(GROUPS, values):
            if supplied is None:
                supplied = [0] * len(keys)
            assert len(keys) == len(supplied)
            stats.update(zip(keys, supplied))
        stats['Recorded TDs'] = sum(stats[k] for k in ('Pass TDs', 'Rush TDs', 'Rec TDs'))
        stats['Comp %'] = f"{100 * stats['Completions'] / stats['Attempts']:.1f}%" if stats['Attempts'] else None
        result.append({'playerId': pid, 'sourceName': name, 'sourcePosition': role,
                       'teamId': team, 'stats': stats})
    return result


def record(game_id, week, match_id, scores, logs, expected, sources, notes):
    game = games[game_id]
    assert game['week'] == week and game.get('statsStatus') != 'void'
    assert game['status'] == 'scheduled' or game.get('statSources') == sources
    assert {game['homeTeamId'], game['awayTeamId']} == set(scores) == set(expected)
    assert len(logs) == len({log['playerId'] for log in logs}) == 14
    assert not any(g.get('sourceMatchId') == match_id and g['id'] != game_id for g in games.values())
    for log in logs:
        log.update(gameId=game_id, statSources=sources)
    totals = {}
    for tid, target in expected.items():
        team = [log['stats'] for log in logs if log['teamId'] == tid]
        assert len(team) == 7
        stats = {}
        for key in TEAM_FIELDS[:-1]:
            values = [r[key] for r in team]
            stats[key] = None if None in values else sum(values)
        stats['Total Yards'] = stats['Pass Yards'] + stats['Rush Yards']
        assert [stats[key] for key in TEAM_FIELDS] == target, (game_id, tid, stats, target)
        for passing, receiving in [('Completions','Receptions'), ('Pass Yards','Rec Yards'), ('Pass TDs','Rec TDs')]:
            assert sum(r[passing] for r in team) == sum(r[receiving] for r in team), (game_id, tid, passing)
        stats['Comp %'] = f"{100 * stats['Completions'] / stats['Attempts']:.1f}%"
        totals[tid] = stats
    # Each side in this batch has exactly one passer. These are thrown INTs, separate from picks made.
    for tid in scores:
        team = [log['stats'] for log in logs if log['teamId'] == tid]
        other, = set(scores) - {tid}
        passer, = [r for r in team if r['Attempts']]
        for r in team:
            r['Pass INTs'] = totals[other]['INTs'] if r is passer else 0
            assert r['Pass INTs'] <= r['Attempts'] - r['Completions']
    game.update(status='final', homeScore=scores[game['homeTeamId']],
                awayScore=scores[game['awayTeamId']], teamStats=totals,
                statSource='box-score', sourceMatchId=match_id, statSources=sources, statNotes=notes)
    if 'resultOrder' not in game:
        game['resultOrder'] = 1 + max(g.get('resultOrder', 0) for g in games.values())
    season['gameLogs'] = [log for log in season['gameLogs'] if log['gameId'] != game_id] + logs
    results.append({'gameId': game_id, 'week': week, 'scores': scores, 'playerLogs': len(logs)})
    return game


burger_logs = rows(bp, [
    ['miskie','Miskie','QB',[15,25,408,4],[0,123,0],None,[10,2,0],[3,1]],
    ['bobbittoo','Bobbittoo','WR',None,None,[7,209,109,2],[4,0,1],[18,0]],
    ['jett','Jettatron','WR',None,None,[5,110,14,1],[9,0,3],[14,0]],
    ['thunder','Thunder','WR',None,None,[3,89,28,1],[10,0,2],[11,0]],
    ['levelingleo','LevelingLeo','OL',None,None,None,[7,2,0],[62,0]],
    ['angy','ANGY','OL',None,None,None,[0,0,0],[59,0]],
    ['mcburger','McBurger','OL',None,None,None,[8,5,0],[53,0]],
])
next(log for log in burger_logs if log['playerId'] == 'jett')['sourceStatus'] = 'LEFT'
game = record('i-r07-g08', 3, '109775243341198238-9584', {pk:34, bp:27}, rows(pk, [
    ['lunar','bus jibber','QB',[20,37,385,4],[0,99,1],None,[8,0,0],[1,0]],
    ['coleworld','Coleworld','WR',None,None,[8,160,36,1],[10,0,2],[6,0]],
    ['csn','csn','WR',None,None,[8,124,10,1],[5,0,3],[5,0]],
    ['spxrks','sparks','WR',None,None,[4,101,38,2],[7,0,0],[31,0]],
    ['ganstagary','Gangsta Gary','OL',None,None,None,[8,2,0],[62,0]],
    ['punisher','PunisherF5','OL',None,None,None,[7,3,0],[62,0]],
    ['yfi','YFI','OL',None,None,None,[3,2,0],[73,1]],
]) + burger_logs, {
    pk:[20,37,385,99,48,7,5,240,1,84,484], bp:[15,25,408,123,48,9,6,220,1,151,531]},
    ['Screenshot 2026-12-15 232551(1).webp','Screenshot 2026-12-15 232558(1).webp'], [
        'The commissioner confirmed Pink Kangaroos (Phantoms) beat Burger People (Coolers) 34–27.',
        'Lunar threw 4 TDs, ran for 1 and threw 6 interceptions. Miskie threw 4 TDs and 5 interceptions.',
        'The commissioner credited ColeWorld with one additional interception, bringing him to 2 and Pink Kangaroos to 5.',
        'Jettatron left the match. His stats are retained with the same provisional link to Jett as in Week 2. The six defenders listed, including Jettatron, account for all Burger People defensive totals.',
    ])
game['statIdentityNotes'] = deepcopy(games['i-r06-g07']['statIdentityNotes'])

record('i-r06-g01', 2, '109775243244263603-9395', {gh:46, al:7}, rows(gh, [
    ['gunslinger','Gunslinger','QB',[27,37,472,6],[0,25,0],None,[5,1,0],[1,0]],
    ['ralstoc','Ralstoc','WR',None,None,[9,201,26,4],[9,0,2],[7,0]],
    ['jbl','jbL','WR',None,None,[9,150,105,0],[10,2,2],[21,0]],
    ['dootmean','Dootmean','WR',None,None,[9,121,31,2],[8,0,2],[5,0]],
    ['deion','Deion Sandals','DL',None,None,None,[9,4,0],[39,0]],
    ['cheesecake','cheesecake','OL',None,None,None,[2,2,0],[48,0]],
    ['rj','RJ','OL',None,None,None,[0,0,0],[46,0]],
]) + rows(al, [
    ['djkay','DJKay','QB',[18,34,357,1],[0,14,0],None,[4,0,0],[1,0]],
    ['flows','Flows','WR',None,None,[6,136,26,0],[10,0,1],[6,0]],
    ['creamy','creamy','WR',None,None,[6,124,11,0],[8,0,1],[7,0]],
    ['ambition','Ambition','WR',None,None,[5,95,33,1],[9,0,1],[30,0]],
    ['halo','Halo','OL',None,None,[1,2,-1,0],[2,2,0],[62,0]],
    ['jarebear','JareBear','OL',None,None,None,[1,1,0],[50,0]],
    ['loba','Loba','OL',None,None,None,[1,1,0],[69,0]],
]), {gh:[27,37,472,25,43,9,6,167,0,162,497], al:[18,34,357,14,35,4,3,225,0,69,371]},
    ['fdfdfsdfsdfdsfds.webp','fdsfdsfsdfsdf.webp'], [
        'Ghost used the Burger People uniform against Alien. This 46–7 final belongs to Week 2.',
        'Gunslinger threw 3 interceptions and DJKay threw 6. Halo had −1 yard after the catch. The six listed Ghost defenders account for the full defensive totals.',
    ])

game = record('i-r09-g01', 3, '109775243240954555-8700', {al:57, hh:35}, rows(al, [
    ['djkay','DJKay','QB',[22,30,439,6],[0,167,2],None,[4,0,1],[0,None]],
    ['creamy','creamy','WR',None,None,[11,280,86,3],[5,0,0],[12,0]],
    ['flows','Flows','WR',None,None,[6,112,13,2],[9,0,1],[18,0]],
    ['ambition','Ambition','WR',None,None,[4,47,13,1],[4,0,1],[36,0]],
    ['jarebear','JareBear','OL',None,None,[1,0,0,0],[1,0,0],[71,2]],
    ['halo','Halo','OL',None,None,None,[9,3,0],[69,0]],
    ['loba','Loba','OL',None,None,None,[4,2,0],[77,0]],
]) + rows(hh, [
    ['darksubject','DarkSubject','QB',[15,23,484,3],[0,96,2],None,[6,0,0],[7,0]],
    ['gaminbruh','GaiminBruh','WR',None,None,[7,278,81,2],[8,0,1],[32,0]],
    ['davante','D','WR',None,None,[4,145,0,0],[13,0,0],[10,0]],
    ['esitt','Esitt™','WR',None,None,[3,47,7,1],[7,0,1],[10,0]],
    ['exceptionally-medicore','Exceptionally Mediocre','OL',None,None,[1,14,12,0],[0,0,0],[54,0]],
    ['black-fish','uf3','OL',None,None,None,[9,5,0],[54,0]],
    ['rocket-man','Rocket Man','OL',None,None,None,[7,3,0],[61,0]],
]), {al:[22,30,439,167,36,5,3,283,None,112,606], hh:[15,23,484,96,50,8,2,228,0,100,580]},
    ['sdfsdfsdfdsf.webp','fdsfdsfdsffd.webp'], [
        'Alien beat Hellhounds (Bolts) 57–35. D is Davante and uf3 is Black Fish.',
        'DJKay threw 6 TDs and 2 interceptions and ran for 2 TDs. DarkSubject threw 3 TDs and 3 interceptions and ran for 2 TDs.',
        'The six visible Alien blocking rows account for all 283 blocks, leaving DJKay with 0. His pancake count was unavailable. JareBear had 2 pancakes.',
        'The six listed Hellhounds defenders account for all tackles, sacks and interceptions.',
    ])
game['statIdentityNotes'] = deepcopy(games['i-r05-g05']['statIdentityNotes'])

game = record('i-r09-g05', 3, '109775243343296022-1583', {ma:63, rc:33}, rows(ma, [
    ['jipper','Jipper','QB',[36,50,739,8],[0,62,1],None,[9,0,2],[1,0]],
    ['ak41','AK41','WR',None,None,[15,332,40,4],[6,0,2],[6,0]],
    ['sebb','sebb','WR',None,None,[18,332,17,3],[18,0,0],[13,1]],
    ['devil','devil','WR',None,None,[3,75,4,1],[5,1,1],[27,1]],
    ['whitey','Whitey','OL',None,None,None,[8,1,0],[68,0]],
    ['meritor','Meritor','OL',None,None,None,[6,2,0],[58,0]],
    ['milky','MilkKY','OL',None,None,None,[4,3,0],[53,0]],
]) + rows(rc, [
    ['blurry','Blurry','QB',[19,28,310,3],[0,208,1],None,[3,1,0],[14,0]],
    ['jibbs','Jibbs','WR',None,None,[5,151,-4,0],[8,0,0],[9,0]],
    ['bubblegum','BubbleGum','WR',None,None,[6,100,35,1],[11,0,1],[55,0]],
    ['gardner','Gardinho','WR',None,None,[6,41,19,2],[4,0,0],[26,0]],
    ['bo-blazin','Bo Blazin','WR',None,None,[2,18,0,0],[15,0,0],[16,0]],
    ['jbknuckles','JBKnuckles','OL',None,None,None,[4,1,0],[67,1]],
    ['alexander','Alexander','OL',None,None,None,[4,4,0],[55,0]],
]), {ma:[36,50,739,62,56,7,5,226,2,61,801], rc:[19,28,310,208,49,6,1,242,1,50,518]},
    ['asdasdasddsa.webp','asdasdsad.webp'], [
        'Mambas (Coolers) beat Red Clover (Bolts) 63–33. The second screenshot supplies the remaining blocking rows.',
        'The commissioner confirmed DEVIL moved from Pink Flamingos to Mambas. He played WR in this game. Gardinho is Gardner.',
        'Jipper threw 8 TDs and 1 interception and ran for 1 TD. Blurry threw 3 TDs and 5 interceptions and ran for 1 TD. Jibbs had −4 yards after the catch.',
    ])
game['statIdentityNotes'] = {'devil': {'sourceName':'devil', 'basis':'commissioner-confirmed', 'status':'confirmed'}}

record('i-r04-g03', 2, '109775243341339805-6801', {fa:35, gh:39}, rows(gh, [
    ['gunslinger','Gunslinger','QB',[20,30,434,6],[0,35,0],None,[5,0,0],[1,0]],
    ['dootmean','Dootmean','WR',None,None,[9,208,22,5],[10,0,0],[6,0]],
    ['juju','juju','WR',None,None,[6,114,44,1],[8,0,1],[20,0]],
    ['ralstoc','Ralstoc','WR',None,None,[4,66,19,0],[10,0,3],[7,0]],
    ['avrell-reese','Arvell Reese','WR',None,None,[1,46,0,0],[3,1,0],[49,0]],
    ['deion','Deion Sandals','DL',None,None,None,[12,4,0],[44,0]],
    ['onkey','Onkey','OL',None,None,None,[4,2,0],[46,0]],
]) + rows(fa, [
    ['matteh','Matteh','QB',[24,36,374,5],[0,72,0],None,[4,0,2],[2,0]],
    ['death','Death .','WR',None,None,[7,179,17,1],[6,1,1],[19,2]],
    ['divinerloco','DivinerLoco','WR',None,None,[12,165,91,3],[6,0,0],[27,0]],
    ['mai','Mai','WR',None,None,[5,30,3,1],[11,0,1],[10,0]],
    ['pulzy','Pulzy','OL',None,None,None,[4,2,0],[63,0]],
    ['juice','Juice','OL',None,None,None,[3,2,0],[58,0]],
    ['bigbrobanana','BigBroBanana','OL',None,None,None,[2,1,0],[55,0]],
]), {gh:[20,30,434,35,52,7,4,173,0,85,469], fa:[24,36,374,72,36,6,4,234,2,111,446]},
    ['sdsadsadsad.webp','fdsfsdfsdfsdf.webp'], [
        'Ghost (Alien uniform) beat Fang (Burger People uniform) 39–35 in Week 2. Both views show the same game.',
        'Gunslinger threw 6 TDs, including 5 to Dootmean. Matteh threw 5 TDs. Each quarterback threw 4 interceptions.',
        'Arvell Reese is Avrell Reese. His WR role is recorded for this game. Death had both of Fang’s pancakes.',
    ])

apply_touchdown_defaults(season)
rebuild_player_totals(season)
path.write_text(json.dumps(season, ensure_ascii=False, indent=2) + '\n')
print(json.dumps(results))
