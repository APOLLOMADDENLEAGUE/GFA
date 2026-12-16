# GFA Club

The league header links to /club/. GitHub Pages serves the HTML, CSS, player art and scripts. The existing bot service hosts the /club API and the /club/live game socket. The site origin and API base are pinned in club.py and club/club.js. The bot needs its existing storage volume, Discord client credentials and approved callback. Use a single instance for SQLite, OAuth handshakes and active rooms.

## Accounts and storage

The database is club.sqlite3 beside tournament.sqlite3 on the volume. Back it up with SQLite's online backup API. The Club uses separate session hashes, account IDs, card instances and a signed-amount ledger. Do not put the database or runtime files in the repository. This is play currency only. There is no deposit or redemption endpoint.

The email address is a login identifier. Email ownership is unverified and never grants roles. Passwords use scrypt. Registration and recovery return a one-use reset code. Save it privately. Sessions expire after 14 days and the browser stores the token in the current tab. Discord uses identify only. A separate cookie and one-use challenge protect the handoff. Only Discord-authenticated sessions matching tournament organizer IDs, guild owner or application owner receive commissioner controls.

## League data and controls

The server checks current-season.json, data.json and champions.json on the official site every three minutes, falling back to the main branch. The last valid snapshot is cached on the volume. New picks pause if the snapshot is over 15 minutes old. League statistics are read-only. Review the event IDs, season prefix and card mappings before a new season.

In Picks, a commissioner can use Set lock on a matchup and Manage under Futures. Set a close before actual kickoff. Without a precise time, the default is the start of the scheduled day or week in New York. Use Close now if kickoff moves earlier. Prices are fixed when accepted. Posting a final result automatically settles open tickets. Official award and Bowl choices require final confirmation. Corrections to already settled tickets require review and a compensating ledger entry. Do not delete transaction history.

## Games

A starter gives two selected current cards and five random 56–68 OVR cards. All starter assets are bound. Game Day, Pro, Elite and Dynasty packs cost 250, 500, 900 and 1,500 play coins. Each grants two distinct lower-rated base editions and a featured draw of at least 75, 80, 85 or 90 OVR respectively. `PACKS` and `PACK_BANDS` in `club_store.py` drive the shop and the server. Weights are basis points for disjoint OVR bands in descending order. The chances of a 99 are 0.1%, 0.25%, 0.6% and 1.25%. Each card in a band has equal probability. Signed-in pack purchases require a starter and use the existing transactional journal and nonce. Signature outfits are fixed across jerseys and cannot be overwritten by gear. Both tournament lineups are playable as free exhibitions, with their logos from the original champion posters. Event ratings are fixed, separate from season stats. All pack cards are tradable. Inventory holds edition keys, so live Season I cards follow the official refresh. Ratings use a shared historical distribution for each role and reach full sample weight at six games. Base overall is capped at 98. Equipment unlocks are account-wide and the appearance is set per card instance. Selling a card clears the equipped styles and preserves the seller's unlocks. Each listing escrows the leading bid and locks the asset. Pending paid games refund on restart. A 15-second reconnect window covers short disconnects. The cap on solo challenge entries and free-play rewards resets at midnight in New York.

Open /club/#sevens for the game menu. Exhibitions use temporary rosters without coins, records or campaign changes. The server runs four 45-second quarters. Kickoffs open each half, with the other team receiving after halftime. Land a kick in the end zone for a touchback at the 25. A touchdown earns six, followed by an untimed PAT from 33 yards or one play from the two. Field goals are available from the opposing 43 or closer. Stop the server-timed meter in gold. Each side has three timeouts per half to cancel a two-second in-bounds runoff or reset readiness and extend play selection by 12 seconds. In untimed overtime each side gets a kickoff and a drive with two timeouts apiece. If the game stays tied after both drives, the next score wins.

Block duration depends on blocking skill and defensive rating. AI and manual rushers use the same contests, with an early swim or late spin once per rusher per play. Speed affects pursuit and routes. Throw power sets pass velocity and a base range of 30–60 yards.

Cards rated at least 96 OVR when the game starts can earn abilities in their assigned lineup position. The X under each eligible player is silver by default, gold when ready and glowing white during the effect. Both teams see the markers. Each player can activate each ability once per match. Cannon follows three completions, Phantom follows 20 positive QB rush yards, High Point follows two receptions and Surge follows a lineman’s sack. Progress is visible in the pause menu. Conversions and returns do not add to offensive yardage or consume abilities.

Sevens protocol version 4 prevents older clients from entering games without the kick or conversion controls. Solo games support pause and slower aiming. Live routes are private to the offense. A device-local play slot stores formation and route offsets. The server validates movement, throws, coverage and routes. Games close after 45 minutes. Season mode uses 15 regular games and an eight-win playoff threshold. All-time rosters use linked editions, with reserves for short rosters. Five historical teams have no player links and appear only in the uniform shop. Player art falls back to team marks. Uniform designs use team colors.

Open `/club/#dash`, `/club/#kick` or `/club/#read` for the arcade. Visitors can practice without a record, coins or account. Signed-in players can play solo, enter a quick match or share a private room code. Both players must choose the same game and entry. Free play rewards are capped at 300 per day across all games. Optional 25-coin challenges pay 50 total to the winner and return both entries on an online tie. The solo challenge limit is 12 per day.

- 40-Yard Dash uses 40 characters with 10-yard splits. Type on the touch keyboard or use a physical keyboard. Free races show personal-best pace. The challenge target is 15 seconds. At 90 seconds the online leader wins or equal progress draws.
- Uprights uses five shots from 25 to 53 yards. Aim one tick into the wind per unit. Hold the kick button or Space and release in the green band. Three makes win a solo challenge.
- Pocket Read uses five timed passing plays. Select a lane or press 1–3 when a defender pulls away. Faster completions earn more points. Score 225 to win solo.

The server runs a shared clock, selects the same conditions for both players, measures kick power and only discloses the open receiver when coverage breaks. Kicking and passing clients send `arcade: 2` when joining.

## Validation

From the repository root run `python3 -m unittest discover -s bot/tests`. The Club tests use temporary databases, two live socket clients, the repository's official league fixtures and a simulated Discord exchange. Run the existing league validations in .github/workflows/validate-stats.yml as well.
