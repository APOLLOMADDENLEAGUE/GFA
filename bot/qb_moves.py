"""Sevens throwing mechanics. The server owns the motion and its release."""
from math import dist

from club_league import clamp

OVERHAND, SIDEARM, JUMP_PASS, OFF_PLATFORM = range(4)
DELIVERIES = ('Overhand', 'Sidearm', 'Jump pass', 'Off-platform')
PUMP_TIME = .26


class QuarterbackMoves:
    def reset_delivery(self):
        self.delivery = OVERHAND
        self.windup = None
        self.pump_start = None
        self.pump_bite = None

    def delivery_busy(self):
        return self.windup is not None or (self.pump_start is not None and self.t - self.pump_start < PUMP_TIME)

    def select_delivery(self, n):
        if type(n) is not int or self.delivery_busy():
            return
        if n == -1:
            self.delivery = (self.delivery + 1) % len(DELIVERIES)
        elif 0 <= n < len(DELIVERIES):
            self.delivery = n

    def pump_fake(self, roll, man, zones):
        """Sell a short pass to one nearby AI defender. Human sticks always win."""
        if self.delivery_busy() or self.pump_start is not None or self.trapped(self.passer):
            return
        self.pump_start = self.t
        self.aiming = False
        self.note = 'Pump fake'
        side = 1 - self.attack
        # Spies, rushers and defenders already committed to contact ignore the fake.
        candidates = []
        for i in self.on_field(side):
            if (self.human_defender(i) or self.bound[side] == i or self.engaged(i)
                    or self.t < self.stunned.get(i, -1) or i == self.tackle and self.recover > 0):
                continue
            role, j, read, _ = self.coverage_read(i)
            if role not in zones and not (role == man and j):
                continue
            for receiver in self.receivers():
                if role == man and receiver != j:
                    continue
                target = self.o[receiver]
                gap = dist(self.d[i], target)
                if gap <= 9 and target[0] >= self.x - 2 and not self.trapped(receiver):
                    candidates.append((gap, i, read, receiver))
        if not candidates:
            return
        _, defender, read, slot = min(candidates)
        skill = self.grade(self.attack, self.passer, 'Pocket')
        if roll() < clamp(.62 + (skill - read) * .009, .19, .87):
            x, y = self.o[slot]
            # Step toward the underneath route, never warp or stun the DB.
            self.pump_bite = (defender, [x - 2.5, y], self.t + .44 + (100 - read) * .003)

    def selling_fake(self, i):
        return (self.pump_bite and i == self.pump_bite[0] and self.t < self.pump_bite[2]
                and self.pocket() and not self.human_defender(i))

    def begin_delivery(self, i, point):
        # Standard passing retains its existing .13s overhead in ball flight.
        # Alternate motions spend that time in the pocket, with live rushers.
        if self.delivery_busy():
            return True
        if self.delivery == OVERHAND:
            return False
        quickness = clamp((self.grade(self.attack, self.passer, 'Pocket') - 55) / 45, 0, 1)
        duration = (0, .076, .25, .125)[self.delivery] * (1 - .16 * quickness)
        self.windup = (self.t, duration, i, point, tuple(self.o[self.passer]))
        self.aiming = False
        self.note = DELIVERIES[self.delivery]
        return True

    def finish_delivery(self):
        start, duration, i, point, origin = self.windup
        # A scramble past the line kills a pending forward pass.
        if not self.pocket() or self.trapped(self.passer):
            self.windup = None
        elif self.t >= start + duration:
            self.windup = None
            moving = dist(origin, self.o[self.passer]) >= .28
            self.throw(i, point, released=True, moving=moving)

    def delivery_range(self, base):
        return round(base * (1, .83, .81, .89)[self.delivery])

    def placement_error(self, error, depth, moving):
        if self.delivery == SIDEARM:
            return error * .88 + clamp((depth - 16) * .058, 0, 1.8)
        if self.delivery == JUMP_PASS:
            return error * .45
        if self.delivery == OFF_PLATFORM:
            return error * .54 if moving else error * 1.1 + .76
        return error

    def delivery_view(self, side):
        if self.stage not in ('live', 'huddle') or not self.pocket() or self.exchanging() or self.loose:
            return None
        public = self.ball is not None or self.windup is not None
        if self.windup:
            phase, age, length = 'windup', self.t - self.windup[0], self.windup[1]
        elif self.ball:
            phase, age, length = 'release', self.t - self.ball[1], .32
        elif self.delivery_busy():
            phase, age, length = 'pump', self.t - self.pump_start, PUMP_TIME
        elif side == self.attack:
            phase, age, length = 'ready', 0., 0.
        else:
            return None
        return dict(style=self.delivery if side == self.attack or public else None,
                    phase=phase, age=round(age, 3), length=round(length, 3),
                    busy=self.delivery_busy(), canPump=side == self.attack and self.stage == 'live'
                    and not public and self.pump_start is None and not self.trapped(self.passer))
