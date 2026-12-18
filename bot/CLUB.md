# GFA Club

The league header links to /club/. GitHub Pages serves the HTML, CSS, player art and scripts. The existing bot service hosts the /club API and the /club/live game socket. The site origin and API base are pinned in club.py and club/club.js. The bot needs its existing storage volume, Discord client credentials and approved callback. Use a single instance for SQLite, OAuth handshakes and active rooms.

## Game connections

The games try the live socket first. If the first game or lobby frame has not arrived after four seconds, the client switches to HTTPS. Open `/club/?connection=https#sevens` to test that route directly. A retry uses the same entry identifier. Accepted account games resume without a second stake. The existing arena still owns the clock, lineup, controls and results.

HTTPS clients post to `/club/link` for a temporary seat, then `/club/frame` for the newest snapshot and `/club/input` for ordered controls. Seat keys stay in memory and out of URLs. Idle seats expire after six seconds, followed by the usual reconnect grace period. Run `node scripts/verify-game-link.cjs` for deterministic tests of stalled upgrades and fallback behavior.

## Accounts and storage

The database is club.sqlite3 beside tournament.sqlite3 on the volume. Back it up with SQLite's online backup API. The Club uses separate session hashes, account IDs, card instances and a signed-amount ledger. Do not put the database or runtime files in the repository. This is play currency only. There is no deposit or redemption endpoint.

The email address is a login identifier. Email ownership is unverified and never grants roles. Passwords use scrypt. Registration and recovery return a one-use reset code. Save it privately. Sessions expire 14 days after sign-in. “Keep me signed in” is checked by default for email and Discord. The browser stores the encrypted session and a non-exportable Web Crypto key in IndexedDB. A random localStorage reference identifies the active record. The server validates the session on every visit. Sign out removes the saved record, notifies other tabs using it and requests revocation on the server. With the option unchecked or persistent storage blocked, the session lasts only in the current tab. Older tab-only sessions keep that behavior until the next sign-in. The Discord verifier and game resume marker remain tab-specific. Discord uses identify only. A separate cookie and one-use challenge protect the handoff. Only Discord-authenticated sessions matching tournament organizer IDs, guild owner or application owner receive commissioner controls.

Open `/club/#recover` to reset a password. An optional public username in `/club/#recover=Username` fills in the form. Never include a password, recovery code, or email in the link. The member must enter their saved one-use code on the site. They may also replace their sign-in email during the reset. A successful reset rotates the code, revokes sessions, and keeps the same member ID. Save the replacement code privately, then sign in with the updated credentials.

## League data and controls

The server checks current-season.json, data.json and champions.json on the official site every three minutes, falling back to the main branch. The last valid snapshot is cached on the volume. New picks pause if the snapshot is over 15 minutes old. League statistics are read-only. Review the event IDs, season prefix and card mappings before a new season.

In Picks, a commissioner can use Set lock on a matchup and Manage under Futures. Set a close before actual kickoff. Without a precise time, the default is the start of the scheduled day or week in New York. Use Close now if kickoff moves earlier. Prices are fixed when accepted. Posting a final result automatically settles open tickets. Official award and Bowl choices require final confirmation. Corrections to already settled tickets require review and a compensating ledger entry. Do not delete transaction history.

## Games

A starter gives two selected current cards and five random 56–68 OVR cards. All starter assets are bound. Game Day, Pro, Elite and Dynasty packs cost 250, 500, 900 and 1,500 play coins. Each grants two distinct lower-rated base editions and a featured draw of at least 75, 80, 85 or 90 OVR respectively. `PACKS` and `PACK_BANDS` in `club_store.py` drive the shop and the server. Weights are basis points for disjoint OVR bands in descending order. The chances of a 100 are 0.01%, 0.02%, 0.05% and 0.10%. The chances of a 99 are 0.1%, 0.25%, 0.6% and 1.25%. Each card in a band has equal probability. Signed-in pack purchases require a starter and use the existing transactional journal and nonce. Signature outfits are fixed across jerseys and cannot be overwritten by gear. Both tournament lineups are playable as free exhibitions, with their logos from the original champion posters. Event ratings are fixed, separate from season stats. All pack cards are tradable. Inventory holds edition keys, so live Season I cards follow the official refresh. Ratings use 70% season production adjusted for schedule length and 30% per-game performance against historical peers by role. Each appearance unlocks one sixth of the potential increase over 55, up to six games. This applies to attributes and throw power too. A one-game card tops out at 62. Base overall is capped at 98. The Sevens gear shop previews the field sprite in both uniforms. Helmets, visors, gloves, sleeves and cleats are cosmetic. Signed-in players can unlock them with play coins. Equipment unlocks are account-wide and the appearance is set per card instance. Selling a card clears the equipped styles and preserves the seller's unlocks. Each listing escrows the leading bid and locks the asset. Pending paid games refund on restart. A 15-second reconnect window covers short disconnects. The cap on solo challenge entries and free-play rewards resets at midnight in New York.

Open /club/#sevens for the game menu. Exhibitions use temporary rosters without coins, records or campaign changes. Online games open with a midfield introduction and coin toss, followed by four 60-second quarters. Solo quarters last 45 seconds. Marrero and Aidan recap the first half. Both coaches must agree to skip a live halftime. Kickoffs open each half, with the other team receiving after halftime. Land a kick in the end zone for a touchback at the 25. A touchdown earns six, followed by an untimed PAT from 33 yards or one play from the two. Field goals are available from the opposing 43 or closer. Stop the server-timed meter in gold. First downs require 20 yards or the goal line. After an in-bounds tackle the clock runs through the huddle. Three timeouts per half stop the clock and reset readiness. The play clock is 12 seconds online and 16 solo. A delay costs five yards or half the distance. The next expiry forces a snap. Regulation kickoffs can be onside with at most a 12% recovery chance at the exact center of the meter. In untimed overtime each side gets a kickoff and a drive with two timeouts apiece. If the game stays tied after both drives, the next score wins.

A coach can offer 1–5 unbound, unlisted bench cards on each side by exact username. Offers expire after 24 hours. Acceptance rechecks the copies and transfers both sides in the same transaction. A card moving to a lineup, listing, trade or set invalidates other offers. Equipment remains with the coach.

Each of the 16 Season I sets uses the December 16 roster including substitutes. Each coach can turn in a full set of eligible base cards once for its special edition. Consumed copies remain in inventory history with bound=2. Game Day base draws cover 55–74 OVR so every required player can drop.

The selected defender moves only on user input. Switch prioritizes a free defender at the catch point or in the runner’s path. Zone teammates match distinct receivers from delayed observations, carry verticals and exchange crossers when help is in position. In Practice → Zone coverage, dashed lines show current AI matches. Regular games send no match lines. Playbooks can save up to 24 defenses per device, with assignments for each defender. When the offense locks first, the game clock stops until the defense selects a call or the play clock expires. A late lock gives the defense at least three seconds.

On passing downs, Pass block and blocking skill compete against defensive rating to set the initial hold time. AI and manual rushers use the same contests, with an early swim or late spin once per rusher per play. A blocker occupied by another rusher can only chip a second one. Speed affects pursuit and routes. Tight coverage can break up a pass without a turnover or a charged receiver drop. Ordinary catches allow immediate tackle contact. All 14 players get two directional bursts per snap. AI dash decisions use OVR. An engaged rusher cannot dash out of a block. DB defense and receiver skill determine contested picks. Throw power sets pass velocity and a base range of 30–60 yards.

Cards with a signature and base cards rated at least 96 OVR when the game starts can earn abilities in their assigned lineup position. The X under each eligible player is silver by default, gold when ready and glowing white during the effect. Both teams see the markers. Charged abilities activate once per match. With Frames gives a passive bonus on every recorded catch. Cannon follows three completions, Phantom follows 20 positive QB rush yards, High Point follows two receptions and Surge follows a lineman’s sack. Progress is visible in the pause menu. Conversions and returns do not add to offensive yardage or consume abilities.

Sevens protocol version 13 requires refreshed clients for matchmaking and packs. Signature powers override a standard ability by position. The visible effects and usage counts come from the server. Solo games support pause and slower aiming. Live routes are private to the offense. The device-local playbook stores up to 24 plays and imports the previous slot. GFA2 codes share names, formation, play, route offsets, receiver releases and option choices. Older codes load with standard releases. The server validates movement, throws, coverage and routes. Games close after 45 minutes. Season mode uses 15 regular games and an eight-win playoff threshold. All-time rosters use linked editions, with reserves for short rosters. Five historical teams without player links and the Philly Cheesesteaks are available as uniforms without an all-time roster. Player art falls back to team marks. Uniform designs use team colors.

Sevens practice includes Option routes, QB motions and Open-field tackles. On a standard pass, use WR · QB · Adjust to set releases and enable option routes by receiver. The receiver reads leverage after the snap and can run a go, slant or comeback. Press defenders can predict a release in Assignments. Opponents and spectators cannot inspect private play calls.

Cycle throwing motion with 9 and pump fake once per snap with F. Sidearm, jump and off-platform throws have different windups and range. On defense, use Z to wrap, X for a hit stick, C to attempt a strip or B for an ankle tackle. Drive into a wrap to move the pile. Personal defense statistics include tackle assists and forced fumbles. Stadium momentum changes crowd sound, lights, sideline reactions and commentary. It has no effect on ratings or play outcomes.

Open `/club/#dash`, `/club/#kick` or `/club/#read` for the arcade. Visitors can practice without a record, coins or account. Signed-in players can play solo, enter a quick match or share a private room code. Both players must choose the same game and entry. Free play rewards are capped at 300 per day across all games. Optional 25-coin challenges pay 50 total to the winner and return both entries on an online tie. The solo challenge limit is 12 per day.

- 40-Yard Dash uses 40 characters with 10-yard splits. Type on the touch keyboard or use a physical keyboard. Free races show personal-best pace. The challenge target is 15 seconds. At 90 seconds the online leader wins or equal progress draws.
- Uprights uses five shots from 25 to 53 yards. Aim one tick into the wind per unit. Hold the kick button or Space and release in the green band. Three makes win a solo challenge.
- Pocket Read uses five timed passing plays. Select a lane or press 1–3 when a defender pulls away. Faster completions earn more points. Score 225 to win solo.

The server runs a shared clock, selects the same conditions for both players, measures kick power and only discloses the open receiver when coverage breaks. Kicking and passing clients send `arcade: 2` when joining.

### Deep Cuts

Open [Deep Cuts](/club/#deepcuts) from the Club arcade. One daily challenge has seven prompts. A new set starts at midnight in New York. Everyone plays the same frozen prompts and answer keys that day, even after a league refresh or server restart. The sources are current rosters and valid game logs, team results, the S1–S4 archives, weekly and season awards and champions. Aliases map to one answer. The server accepts conservative, unambiguous typos and never sends a question’s answer list before the player commits.

The first person with a particular answer gains 99 yards. Other scores depend on the share of players who submitted that answer on that play. A shared answer under 2% gains 85, 2% gains 60, 5% gains 35, 15% gains 15 and 30% gains 5. Misses and skips count as plays for zero yards. Later submissions can change a completed score until midnight. Daily and all-time boards count only completed signed-in dailies. All-time totals include the live day. Guest previews use the same questions and compare only against ranked entries. They do not add votes, scores or coins.

A completed signed-in daily with at least one valid answer awards up to 50 play coins, once per account and day, under the shared 300-coin arcade limit. A separate play history tracks solo completions, perfect runs, correct answers and daily streaks. The Locker offers three runners, stadiums and celebrations. The unlocks are cosmetic. The selected look stays on this browser. Guest progress uses a random device key and can expire after 30 days of inactivity. Guests should sign in before starting for account credit.

Unlimited uses each player’s first answer per question in a separate practice pool, retained for up to 90 days. Replays can compare a new guess with other players without adding extra votes. A private room has 2–12 seats and a six-character invite code. Each prompt closes after 25 seconds or when everyone locks in. A seven-second reveal shows the correct picks and yards. Hosts can pass leadership by leaving the lobby. Rejoin with the same account or guest device and room code. Private scores stay in the room. Active rooms and unfinished unlimited runs are in memory and end on restart. League stats and Sevens ratings never change.

## Player ratings

Open a card and select **Player ratings**. Receiving, Passing, Running, Defense and Line show the same base numbers that the server loads at kickoff. The inspector opens on the position most relevant to the card. Every card includes all positions for two-way play and trick passes. Choose **Compare with another card** to put two editions side by side. The first card stays on the left. Green highlights the higher rating. The library search also accepts specialties such as “Press corner” and “Deep threat”.

Only 100 OVR editions can have base grades of 100. Speed is capped at 99 for every edition except Double Dash Demon Chazz and Glitch 1.1 Jimmy Numbers, both at 100. Temporary powers still apply during the match. For example, 99 Sparks has 99 speed and 86 contested catch, while 99 DongFrog has 92 speed and 99 contested catch. BonillaX has 99 break tackle.

Special editions have fixed strengths and tradeoffs by card ID. For regular and archive cards with fewer than two recorded games, Sevens shifts up to four points per matchup rating between pairs of skills. The same edition always gets the same shifts for the same inputs and keeps the same total. These are game settings. Official player stats never include them.

- Release competes with Press at the line. Catching changes reach. Ball tracking helps an automatically controlled receiver reach a lead pass. On a contested target, Contested catch and defensive Ball skills affect possession. Ball skills also affects swats.
- Man coverage and Zone coverage use the assignment after the snap, including individual overrides. They affect reaction and footwork. A selected defender still stops with a neutral stick.
- Short, Mid and Deep accuracy reduce pressure errors and wind drift. Use the depth beyond the line of scrimmage, with blends at 8–14 and 20–28 yards. A clean throw in still air goes where aimed. The current passer supplies the ratings even on trick plays.
- Carrying reduces fumbles on hard hits. Break tackle competes with Tackling, alongside approach angle, speed, timing and help.
- Pass block also counters rush moves. Bull rush uses Power moves. Speed, swim and spin use Finesse moves.

The catalog keeps the 17 grades in `ratings`, separate from the seven original `attributes` used on the compact card back. They are game estimates based on underlying skills, position, available league production and edition strengths. The formulas limit the influence of small samples and skip missing data. They do not feed OVR, inventory or league totals. With Frames boosts the new grades for that match only. The Island keeps its own equal ratings.

## Showtime and Out of Position

Open [Sevens → Special cards](/club/#specials) to inspect these 12 editions and try them in a free exhibition. Each Eden edition has its own lineup. Game Day, Pro, Elite and Dynasty can each award any of the 12 in their featured slot. The published odds for each OVR range remain unchanged. You can also use trades and auctions to collect specific editions.

| Free exhibition | Featured cards |
| --- | --- |
| Kreck + Seen | Kreck, Seen, Eden ’em up and Flavortown Resp |
| Fear • In Memory | Fear’s 99 OVR FLEX tribute with the GFA crest |
| Mr 200 + DEVIL + Bloopy | Mr 200 Eden, Tasmanian DEVIL and Bloopy |
| ColeWorld QB + MvP WR | The Out of Position pair, With Frames Eden and Thank You Next Quan |

The following effects apply in the featured lineup positions. Progress ends with the match. Club stores the original card ratings and keeps official league statistics separate.

| Edition | How to use the power |
| --- | --- |
| 93 Eden ’em up | Catch two passes. Hungry Hands adds a yard of reach and improves contested catches on the next target. |
| 90 Mr 200 | Gain 200 receiving yards, including yards after the catch. The next target gets two extra yards of reach and a two-second burst after the catch. |
| 91 With Frames | Start at 30 FPS. Each recorded catch adds 10 FPS above Eden and one point to every playing attribute for this game. The card stays 91 OVR. |
| 95 Seen • Game Sealer | Make two tackles or interceptions in any combination. On the next defensive snap, Seen dives for a pick on a throw to his man or within five yards. |
| 96 Kreck • NGL MVP Champion | Give the Philly Cheesesteaks’ #1 RB two catches or sweeps. Philly Special on his next sweep or target gives him 0.8 seconds of tackle protection and 50% extra speed for 1.4 seconds. |
| 93 DEVIL • Tasmanian | Catch two passes. On the next target a successful catch starts a two-second tornado that breaks tackles. |
| 99 Resp • Flavortown | Make a tackle or sack. Grill Master speeds up the next block shed and slows nearby runners. |
| 96 Bloopy • Bloopy Tech | Catch two passes. Quick Step speeds up pursuit of the next lead pass and adds a one-second burst on the catch. |
| 99 Quan • Thank You Next | Catch two passes. On the next target, the catch gives Quan one second of tackle protection and a 1.5-second sprint. |
| 99 Fear • In Memory | Catch two passes. Legacy adds two yards of reach, stronger hands in traffic and brief tackle protection on the next target. |
| 93 ColeWorld • Captain America | Complete three passes to summon Mjolnir. Choose a lightning pass, a strike that stuns a rusher for 1.25 seconds or a flying QB run in the huddle before each of the next two offensive snaps. |
| 92 MvP • JD11 | Catch two passes. On his next target MvP closes on the ball faster, reaches 1.1 yards farther and accelerates after the catch. |

## Signature combos and player reactions

Open `/club/#duos` to play the four new Duos exhibitions for free. Any edition of the named players in the right starting spots can link in a regular match. Each pair has one activation per team per match. On a standard play, complete a pass to CSN for a lightning lob with ColeWorld on his next target or a chip block with Icczz on Mesh. Complete a pass to Dong and call Fly to trigger his double move with MvP. An interception or opposing fumble recovery primes Kreck and Seen for two seconds on their next regular offensive snap. Mesh and Fly require the original routes and computer control of the affected runners. During a match the pause menu shows progress for your own team only.

On offense, choose Tricks in the playbook (default Y). The reverse and double pass transfer passing controls to the WR. Use 0 to target the QB. A fake field goal is available from the opposing 43 or closer in regular seven-a-side play. A hook and ladder needs a catch by WR1 and an available WR2 trailing for the pitch. The defense can steal a backward toss. Pitch with O to chain legal laterals, up to five per play. Use N for a single fake slide on a QB scramble.

Choose one hand (7) for reach, toe tap (8) to secure a sideline ball or dive (E) in the direction of the stick. Time a jump (G) near the green mark 0.22 seconds before arrival. A defender can swat (Z) or try for an interception (X). A receiver can try a rip (F) in the final 0.18 seconds. Touch controls and remappable keys are under How to play.

Marrero and Aidan default to captions. The pause menu controls captions and optional browser speech. Signed-in head-to-head rematch lines use the last result and streak for up to 24 opponents stored on this device. Match events carry the player and slot through the whistle for replays and reactions. Preview a special edition with View model → Signature. Custom celebrations take priority in live games. Combo state, catch choices and reactions never alter saved card attributes or league statistics.

## Sevens 3.0

Keep the bot and Club assets on the same protocol. Official league feeds remain read-only to the game. XP, trophies, personal copy statistics, friendships, event standings and uniform designs are Club data. Playing cannot raise a card rating.

- The Island is free. Guest practice, private rooms and a separate 1v1 ladder use an AI passer and five routes per side.
- Play Now and Online support position lock, Sudden Death and Red Zone Royale. Private hosts can enable offside and pass interference. Short formats have no entry fees.
- Showcase uses published players for free exhibitions. Weekly and single-game lineups use valid Season I logs. What If allows slot swaps within its seven. Archive awards are displayed only where player identities match.
- Competitions includes a Friday–Sunday Eastern league with 15 games, King of the Hill, matching play-coin stakes, loan drafts, salary cap and live 8- or 16-coach brackets. Both coaches must confirm matching stakes. Unmatched searches cost nothing.
- Clubhouse includes friend invitations, opt-in public games and spectators, challenges, a free pass, trophies and personal stats. Commissioner challenge controls require the existing Discord admin sign-in.
- Trade Block, counteroffers, wishlist alerts, locks and copy history are in Club. Duplicate exchanges use the existing packs. The master set checks all 16 prior claims, including those made before this release.
- Team Studio controls the crest, colors, field branding and celebrations. My Replays stores saved plays on the current browser. Video export and native sharing depend on browser support.

## Sevens 2.0

Deploy the Club backend and the static Club assets together. Refresh open tabs after deployment. The arena is in memory, so restarting the process ends active games. Existing pending entries are reconciled at startup. The database changes add tables and leave official league files untouched.

* Party football is free. The host can invite a second side or search for an equally sized squad. Each side has one to seven seats and AI fills gaps. Captains bring their starting seven and call plays. Use the separate spectator code for read-only access. A Club account and starter are required.
* Ranked is free 1v1. Eight-week seasons start on December 14, 2026 Eastern. Coach rank starts at 250 RP, with tiers every 500 through Champion at 2,500. The top 25 with a win earn Legend placement. Matching widens while waiting. Up to three public meetings per pair count each hour. Only the coach’s record and rewards change.
* Zero Below runs December 1–25 Eastern in Valhalla. The December 25 Cup counts the first three event games. Daily claims reset at midnight Eastern. Contributors to the 50-touchdown goal can claim the Ice helmet through January 7. Three mystery backs stand in for winter cards until December 25, 2026 at midnight Eastern. Existing copies stay with their owners. New winter packs, sales and trades unlock at the reveal. The 450-coin pack contains two base cards and one winter print. All coins are for play only.
* Game Modes contains GFA Moments, Draft Champions, Gauntlet, After Dark, Schoolyard and Mayhem. Moments uses official final scores in fictional late-game scenarios. The client stores exhibition runs in the current tab and the After Dark uniform on the device. No exhibition changes league statistics or card attributes.
* The Stadiums menu contains three free and six purchasable fields. A signed-in home selection persists on the account. Special modes can override the venue during play. Gear includes separate left and right arm options. Special outfits and golden cleats retain priority.
* Default inputs include G for a timed jump, H for throw trajectory, F for stiff arm, U for hurdle, I for ball carrier spin and O for a backward lateral. Touch controls and key remapping are available. Loose balls are recovered automatically.
* Broadcast effects and postgame highlight exports run on the device. Export requires canvas recording and a supported MediaRecorder codec. The video stays on the device unless the user shares it.

## Validation

From the repository root run `python3 -m unittest discover -s bot/tests` and `node scripts/verify-club-session.cjs`. The latter uses disposable accounts with simulated browser storage, a local Club API and real Web Crypto. The Club tests use temporary databases, two live socket clients, the repository's official league fixtures and a simulated Discord exchange. Run the existing league validations in .github/workflows/validate-stats.yml as well.

Run the client checks with `for test in scripts/verify-sevens-*.cjs scripts/verify-game-link.cjs; do node "$test" || exit 1; done`.
