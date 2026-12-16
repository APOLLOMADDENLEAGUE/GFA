"""Shared challenges. Both players see the same looks and play on one clock."""
import random

R = random.SystemRandom()
DISTANCES = (25, 32, 39, 46, 53)
CONCEPTS = ('Flood', 'Switch', 'Levels', 'Posts', 'Curl')
WORDS = {
    3: 'run cut fly air win end gap hit red hot out',
    4: 'pass play punt snap sack kick down zone yard rush read juke line flag deep goal hike ball loft team gain',
    5: 'blitz chain coach route score field spike catch block drive first hands squad throw tight guard break speed',
}


def phrase():
    # Identical word-length mix, never a truncated word or a trailing space.
    four = R.sample(WORDS[4].split(), 5)
    five = R.sample(WORDS[5].split(), 2)
    # Phones wrap at character 20. Keep the break between words.
    first = R.sample(WORDS[3].split(), 1) + four[:2] + five[:1]
    second = four[2:] + five[1:]
    R.shuffle(first)
    R.shuffle(second)
    return ' '.join(first + second)


class Series:
    def __init__(self, mode, count, scores):
        self.mode = mode
        self.count = count
        self.scores = scores
        self.history = [[] for _ in range(count)]
        self.plays = R.sample(CONCEPTS, len(CONCEPTS))
        self.turn = 0
        self.start(0)

    def start(self, now):
        self.turn += 1
        self.open = now + (2.6 if self.turn == 1 else 1.35)
        self.complete_at = None
        self.charge = [None] * self.count
        self.replies = [None] * self.count
        if self.mode == 'kick':
            self.limit = 9
            self.wind = R.choice((-1, 1)) * R.randint(1, min(self.turn + 1, 5))
            self.distance = DISTANCES[self.turn-1]
            self.width = round(.30 - .028 * self.turn, 3)  # half the opening in aim units
            self.ideal = round(.37 + .09 * self.turn, 2)
            self.margin = round(.15 - .009 * self.turn, 3)
            self.period = round(1.6 - .08 * self.turn, 2)  # seconds from zero to full
        else:
            self.free = R.randrange(3)
            self.signal = R.uniform(.66, 1.45)
            self.limit = self.signal + 1.5

    def record(self, i, now, label, points=0, **extra):
        result = dict(label=label, points=points, **extra)
        self.replies[i] = result
        self.history[i].append(result)
        self.scores[i] += points
        if all(self.replies):
            self.complete_at = now + 1.6

    def input(self, i, data, now):
        elapsed = now - self.open
        if (type(data.get('turn')) is not int or data['turn'] != self.turn or self.replies[i] or
                elapsed < 0 or elapsed >= self.limit):
            return False
        op, n = data.get('op'), data.get('n')
        if self.mode == 'kick':
            if op == 'charge' and self.charge[i] is None:
                self.charge[i] = now
                return True
            if op != 'kick' or type(n) is not int or abs(n) > 1000 or self.charge[i] is None:
                return False
            # Only the direction comes from the controller. Measure the hold here.
            power = 1 - abs(1 - ((now - self.charge[i]) / self.period) % 2)
            aim = n / 1000
            drift = self.wind * .12
            mark = aim + drift
            if power < self.ideal - self.margin:
                label = 'Short'
            elif power > self.ideal + self.margin:
                label = 'Overhit'
                mark += (1 if mark >= 0 else -1) * (self.width + .15)
            elif abs(mark) > self.width:
                label = 'Wide right' if mark > 0 else 'Wide left'
            else:
                label = 'Good!'
            self.record(i, now, label, 3 if label == 'Good!' else 0,
                        distance=self.distance, power=round(power, 3), aim=aim, mark=round(mark, 3))
        else:
            if op != 'throw' or type(n) is not int or n not in range(3):
                return False
            lag = elapsed - self.signal
            good = lag >= 0 and n == self.free
            label = 'Complete' if good else ('Too early' if lag < 0 else 'Picked off')
            self.record(i, now, label, max(10, 100 - round(lag * 60)) if good else 0,
                        lane=n, ms=round(lag * 1000) if lag >= 0 else None,
                        play=self.plays[self.turn-1])
        return True

    def tick(self, now):
        if now >= self.open + self.limit:
            for i in range(self.count):
                if not self.replies[i]:
                    if self.mode == 'read':
                        self.record(i, now, 'Sacked', play=self.plays[self.turn-1])
                    else:
                        self.record(i, now, 'Expired', distance=self.distance)
        if self.complete_at is not None and now >= self.complete_at:
            if self.turn == 5:
                return True
            self.start(now)
        return False

    def winner(self):
        if self.count == 1:
            return 0 if self.scores[0] >= (9 if self.mode == 'kick' else 225) else 1
        if self.scores[0] != self.scores[1]:
            return int(self.scores[1] > self.scores[0])
        return None

    def view(self, i, now):
        elapsed = now - self.open
        out = dict(time=round(elapsed, 3), turn=self.turn, scores=self.scores,
                   result=self.replies[i], answered=[bool(r) for r in self.replies],
                   rounds=[r['points'] for r in self.history[i]])
        if self.mode == 'kick':
            out.update(distance=self.distance, width=self.width, wind=self.wind, ideal=self.ideal,
                       margin=self.margin, period=self.period, limit=self.limit,
                       held=None if self.charge[i] is None else round(now-self.charge[i], 3))
        else:
            # Do not leak the open lane or the instant the coverage will break.
            live = elapsed >= self.signal
            out.update(play=self.plays[self.turn-1], free=self.free if live else -1,
                       gap=round(elapsed-self.signal, 3) if live else None)
        return out
