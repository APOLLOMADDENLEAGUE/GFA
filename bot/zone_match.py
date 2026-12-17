"""Pattern matching for Sevens. Assignments change from observed movement only."""
from math import dist
from club_league import clamp

JOBS = ['Auto', 'Man', 'Rush', 'Spy', 'Flat', 'Hook', 'Deep']
AUTO, MAN, RUSH_JOB, SPY, FLAT, HOOK, DEEP = range(len(JOBS))
ZONE_DEPTH = {FLAT: 5, HOOK: 10, DEEP: 15}


def allocate(bids):
    """Find the best set of distinct matches. At most six eligible targets.

    Keeping the best score per receiver mask also handles two receivers who
    enter one zone when only the outside corner can cover the wider one.
    """
    scores = {0: (0, ())}
    for i, options in bids.items():
        updated = scores.copy()
        for mask, (total, matches) in scores.items():
            for j, value in options.items():
                bit = 1 << j
                if mask & bit:
                    continue
                key = mask | bit
                if key not in updated or total + value > updated[key][0]:
                    updated[key] = total + value, matches + ((i, j),)
        scores = updated
    return dict(max(scores.values(), key=lambda pair: pair[0])[1])


class MatchCoverage:
    def snapshot(self, skill):
        lag = clamp(.11 + (98-skill)*.005, .09, .4)
        seen = next((p for t,p in reversed(self.frames) if t <= self.t-lag), self.origins)
        earlier = next((p for t,p in reversed(self.frames) if t <= self.t-lag-.12), self.origins)
        return self.combos.decoy(self, seen, earlier)

    def zone_center(self, role, lane):
        depth = ZONE_DEPTH[role] + self.depth*2
        if self.down >= 3 and role == HOOK:
            depth = clamp(self.line-self.x, 6, 14) + self.depth
        return min(106, self.x+depth), 5+lane*10+self.shade*3

    def match_zones(self):
        """Claim entering routes together, before any defender takes a step.

        A route can leave its original area. Carry it until a teammate has
        leverage to take it over. A free safety can then cap a second threat.
        Human-controlled DBs are never assigned movement or relied on to chase.
        """
        side = 1-self.attack
        available = [i for i in self.on_field(side) if i != self.bound[side]
                     and self.t >= self.stunned.get(i, -1) and not self.human_defender(i)]
        zones = [i for i in available if self.job(i)[0] in ZONE_DEPTH
                 or self.job(i) == (MAN, self.bench)]
        if not zones:
            return {}
        old = {j:i for i,j in (self.zone_matches or {}).items() if i in zones}
        men = {self.job(i)[1] for i in available if self.job(i)[0] == MAN}
        eligible = self.receivers()
        bids = {}
        for i in zones:
            role, lane, skill, _ = self.coverage_read(i)
            anchor, center = self.zone_center(role, lane)
            seen, _ = self.snapshot(skill)
            span = (16 if role == DEEP else 12) + (2 if self.style(side,i) == 'Coverage specialist' else 0)
            options = bids[i] = {}
            for j in eligible:
                x, y = seen[j]
                if j >= 4 and x < self.x+2:
                    continue
                lateral = abs(y-center)
                depth = x-anchor
                incumbent = old.get(j)
                carrying = incumbent == i
                if not carrying and (lateral > span or role != DEEP and depth > 8):
                    continue
                gap = dist(self.d[i], seen[j])
                if incumbent is not None and not carrying:
                    # A receiver crossing a painted boundary alone is not a
                    # handoff. The next DB needs to be there or over the top.
                    if gap > 4.5 and (self.d[i][0] < x or abs(self.d[i][1]-y) > 4.5):
                        if gap >= dist(self.d[incumbent], seen[j])-1.5:
                            continue
                # Fill uncovered lanes before helping man coverage. Deep backs
                # take verticals while flats and hooks fit underneath routes.
                cost = lateral + .45*gap + .55*abs(depth)
                if role == DEEP:
                    cost -= clamp(depth, -8, 12)*.75
                else:
                    cost += max(0, depth-2)*1.5
                value = (30 if j in men else 64) - cost + (3 if carrying else 0)
                if carrying or value > 0:
                    options[j] = max(2, value)
        return allocate(bids)

    def cover_mark(self, i, read=None):
        role, j, skill, _ = read or self.coverage_read(i)
        if role == RUSH_JOB:
            return self.o[0]
        seen, earlier = self.snapshot(skill)
        if role == SPY or (role == MAN and j == 0):
            x, y = seen[0]
            return [max(self.x+3,x+6)+self.depth, clamp(y+self.shade,1,49)]
        if role in ZONE_DEPTH:
            anchor, lane = self.zone_center(role, j)
            matches = self.zone_matches if self.zone_matches is not None else self.match_zones()
            j = matches.get(i)
            if j is None:
                return [anchor, lane]
        x, y = seen[j]
        dx, dy = (clamp((seen[j][k]-earlier[j][k])*.67, -1.3, 1.3) for k in (0,1))
        cushion = clamp((skill-40)/55,.15,1)*self.bias
        holding = self.urgent(self.attack) and self.score[1-self.attack] > self.score[self.attack]
        dx += cushion*1.7 + (.85 if holding else 0) + self.depth*1.5
        dy += self.shade*1.2
        if self.style(1-self.attack,i) == 'Shutdown corner':
            dx -= .42
        if self.down >= 3 and self.line-6 < x < self.line and not holding:
            dx += min(1.6,(self.line-x)*.42)
        if role in ZONE_DEPTH:
            # Maintain the initial drop, then turn and run with the receiver.
            floor = anchor if role == DEEP else anchor-5
            lead = 3.6 if role == DEEP else 1.8
            return [min(107,max(floor,x+lead+dx)),clamp(y+dy,0,50)]
        mark = x+(.64 if self.call == 3 else 1.48)+dx
        # Off-man DBs keep their cushion through a straight release. Press
        # corners still step up for a jam and can lose at the line.
        if self.call != 3 and self.t < .55:
            start = self.origins[j]
            if x >= start[0] and abs(y-start[1]) < 1.7:
                mark = max(mark,start[0]+4)
        return [mark,y+dy]
