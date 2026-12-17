"""In-match counters for Clubhouse, separate from player cards and league data."""


def credit(game, side, slot, field, amount=1):
    if not hasattr(game, 'box'):
        game.box = {}
    line = game.box.setdefault((side, slot), {})
    line[field] = line.get(field, 0) + amount
