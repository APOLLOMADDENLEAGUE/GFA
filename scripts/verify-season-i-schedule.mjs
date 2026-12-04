import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';

const season = JSON.parse(readFileSync(new URL('../current-season.json', import.meta.url), 'utf8'));
const expectedWindows = [
  [1, '2026-12-01', '2026-12-06'],
  [2, '2026-12-07', '2026-12-13'],
  [3, '2026-12-14', '2026-12-19'],
  [4, '2026-12-28', '2027-01-03'],
  [5, '2027-01-04', '2027-01-10'],
];
const day = value => {
  assert.match(value, /^\d{4}-\d{2}-\d{2}$/);
  const date = new Date(value + 'T12:00:00Z');
  assert.equal(date.toISOString().slice(0, 10), value, 'Invalid calendar date');
  return date;
};
const inside = (value, window) => value >= window.startsOn && value <= window.endsOn;
const key = (a, b) => [a, b].sort().join('|');

// Audit the saved data, without using the generation algorithm or its seed.
function audit(data, teams = data.teams, games = data.games) {
  const ids = new Set(teams.map(t => t.id));
  assert.equal(teams.length, 16);
  assert.equal(ids.size, 16, 'Team IDs must be unique');
  assert.equal(games.length, 120, 'There must be 120 total games');
  assert.equal(new Set(games.map(g => g.id)).size, 120, 'Game IDs must be unique');
  assert.equal(data.schedule.format, 'single-round-robin');
  assert.equal(data.schedule.gamesPerTeam, 15);
  assert.equal(data.schedule.gamesPerWeek, 3);
  assert.equal(data.schedule.startsOn, '2026-12-01');
  assert.equal(data.schedule.endsOn, '2027-01-10');
  const weeks = [...data.schedule.weeks].sort((a, b) => a.number - b.number);
  assert.deepEqual(weeks.map(w => [w.number, w.startsOn, w.endsOn]), expectedWindows);
  assert.deepEqual(data.schedule.breaks, [{name:'Christmas break', startsOn:'2026-12-20', endsOn:'2026-12-26'}]);
  for (const week of weeks) {
    day(week.startsOn); day(week.endsOn);
    if (week.number > 1) assert.equal(day(week.startsOn).getUTCDay(), 1, 'Weeks after opening week start on Monday');
    assert.equal(day(week.endsOn).getUTCDay(), week.number === 3 ? 6 : 0, 'Weeks finish on Sunday except pre-Christmas Saturday');
    for (const rest of data.schedule.breaks) assert.ok(week.endsOn < rest.startsOn || week.startsOn > rest.endsOn, 'No playing window may overlap Christmas break');
  }
  for (let i = 1; i < weeks.length; i++) assert.ok(weeks[i - 1].endsOn < weeks[i].startsOn, 'Playing weeks cannot overlap');

  const byTeam = new Map([...ids].map(id => [id, []]));
  const pairs = new Map();
  for (const game of games) {
    assert.ok(ids.has(game.homeTeamId) && ids.has(game.awayTeamId), 'Unknown team');
    assert.notEqual(game.homeTeamId, game.awayTeamId, 'A team cannot play itself');
    assert.ok(Number.isInteger(game.week) && game.week >= 1 && game.week <= 5, 'Invalid week');
    assert.ok(Number.isInteger(game.round) && game.round >= 1 && game.round <= 15, 'Invalid round');
    assert.equal(game.week, Math.ceil(game.round / 3), 'Round assigned to wrong week');
    if (game.date) {
      const timestamp = new Date(game.date);
      assert.ok(Number.isFinite(timestamp.getTime()), 'Invalid kickoff timestamp');
      const localDate = new Intl.DateTimeFormat('en-CA', {timeZone:'America/New_York', year:'numeric', month:'2-digit', day:'2-digit'}).format(timestamp);
      assert.ok(inside(localDate, weeks[game.week - 1]), 'Kickoff falls outside the assigned week');
      assert.ok(!data.schedule.breaks.some(rest => inside(localDate, rest)), 'Kickoff during Christmas break');
    }
    const pair = key(game.homeTeamId, game.awayTeamId);
    pairs.set(pair, (pairs.get(pair) || 0) + 1);
    byTeam.get(game.homeTeamId).push(game);
    byTeam.get(game.awayTeamId).push(game);
  }
  const list = [...ids];
  for (let a = 0; a < list.length; a++) {
    for (let b = a + 1; b < list.length; b++) assert.equal(pairs.get(key(list[a], list[b])), 1, 'Each pair must meet exactly once');
  }
  assert.equal(pairs.size, 120);
  for (const [id, fixtures] of byTeam) {
    assert.equal(fixtures.length, 15, id + ': must have 15 games');
    assert.equal(new Set(fixtures.map(g => g.homeTeamId === id ? g.awayTeamId : g.homeTeamId)).size, 15, id + ': must have 15 different opponents');
    for (const week of weeks) assert.equal(fixtures.filter(g => g.week === week.number).length, 3, id + ': must play three games in week ' + week.number);
    const homes = fixtures.filter(g => g.homeTeamId === id).length;
    assert.ok(homes === 7 || homes === 8, id + ': home/away must be 7/8');
    const sequence = [...fixtures].sort((a, b) => a.round - b.round).map(g => g.homeTeamId === id ? 'H' : 'A').join('');
    assert.ok(!sequence.includes('HHH') && !sequence.includes('AAA'), id + ': no three consecutive home/away assignments');
  }
  for (const week of weeks) assert.equal(games.filter(g => g.week === week.number).length, 24, 'Every week must contain 24 games');
  for (let round = 1; round <= 15; round++) {
    const fixtures = games.filter(g => g.round === round);
    assert.equal(fixtures.length, 8, 'Every round must contain eight games');
    assert.equal(new Set(fixtures.flatMap(g => [g.homeTeamId, g.awayTeamId])).size, 16, 'Every team appears once per round');
  }
}

function shuffle(items, seed) {
  const out = [...items]; let state = seed >>> 0;
  for (let i = out.length - 1; i > 0; i--) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    const j = state % (i + 1); [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
for (let pass = 1; pass <= 100; pass++) audit(season, shuffle(season.teams, pass), shuffle(season.games, pass * 7919));

const corruptions = [
  ['missing game', d => d.games.pop()],
  ['duplicate matchup', d => {d.games[1].homeTeamId=d.games[0].homeTeamId; d.games[1].awayTeamId=d.games[0].awayTeamId;}],
  ['self matchup', d => {d.games[0].awayTeamId=d.games[0].homeTeamId;}],
  ['unknown team', d => {d.games[0].homeTeamId='unknown';}],
  ['wrong week', d => {d.games[0].week=2;}],
  ['duplicate round assignment', d => {d.games[0].round=2;}],
  ['Christmas overlap', d => {d.schedule.weeks[2].endsOn='2026-12-20';}],
  ['Christmas kickoff', d => {d.games[0].date='2026-12-21T20:00:00-05:00';}],
  ['Sunday restart', d => {d.schedule.weeks[3].startsOn='2026-12-27';}],
];
for (const [name, corrupt] of corruptions) {
  const copy = structuredClone(season); corrupt(copy);
  assert.throws(() => audit(copy), undefined, 'Verifier must reject ' + name);
}
for (const game of season.games) {
  assert.ok(['scheduled','postponed','final'].includes(game.status), 'Invalid game status');
  if (game.status === 'final'&&game.resultType==='awarded') {
    assert.ok([game.homeTeamId,game.awayTeamId].includes(game.winnerTeamId),'Awarded result requires a winner');
    assert.equal(game.statsStatus,'void','Overturned game statistics must be void');
    assert.ok(game.homeScore===null&&game.awayScore===null,'No numeric forfeit score was assigned');
  }
  else if (game.status === 'final') assert.ok([game.homeScore,game.awayScore].every(score=>Number.isInteger(score)&&score>=0), 'Final games require both scores');
  else assert.ok(game.homeScore===null&&game.awayScore===null, 'Unplayed games cannot have scores');
}
const fingerprint = createHash('sha256').update(JSON.stringify({teams:season.teams.map(t=>t.id),schedule:season.schedule,games:season.games})).digest('hex');
console.log(JSON.stringify({validationPasses:100,passed:100,corruptionsRejected:corruptions.length,teams:16,totalGames:120,gamesPerTeam:15,uniqueOpponentsPerTeam:15,gamesPerTeamPerWeek:[3,3,3,3,3],leagueGamesPerWeek:[24,24,24,24,24],homeAway:'7/8 per team',maxConsecutiveHomeAway:2,weeks:season.schedule.weeks,christmasBreak:season.schedule.breaks[0],scheduleSha256:fingerprint},null,2));
