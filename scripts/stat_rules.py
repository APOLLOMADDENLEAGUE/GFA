"""Commissioner-defined TD attribution; explicit screenshot splits take priority."""

TD_TYPES = ('Pass TDs', 'Rec TDs', 'Rush TDs', 'Other TDs')
RULE_NOTE = ('League TD defaults: WR credits count as receiving TDs and QB credits count as passing TDs, '
             'unless a screenshot or commissioner correction explicitly identifies another type.')


def apply_touchdown_defaults(season):
    games = {game['id']: game for game in season['games']}
    players = {player['id']: player for player in season['players']}
    affected, counts = set(), {'WR': 0, 'QB': 0}
    for log in season['gameLogs']:
        game = games[log['gameId']]
        if game.get('statsStatus') == 'void' or game.get('resultType') == 'awarded':
            continue
        role = str(log.get('sourcePosition') or players.get(log.get('playerId'), {}).get('position', '')).strip().upper()
        if role not in counts or log.get('tdSplitExplicit'):
            continue
        stats = log['stats']
        credits = stats.get('Scoreboard TDs')
        if not isinstance(credits, int) or credits <= 0:
            continue
        default_type = 'Rec TDs' if role == 'WR' else 'Pass TDs'
        # A box-score row already identifies the type, including an explicit zero.
        if game.get('statSource') != 'scoreboard' and stats.get(default_type) is not None:
            continue
        for field in TD_TYPES:
            if field != default_type and stats.get(field) is None:
                stats[field] = 0
        remainder = credits - sum(stats[field] for field in TD_TYPES if field != default_type)
        assert remainder >= 0, (game['id'], log['sourceName'], 'Explicit TD split exceeds total credits')
        stats[default_type] = remainder
        stats['Recorded TDs'] = credits
        log['tdAttribution'] = {'method': 'league-position-default', 'position': role, 'defaultType': default_type}
        affected.add(game['id'])
        counts[role] += 1
    for game_id in affected:
        game = games[game_id]
        notes = [note.replace('TD* is its combined TD column; passing/rushing/receiving TD splits, carries, YAC, and pancakes were not supplied.',
                              'Its TD column is retained as total credits. Carries, YAC, and pancakes were not supplied.')
                 for note in game.get('statNotes', [])]
        if RULE_NOTE not in notes:
            notes.append(RULE_NOTE)
        game['statNotes'] = notes
    return counts


def rebuild_player_totals(season):
    for player in season['players']:
        rows = [log['stats'] for log in season['gameLogs'] if log.get('playerId') == player['id']]
        if not rows:
            player.pop('stats', None)
            continue
        totals = {}
        for field in dict.fromkeys(field for row in rows for field in row if field != 'Comp %'):
            values = [row.get(field) for row in rows]
            totals[field] = None if any(value is None for value in values) else sum(values)
        totals['Comp %'] = f"{100 * totals['Completions'] / totals['Attempts']:.1f}%" if totals.get('Attempts') else None
        player['stats'] = totals
