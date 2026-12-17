"""Live defensive techniques. Time, aim, contact and yards are server owned."""
from math import dist, hypot
from typing import NamedTuple

from club_league import clamp
from sevens_stats import credit


class Technique(NamedTuple):
    active: float
    recovery_end: float
    speed: float
    reach: float


TACKLES = {
    'wrap': Technique(.56, .78, .82, 1.85),
    'hitstick': Technique(.31, 1., 1.37, 1.55),
    'ankle': Technique(.37, 1.15, 1.46, 2.52),
    'strip': Technique(.40, .95, .90, 1.48),
}
PILE_TIME = .56


class Tackling:
    def tackle_play(self):
        return not (self.pile or self.pocket() or self.exchanging() or self.ball
                    or self.loose or self.trick_lob)

    def tackle_frame(self, i):
        move = self.tackling.get(i)
        if not move:
            return ''
        kind, start, _ = move
        age = self.t - start
        if age < TACKLES[kind].active:
            return kind
        return 'recovery' if age < TACKLES[kind].recovery_end else ''

    def commit_tackle(self, kind):
        s, i = 1 - self.attack, self.selected
        if (not self.tackle_play() or not self.human_defender(i) or i not in self.on_field(s)
                or self.tackle_frame(i) or self.engaged(i) or self.bursting(s, i)
                or i == self.tackle and self.recover > 0 or self.t < self.stunned.get(i, -1)
                or self.bound[s] == i or self.t - self.leaps.get((s, i), -10) < .54):
            return
        # Wrap and strip remain steerable. A hit stick or ankle tackle commits
        # to one vector even if the defender switches away or the runner cuts.
        vector = None
        if kind in ('hitstick', 'ankle'):
            vx, vy = self.defender_input(i)
            if not (vx or vy):
                p, q = self.d[i], self.o[self.runner]
                vx, vy = q[0] - p[0], q[1] - p[1]
            length = max(.001, hypot(vx, vy))
            vector = vx / length, vy / length
        self.tackling[i] = (kind, self.t, vector)

    def tackle_view(self):
        moves = [[i, kind, round(self.t - start, 3)]
                 for i, (kind, start, _) in self.tackling.items() if self.tackle_frame(i)]
        pile = self.pile
        group = ([self.runner, pile['lead'], round(self.t - pile['start'], 3),
                  *sorted(pile['helpers'])] if pile else None)
        return dict(tackles=moves, pile=group, canTackle=self.tackle_play())

    def credit_tackle(self, i, hits):
        s = 1 - self.attack
        if self.diving and self.dive and self.tackle in hits:
            self.analytics[s]['tacklesDive'] += 1
        if not self.trying:
            credit(self, s, i, 'tkl')
            for k in hits:
                if k != i:
                    credit(self, s, k, 'ast')
        self.earn(s, i, 'Rune Prison')
        if self.signature_rule(s, i).get('lockdown'):
            self.earn(s, i, 'Lockdown')
        elif self.signature_rule(s, i).get('cage'):
            self.earn(s, i, 'Lockout')
        elif i >= 4 and self.powers[s][i]:
            self.earn(s, i, self.powers[s][i]['name'])

    def begin_pile(self, i):
        self.pile = dict(start=self.t, lead=i, helpers=set(), pushers=set())
        self.trick = None
        self.note = 'Wrapped up • Push forward'
        self.hit('wrap', self.o[self.runner], [i])

    def advance_pile(self, dt):
        """Protect forward progress. Only nearby teammates can join a wrap."""
        a, j = self.attack, self.runner
        p, pile = self.o[j], self.pile
        lead, helpers, pushers = pile['lead'], pile['helpers'], pile['pushers']
        elapsed = self.t - pile['start']
        step = min(dt, max(0, PILE_TIME - elapsed + dt))
        for i in self.on_field(1 - a):
            if (i == lead or i in helpers or self.bound[1-a] == i or self.engaged(i)
                    or self.t < self.stunned.get(i, -1) or self.tackle_frame(i) == 'recovery'
                    or i == self.tackle and self.recover > 0 and not self.dive):
                continue
            q = self.d[i]
            if self.tackle_frame(i):
                vx, vy = self.tackling[i][2] or self.defender_input(i)
            elif self.human_defender(i):
                vx, vy = self.defender_input(i)
            else:
                gap = max(.1, dist(q, p))
                vx, vy = (p[0]-q[0])/gap, (p[1]-q[1])/gap
            speed = 7.1 + .105 * (self.cards[1-a][i]['speed'] - 55)
            q[0] = clamp(q[0] + vx * speed * step, -9, 108)
            q[1] = clamp(q[1] + vy * speed * step, 0, 50)
            if dist(p, q) <= 1.55:
                helpers.add(i)
        for i in self.on_field(a):
            if i == j or i in pushers or self.trapped(i):
                continue
            q = self.o[i]
            manual = self.steer_offense(i, step)
            if (not manual and (a, i) not in getattr(self, 'seats', {})
                    and i >= 4 and q[0] <= p[0] and dist(p, q) < 6):
                scale = min(1., self.speed(i) * step / max(.1, dist(p, q)))
                q[0] += (p[0] - q[0]) * scale
                q[1] += (p[1] - q[1]) * scale
            if q[0] <= p[0] and dist(q, p) <= 1.65:
                pushers.add(i)
        cpu = self.solo and a == 1 or self.locks[a] not in (None, j)
        drive = 1 if cpu else max(0, self.sticks[a][0])
        strength = self.grade(a, j, 'Strength') - self.grade(1-a, lead, 'Tackling')
        speed = .36 + .034 * strength + 1.72 * drive + .77 * min(2, len(pushers)) - 1.31 * len(helpers)
        advance = clamp(speed, 0, 3.6) * step
        p[0] += advance
        for i in helpers | {lead}:
            self.d[i][0] += advance
        for i in pushers:
            self.o[i][0] += advance
        if p[0] < 100 and elapsed < PILE_TIME and self.t < 14:
            return
        self.pile = None
        if p[0] < 100:
            if helpers and not self.trying:
                self.stats[1-a]['gang'] += 1
            self.credit_tackle(lead, [lead, *helpers])
        note = 'Gang tackled' if helpers else 'Wrapped up'
        return self.end(note, p[0])
