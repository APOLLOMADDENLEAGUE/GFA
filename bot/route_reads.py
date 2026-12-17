"""Receiver footwork, anticipation and live coverage reads for Sevens."""
from math import dist

from club_league import clamp

STANDARD, SPEED, HESITATION, DIAMOND, SPLIT, DOUBLE = range(6)
# Along-route distance and offset toward midfield, in yards. Return to the
# original stem before continuing the rest of a hand-drawn or stock route.
STEPS = {
    DIAMOND: ((2.2, -1.6), (4.6, 0)),
    SPLIT: ((.65, .55), (1.5, -.55), (2.2, 0)),
    DOUBLE: ((3.6, 0), (5.4, 2.3), (7.6, 2.3), (11, 0)),
}
PRESS_EDGE = (0, -6, 6, 7, 11, 2)


def footwork(start, path, style):
    """Bend the first segment without skipping its endpoint or extra vertices."""
    if style not in STEPS or not path:
        return path
    x, y = start
    end = path[0]
    length = dist(start, end)
    if length < 1:
        return path
    dx, dy = ((end[0] - x) / length, (end[1] - y) / length)
    scale = min(1, length / STEPS[style][-1][0])
    inside = 1 if y < 25 else -1
    points = []
    for depth, offset in STEPS[style]:
        if depth * scale >= length - .01:
            break
        points.append([clamp(x + scale * (dx*depth - dy*inside*offset), -9, 107),
                       clamp(y + scale * (dy*depth + dx*inside*offset), 1, 49)])
    return points + path


def burst_time(style, t):
    """Integrated stride difference in seconds, independent of frame rate."""
    t = max(0, t)
    if style == SPEED:
        return .22 * min(.4, t)
    if style == HESITATION:
        return -.6 * min(t, .16) + .26 * clamp(t - .16, 0, .4)
    return 0


class RouteReads:
    def reset_releases(self):
        self.releases = {}
        self.option_reads = {}
        self.jam_read = STANDARD

    def call_release(self, i, data):
        if (self.trick_id or self.play >= 6 or type(i) is not int
                or i not in (1, 2, 3) or i not in self.receivers()):
            return
        style, option = data.get('style'), data.get('option')
        if type(style) is not int or not 0 <= style <= DOUBLE or type(option) is not bool:
            return
        if style or option:
            self.releases[i] = (style, option)
        else:
            self.releases.pop(i, None)

    def plan_releases(self, hurry):
        if self.play >= 6:
            return
        if hurry:
            self.releases = {i:plan for i,plan in self.last_releases[self.attack].items()
                             if i in self.receivers()}
        if not self.solo or self.drill:
            return
        if not self.attack and self.call == 3:
            # Predict only from the previous snap, never inspect a new selection.
            self.jam_read = next((s for s,_ in self.last_releases[0].values() if s), STANDARD)
        elif self.attack and not hurry:
            # Give a human DB a pattern to learn even without a second coach.
            plays = self.stats[1]['plays']
            i = 1 + plays % 3
            self.call_release(i, dict(style=(SPEED, DIAMOND, SPLIT, HESITATION, DOUBLE)[plays % 5],
                                      option=self.down >= 3))

    def release_paths(self, routes):
        if not self.releases:
            return routes
        paths = routes[:]
        for i, (style, option) in self.releases.items():
            origin = self.origins[i]
            if option:
                # Every branch shares the opening stem. No pre-snap read of
                # man assignments, defensive calls or disguised shells.
                y = origin[1]
                paths[i-1] = [[min(self.x+6, 107), y], [min(self.x+41, 107), y]]
            paths[i-1] = footwork(origin, paths[i-1], style)
        return paths

    def release_edge(self, i):
        style = self.releases.get(i, (STANDARD, False))[0]
        # A clean prediction beats fancy feet. Guessing at a routine
        # release is a risk too. Contact is still required to jam a route.
        counter = (-21 if style == self.jam_read else 10) if self.jam_read else 0
        return PRESS_EDGE[style] + counter

    def release_stride(self, i, start, end):
        if i not in self.releases:
            return 0
        style = self.releases[i][0]
        if style not in (SPEED, HESITATION):
            return 0
        extra = burst_time(style, end) - burst_time(style, start)
        # Never multiply a dash, combo or other burst with a release burst.
        return 0 if extra > 0 and self.boost(self.attack, i) > 1 else extra

    def read_options(self):
        if not self.releases or self.ball or not self.pocket():
            return
        for i, (_, option) in self.releases.items():
            if (not option or i in self.option_reads or self.trapped(i)
                    or i == self.locks[self.attack] or i in getattr(self, 'manual_routes', ())):
                continue
            # Take one read after the snap, before the break. Only use field
            # positions. Ignore a rusher behind the WR and unrelated lanes.
            if self.t < .22 + max(0, 100-self.grade(self.attack,i,'Awareness'))*.002:
                continue
            y = self.origins[i][1]
            inside = 1 if y < 25 else -1
            nearby = (self.d[j] for j in self.on_field(1-self.attack)
                      if self.bound[1-self.attack] != j and self.d[j][0] >= self.o[i][0]-1
                      and abs(self.d[j][1]-y) <= 7)
            db = min(nearby, key=lambda p:dist(p, self.o[i]), default=None)
            path = self.paths[i-1]
            if db and db[0] - self.o[i][0] >= 7:
                read = 'Comeback'
                top = min(self.x+14, 107)
                path[-1:] = [[top, y], [top-4, clamp(y-inside*3.5, 1, 49)]]
            elif db and (db[1]-y)*inside < -1.1:
                read = 'Slant'
                path[-1] = [min(self.x+22, 107), y+inside*15]
            else:
                read = 'Go'
            self.option_reads[i] = read
