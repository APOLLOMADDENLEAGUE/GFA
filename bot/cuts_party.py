"""Private Deep Cuts rooms. A request runs atomically on the Club event loop.

The caller supplies a server-verified player key and clock. Polling drives the
timeline, but a delayed poll cannot extend a question or reopen an answer.
Rooms do not touch ranked scores or the Sevens wallet.
"""
from collections import Counter
from dataclasses import dataclass, field
import secrets

from club_store import require
from cuts_questions import match


ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
MAX_ROOMS, MAX_PLAYERS, ROUNDS = 256, 12, 7
QUESTION, REVEAL = 25, 7
AWAY, LOBBY_LIFE, RECAP_LIFE = 45, 1800, 600


@dataclass
class _Seat:
    name: str
    seen: float
    answer: str | None = None  # None is unlocked, '' is a skip or miss.
    yards: int = 0
    results: list = field(default_factory=list)
    left: bool = False


class _Room:
    def __init__(self, code, now):
        self.code = code
        self.seats = {}
        self.phase, self.round, self.until = 'lobby', 0, 0
        self.expires = now + LOBBY_LIFE

    @property
    def host(self):
        # Insertion order also determines who takes over when the host leaves.
        return next((key for key, seat in self.seats.items() if not seat.left), None)

    def join(self, player, handle, now):
        require(self.phase == 'lobby', 'That game has already started.', 409)
        require(len(self.seats) < MAX_PLAYERS, 'That room is full.', 409)
        if not handle:
            used = {seat.name for seat in self.seats.values()}
            handle = next(f'Guest {n}' for n in range(1, MAX_PLAYERS+1) if f'Guest {n}' not in used)
        self.seats[player] = _Seat(handle, now)

    def start(self, player, draw, now):
        require(player == self.host, 'Only the host can start.', 403)
        if self.phase != 'lobby':
            return  # Retried start must not redraw or reset the timer.
        require(len(self.seats) >= 2, 'Invite at least one more player.')
        questions = list(draw())
        require(len(questions) == ROUNDS, 'Questions are loading. Try again shortly.', 503)
        self.questions = questions
        self.phase, self.until = 'question', now + QUESTION
        self.expires = now + ROUNDS * (QUESTION + REVEAL) + RECAP_LIFE

    def lock(self, seat, data, now, score):
        index, text = data.get('round'), data.get('text', '')
        require(type(index) is int and 0 <= index <= self.round and self.phase != 'lobby',
                'Check the current question.')
        require(isinstance(text, str) and len(text) <= 96, 'Use at most 96 characters.')
        # A late request, duplicate tap or a stale tab gets the current view.
        if self.phase != 'question' or index != self.round or seat.answer is not None:
            return
        seat.answer = (match(self.questions[index], text) or '') if text.strip() else ''
        self.check_ready(now, score)

    def check_ready(self, now, score):
        if self.phase == 'question' and all(s.left or s.answer is not None for s in self.seats.values()):
            self.reveal(now, score)

    def reveal(self, at, score):
        # Keep all starting seats in the denominator. Leaving cannot retract a
        # locked answer, expose raw guesses or change another player's rarity.
        counts = Counter(s.answer for s in self.seats.values() if s.answer)
        total = len(self.seats)
        for seat in self.seats.values():
            answer = seat.answer or ''
            count = counts[answer]
            gain = score(count, total) if count else 0
            seat.yards += gain
            seat.results.append(dict(answer=answer, count=count, total=total, yards=gain))
        self.phase, self.until = 'reveal', at + REVEAL

    def advance(self, now, score):
        if self.phase == 'lobby':
            self.seats = {k:s for k,s in self.seats.items() if now - s.seen < AWAY}
        while self.until and now >= self.until:
            if self.phase == 'question':
                self.reveal(self.until, score)
            elif self.round == ROUNDS - 1:
                self.expires = self.until + RECAP_LIFE
                self.phase, self.until = 'done', 0
            else:
                self.round += 1
                self.phase, self.until = 'question', self.until + QUESTION
                for seat in self.seats.values():
                    seat.answer = None

    def view(self, player):
        me, host = self.seats[player], self.host
        players = []
        for key, seat in self.seats.items():
            other = dict(name=seat.name, me=key == player, host=key == host, yards=seat.yards,
                         locked=seat.answer is not None or self.phase in ('reveal', 'done'), left=seat.left)
            if self.phase == 'reveal':
                last = seat.results[-1]
                other.update(answer=last['answer'], gain=last['yards'])
            players.append(other)
        results = []
        for index, result in enumerate(me.results):
            q = self.questions[index]
            results.append(dict(result, prompt=q['prompt'], category=q['category'], answers=list(q['answers'])))
        out = dict(mode='room', code=self.code, phase=self.phase, round=self.round, until=self.until,
                   players=players, results=results, yards=me.yards, host=host == player,
                   locked=me.answer is not None or self.phase in ('reveal', 'done'))
        if self.phase in ('question', 'reveal'):
            q = self.questions[self.round]
            out['question'] = dict(prompt=q['prompt'], category=q['category'])
        return out


class Rooms:
    def __init__(self):
        self.rooms = {}

    def request(self, player, handle, d, draw, score, now):
        require(isinstance(d, dict) and isinstance(player, str) and player)
        op = d.get('op')
        require(op in ('host', 'join', 'start', 'poll', 'lock', 'leave'))
        if op == 'host':
            # Reclaim abandoned rooms before allocating. Do this on allocation
            # rather than paying for a global scan on each player's poll.
            for code, room in list(self.rooms.items()):
                if room.phase == 'lobby':
                    room.advance(now, score)
                if now >= room.expires or not room.seats:
                    del self.rooms[code]
                elif room.phase == 'lobby' and room.host == player:
                    room.seats[player].seen = now
                    return room.view(player)
            require(len(self.rooms) < MAX_ROOMS, 'Rooms are busy. Try again shortly.', 503)
            code = ''.join(secrets.choice(ALPHABET) for _ in range(6))
            while code in self.rooms:
                code = ''.join(secrets.choice(ALPHABET) for _ in range(6))
            room = self.rooms[code] = _Room(code, now)
            room.join(player, handle, now)
            return room.view(player)

        raw = d.get('code')
        require(isinstance(raw, str) and raw.isascii() and len(raw.strip()) == 6, 'Enter a six-character room code.')
        code = raw.strip().upper()
        room = self.rooms.get(code)
        missing = 'That room has expired or the code is incorrect.'
        require(room is not None, missing, 404)
        room.advance(now, score)
        if now >= room.expires or not room.seats:
            del self.rooms[code]
            require(False, missing, 404)
        if op == 'join' and player not in room.seats:
            room.join(player, handle, now)
        seat = room.seats.get(player)
        require(seat and not seat.left, 'Join the room first.', 403)
        seat.seen = now
        if op == 'leave':
            if room.phase == 'lobby':
                del room.seats[player]
            else:
                seat.left = True
                room.check_ready(now, score)
            if room.host is None:
                del self.rooms[code]
            return {}
        if op == 'start':
            room.start(player, draw, now)
        elif op == 'lock':
            room.lock(seat, d, now, score)
        return room.view(player)
