# GFA Club

The league header links to /club/. GitHub Pages serves the HTML, CSS, player art and scripts. The existing bot service hosts the /club API and the /club/live game socket. The site origin and API base are pinned in club.py and club/club.js. The bot needs its existing storage volume, Discord client credentials and approved callback. Use a single instance for SQLite, OAuth handshakes and active rooms.

## Accounts and storage

The database is club.sqlite3 beside tournament.sqlite3 on the volume. Back it up with SQLite's online backup API. The Club uses separate session hashes, account IDs, card instances and a signed-amount ledger. Do not put the database or runtime files in the repository. This is play currency only. There is no deposit or redemption endpoint.

The email address is a login identifier. Email ownership is unverified and never grants roles. Passwords use scrypt. Registration and recovery return a one-use reset code. Save it privately. Sessions expire after 14 days and the browser stores the token in the current tab. Discord uses identify only. A separate cookie and one-use challenge protect the handoff. Only Discord-authenticated sessions matching tournament organizer IDs, guild owner or application owner receive commissioner controls.

## League data and controls

The server checks current-season.json, data.json and champions.json on the official site every three minutes, falling back to the main branch. The last valid snapshot is cached on the volume. New picks pause if the snapshot is over 15 minutes old. League statistics are read-only. Review the event IDs, season prefix and card mappings before a new season.

In Picks, a commissioner can use Set lock on a matchup and Manage under Futures. Set a close before actual kickoff. Without a precise time, the default is the start of the scheduled day or week in New York. Use Close now if kickoff moves earlier. Prices are fixed when accepted. Posting a final result automatically settles open tickets. Official award and Bowl choices require final confirmation. Corrections to already settled tickets require review and a compensating ledger entry. Do not delete transaction history.

## Games

A starter gives two selected current cards and five random 56–68 OVR cards. All starter assets are bound. Three-card packs are tradable, use uniform sampling without replacement per pack and can contain cards owned from earlier packs. Each listing escrows the leading bid and locks the asset. Pending paid games refund on restart. A 15-second reconnect window covers short disconnects. The cap on solo challenge entries and free-play rewards resets at midnight in New York.

Sevens is an original short-field prototype. Four possessions, three pass concepts and three coverage choices are implemented. Season mode uses 15 regular games and an eight-win playoff threshold. All-time rosters use linked editions, with reserves for short rosters. Five historical teams have no player links and appear only in the uniform shop. Player art falls back to team marks. Uniform designs use team colors.

## Validation

From the repository root run `python3 -m unittest discover -s bot/tests`. The Club tests use temporary databases, two live socket clients, the repository's official league fixtures and a simulated Discord exchange. Run the existing league validations in .github/workflows/validate-stats.yml as well.
