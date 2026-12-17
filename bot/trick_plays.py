"""Sevens misdirection. The server owns every exchange, throw and recovery."""
from math import dist
from club_league import clamp

TRICKS = ['', 'Flea Flicker', 'Double Pass', 'WR Reverse Pass',
          'Fake Field Goal', 'Hook & Ladder']

# Each station is [depth relative to scrimmage, absolute lateral position].
# The routes are also used for the private huddle overlay.
SETS = {
    1: ((-4, 25), (-1, 7), (-5, 25), (-1, 42)),
    2: ((-4, 25), (-1, 5), (-6, 16), (-1, 42)),
    3: ((-4, 25), (-1, 6), (-1, 38), (-5, 32)),
    4: ((-7, 25), (-1, 17), (-9, 29), (-1, 33)),
    5: ((-4, 25), (-1, 10), (-3, 21), (-1, 42)),
}
ROUTES = {
    1: (((14, 7), (38, 16)), ((-2, 27.4), (8, 32)), ((13, 42), (32, 32))),
    2: (((11, 5), (27, 13)), ((-6, 16),), ((10, 42), (19, 30))),
    3: (((14, 6), (27, 19)), ((9, 38), (17, 26)), ((-5, 25), (-5, 20))),
    4: (((5, 17), (13, 9)), ((-6, 25), (-2, 35), (6, 43)), ((9, 33), (14, 20))),
    5: (((12, 10), (9, 13)), ((4, 17), (6, 9)), ((10, 42), (25, 25))),
}
TRICK_ROUTES = {j: (SETS[j], ROUTES[j]) for j in SETS}
# WR who receives a handoff, backward pass or fakes the kick.
PARTNER = {1: 2, 2: 2, 3: 3, 4: 2}
PASSER = {2: 2, 3: 3}


class TrickPlays:
    def reset_tricks(self):
        self.trick_id = self.passer = 0
        self.trick_lob = None
        self.exchange_slot = None
        self.ladder_at = None
        self.did_slide = False

    def trick_choices(self):
        if (self.stage != 'huddle' or self.trying or self.drill not in ('', 'lab')
                or self.meter is not None or self.queued):
            return []
        # Don't ask a benched skill player to take a scripted handoff.
        return [j for j in range(1, 6)
                if (j != 4 or (self.x >= 57 and self.slots == 7 and not self.rules))
                and self.bench not in ((1, 2) if j == 5 else (PARTNER[j],))]

    def call_trick(self, n):
        if type(n) is not int or (n != 0 and n not in self.trick_choices()):
            return
        self.trick_id = n
        self.form = self.play = 0
        self.custom.clear()
        self.motion = None
        self.shifted.clear()
        if self.hammer_mode == 2:
            self.hammer_mode = 0
        self.set_lines()

    def trick_alignment(self):
        if self.trick_id:
            for i, (dx, y) in enumerate(SETS[self.trick_id]):
                self.o[i] = [self.x + dx, y]

    def trick_routes(self):
        if self.trick_id:
            self.paths = [[[clamp(self.x + dx, -9, 107), y] for dx, y in path]
                          for path in ROUTES[self.trick_id]]

    def receiver_path(self, i):
        # A WR who took a backward pass can throw to the original quarterback.
        return self.paths[i-1] if i else self.qb_route

    def exchanging(self):
        return self.exchange_slot is not None

    def pocket(self):
        # A receiver may possess the ball behind the line *before* a forward
        # pass. Neither a subsequent lateral nor retreating reopens the pocket.
        return not (self.scramble or self.caught_at is not None or self.returning
                    or (self.runner and not self.trick_id))

    def exchange_start(self):
        if not self.trick_id:
            return
        partner = PARTNER.get(self.trick_id)
        if self.trapped(0) or (partner and self.trapped(partner)):
            self.trick_id = 0
            self.note = 'Exchange covered'
            return
        self.exchange_slot = partner
        self.note = TRICKS[self.trick_id]
        if self.trick_id == 2:
            self.start_back_pass(2)
        if self.trick_id == 1:
            # A one-yard exchange at the mesh point, not a forward pass.
            self.runner = 2

    def start_back_pass(self, target):
        p, q = self.o[self.runner][:], self.o[target][:]
        if q[0] >= p[0] or dist(p, q) > 16:
            return False
        self.trick_lob = dict(p=p, q=q, start=self.t, duration=.13+dist(p, q)/25,
                              target=target)
        self.stats[self.attack]['pitches'] += 1
        self.hit('pitch', p)
        return True

    def lob_position(self):
        b = self.trick_lob
        f = clamp((self.t-b['start'])/b['duration'], 0, 1)
        return [round(x+(y-x)*f, 2) for x, y in zip(b['p'], b['q'])] + [round(4*f*(1-f), 3)]

    def exchange_step(self, dt):
        j = self.exchange_slot
        wr, qb = self.o[j], self.o[0]

        def approach(i, point):
            p = self.o[i]
            fraction = min(1, dt*self.speed(i)/max(.001, dist(p, point)))
            for k in range(2):
                p[k] += (point[k]-p[k])*fraction

        if self.trick_lob:
            # A defender can intercept the lateral without being credited an
            # interception. Unlike a loose fumble the rest keep their routes.
            b = self.trick_lob
            age = self.t-b['start']
            point = self.lob_position()[:2]
            for i in self.on_field(1-self.attack):
                if self.bound[1-self.attack] == i or self.t < self.stunned.get(i, -1):
                    continue
                if age >= .08 and dist(self.d[i], point) < 1.05:
                    self.trick_lob = None
                    self.stats[1-self.attack]['recoveries'] += 1
                    self.celebrate = [1-self.attack, i, 'RECOVERY']
                    self.end('Lateral stolen!', point[0], turn=100-point[0])
                    return
            if age < b['duration']:
                return
            self.runner = b['target']
            self.trick_lob = None
            self.hit('secure', self.o[self.runner])
        elif self.trick_id == 1:
            # Attack the gap rather than running into the center's block.
            approach(2, self.paths[1][0])
            approach(0, [self.x-6, 25])
            if self.t < .38 or self.start_back_pass(0):
                return
        elif self.trick_id == 3:
            # Cross the QB's hip from right to left before rolling out.
            approach(3, [self.x-5, 20 if self.runner else 25])
            if not self.runner and dist(qb, wr) <= 1.4:
                self.runner = 3
                self.hit('secure', wr)
            if wr[1] > 20.2:
                return
        elif self.trick_id == 4:
            approach(2, [self.x-6, 25])
            if self.t < .53:
                return
        # Start new outlet routes from the actual end of the exchange. Their
        # time at the mesh cannot turn into instantaneous route distance.
        self.exchange_slot = None
        self.passer = self.runner
        outlet = 0 if self.passer else j
        self.origins[outlet] = self.o[outlet][:]
        self.route_bonus[outlet] = -self.t
        if outlet == 0:
            self.qb_route = [[self.x-1, 31], [min(107, self.x+11), 39]]
        else:
            self.paths[outlet-1] = self.paths[outlet-1][1:]
        self.ai_throw = max(self.t+.46, self.ai_throw)
        self.note = self.cards[self.attack][self.passer]['name'] + ' • Pass or run'

    def ladder_step(self):
        if self.t < self.ladder_at:
            return
        self.ladder_at = None
        # A displaced or manually steered trail man may be ahead of the hook.
        # Keep possession rather than making a second forward throw.
        if self.runner == 1 and self.pitch_target(2) == 2:
            self.pitch_back(2)
            self.note = 'Hook & Ladder'
        elif self.runner == 1 and not self.loose:
            self.note = 'No pitch lane • Keep running'

    def can_slide(self):
        return (self.stage == 'live' and not self.did_slide and self.scramble and
                not self.runner and not self.returning and self.caught_at is None and
                self.o[0][0] > self.x and not self.trapped(0) and
                not self.ball and not self.loose and self.move_ready() and
                not self.evade and not self.bursting(self.attack, 0) and
                self.t-self.pitch_time >= .9 and self.t >= self.phantom_until)

    def fake_slide(self):
        if self.can_slide():
            self.did_slide = True
            self.trick = ('slide', self.t)
            self.note = 'Fake slide'

    def trick_view(self, side):
        if (not self.trick_id or self.stage not in ('huddle', 'live', 'whistle')
                or (self.stage == 'huddle' and self.attack != side)):
            return None
        phase = ('set' if self.stage == 'huddle' else 'exchange' if self.exchanging()
                 else 'pass' if self.ball else 'ladder' if self.ladder_at is not None or self.loose
                 else 'throw' if self.pocket() else 'run')
        passer = PASSER.get(self.trick_id, 0)
        ready = (self.stage == 'live' and side == self.attack and phase == 'throw'
                 and self.locks[side] in (None, passer) and not self.trapped(passer))
        return dict(id=self.trick_id, name=TRICKS[self.trick_id], phase=phase,
                    passer=passer, ready=ready)
