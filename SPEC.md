\# Water Polo Manager - Game Specification



\## 1. Overview \& Platform

\- Mobile-first web app (PWA) in Hebrew with full RTL support (`dir="rtl"`).

\- Pure football-manager style coaching game for Water Polo (no arcade player control; coach manages tactics, lineups, live substitutions, and timeouts).

\- Stack: React + Vite + Tailwind CSS + HTML5 Canvas (2D match engine) + Lucide icons.

\- Persistence: Save/Load multiple career slots in `localStorage` (with JSON export/import backup).

\- Visual Style: Dark modern sports-app UI (inspired by FM Mobile / Top Eleven), crisp cards, clear badges, mobile bottom navigation bar.



\## 2. World \& Leagues (8 Leagues in Phase 1)

Each league has 8 teams (64 clubs total), playing a double round-robin (14 matches/season), plus a Domestic Cup and a European Champions Cup (top teams across leagues):

1\. ישראל - ליגת העל (כולל שמות מועדונים מקומיים ריאליסטיים + אפשרות לבחור או ליצור קבוצה)

2\. הונגריה - OB I

3\. קרואטיה - Prva HVL

4\. סרביה - Super Liga

5\. איטליה - Serie A1

6\. ספרד - División de Honor

7\. יוון - A1 Ethniki

8\. מונטנגרו - Prva Liga



\### Procedural Data Architecture

\- Keep club metadata (name, country, 2 kit/cap colors, prestige 1-100, budget, leagueId) in a clean static config file.

\- Generate rosters deterministically via a seeded generator based on club prestige and country name pools (13 players per club: 2 GKs, 11 field players).

\- Each player has: `id`, `name`, `age` (17-36), `nationality`, `position` (GK, CF - סנטר, CB - מגן סנטר, LW/RW - כנף, LD/RD - מרכז/פינה), `overall` (1-99), `potential`, `salary`, `value`, `stamina` (0-100), `morale`, and 5 core attributes:

&#x20; - שחייה (Swim / Speed)

&#x20; - זריקה (Shooting)

&#x20; - הגנה (Defense)

&#x20; - מסירה וראיית משחק (Passing / IQ)

&#x20; - כוח ומיקום (Strength / Positioning)



\## 3. Water Polo Match Engine (2D Classic Canvas)

\- Authentic rules:

&#x20; - 4 quarters x 8:00 game minutes (accelerated so x1 speed takes \~3 minutes real time). Speeds: x1, x2, x4, Pause.

&#x20; - 7 players in pool (1 GK + 6 field) + 6 on bench.

&#x20; - 30-second shot clock (resets to 20s on offensive rebound or exclusion).

&#x20; - 20-second exclusions (6v5 power play); 3 personal exclusions = fouled out (red flag, replaced by bench player).

&#x20; - 5-meter penalty shots.

&#x20; - Fast stamina drain during sprints and pressing, forcing real bench rotation.

\- 2D Pool Visualization (Canvas):

&#x20; - Top-down pool with subtle animated water texture, 2m (red) and 5m (yellow) lines, goals with nets.

&#x20; - Players rendered as circles in cap colors (Home: White caps, Away: Blue caps, GKs: Red caps) with jersey numbers inside and a thin circular stamina ring around each player.

&#x20; - Ball with height shadow (for lobs), ripple trails on sprints, splash effect on shots/goals, exclusion highlight indicator.

&#x20; - Live Hebrew play-by-play commentary ticker below the pool + live scoreboard (score, quarter, game clock, shot clock).

\- Live Coach Controls (Sidebar / Bottom drawer during match):

&#x20; - Attack tactics (one or two, section 15): רגיל, מסירות לסנטר, זריקות מרחוק, מתפרצות, תנועה וחיתוכים, אגפים ובידוד, התקפה סבלנית.

&#x20; - Defense tactics (one or two, section 15): אישית לוחצת, אזורית M, שמירה כפולה על הסנטר, חזרה מהירה, אזורית מהקיצונים, אזורית מצד אחד, אזורית מעמדה.

&#x20; - Intensity: רגוע (שומר על רעננות), מאוזן, אגרסיבי (יותר חטיפות אך סיכון גבוה להרחקות).

&#x20; - Live Substitutions (swap pool player with bench player on next stoppage or on the fly).

&#x20; - Timeouts (2 per match: brief pause, small stamina/morale boost, choose next set play / 6v5 focus).



\## 4. Core Management Loop (Between Matches)

\- Dashboard (בית): Next opponent preview, league position, club finances, inbox news/messages.

\- Team (קבוצה): three sub-tabs. Seniors (בוגרים): starters and bench on a visual pool layout, tactics, player cards with stats, condition, and form. Youth (נוער) and Staff (צוות): section 14.

\- Competitions (ליגות וטבלאות): Switch between all 8 leagues to view standings, fixtures, results, and top scorers.

\- Training (אימונים): Training units, 2 per session, divided between 10 topics (section 15): זריקות, שחייה, כושר וכוח, סנטר (משחק 2 מטר), התקפה, הגנה, אחד יותר, אחד פחות, הגנה אזורית, טקטיקה, improving player attributes over the season.

\- Transfers (העברות): Search/filter players across all 8 leagues, submit transfer offers, and sell players.



\## 5. Development Phases (Build strictly in order)

\- Phase 1: App shell (RTL mobile UI), Career creation (pick any team from the 8 leagues), Seeded 8-league database, Squad \& Lineup screen, Full League standings/calendar, and playable 2D Canvas Match Engine with live coach controls + simulation of other league matches.

\- Phase 2: Transfers market across all 8 leagues, Training system, Finances/Budgets, Domestic Cup \& European Champions Cup, Season rollover (aging, retirements, promotions/youth).

\- Phase 3: Visual polish (custom club crests, player avatars, sound effects, PWA manifest \& offline caching).




## 6. Phase 1 - Status and Decisions (built 2026-12-25)

Phase 1 is implemented. Decisions made where the spec was open:

- **Pace:** x1 is about 3 real minutes per quarter (about 12 minutes per match), not per match. This replaces the "~3 minutes" line in section 3.
- **Shot clock:** an offensive rebound or an exclusion raises the clock to at least 20s. It never shortens a higher clock.
- **Exclusion:** ends after 20s, or earlier when a goal is scored or the excluded player's team regains the ball. A penalty also counts as a personal foul.
- **Timeout:** granted only while the team holds the ball. A request made on defense waits.
- **Substitutions:** immediate in a stoppage, otherwise the player swims to the substitution area first. A goalkeeper can only be swapped with a goalkeeper.
- **Ends:** teams switch sides at half time.
- **Points:** 3/1/0, draws stand. Tie-breakers: goal difference, then goals scored.
- **Own club:** available in the Israeli league only, replacing an existing club.
- **Club and player names:** clubs are named after cities, players are fictional.
- **Colors:** caps in the pool are white/blue/red as in section 3. Club colors appear on badges.
- **Leaving mid-match:** the match is not saved and restarts from the beginning. A finished match is saved immediately.
- **End of season:** a summary after round 14. Season rollover, cups, transfers, training, finances and the inbox belong to Phase 2.

### Code layout

- `src/data` static data, `src/world` pure career logic, `src/engine` match engine (no React/DOM), `src/render` Canvas (reads engine state only), `src/state` reducer and saves, `src/ui` screens.
- All rules and balance constants are in `src/engine/rules.js`.
- `src/world/quickSim.js` simulates the other 31 matches of each round. It is calibrated against the full engine with `tests/calibrate.js`.


## 7. Phase 2 - Status and Decisions (built 2026-12-25)

Phase 2 is implemented. This section overrides sections 2 and 6 where they differ.

### World
- **Clubs:** 64 real clubs with fixed prestige: 10 in Israel, 6 in Montenegro, 8 in every other league. Club colors only, no logos. Players are fictional.
- **League length:** double round-robin for any even club count up to 10: 18 rounds in Israel, 10 in Montenegro, 14 elsewhere. Shorter leagues are spread over the same 18 weekends.
- **Calendar:** replaced in section 18 by 38 dated weeks. Recovery depends on the days until the next date.
- **Squads:** 13 to 18 players, always at least 2 goalkeepers and 11 field players. 13 are registered for a match.

### Engine balance
- Target per team per match: 7-10 steals and 10-12 goals. Measured over 593 random matches: 8.7 steals, 10.7 goals.
- Turnover, shooting and foul rates are named constants in `src/engine/rules.js` (`TURNOVERS`, `SHOOTING`, `FOULS`).

### Cups
- **Domestic cup:** single matches, open draw. With 10 clubs the 4 lowest seeds play a preliminary round. With 6 clubs the top 2 enter in the semi-final.
- **Champions League:** top 2 of every league (season 1 by prestige, later by the previous table). 4 groups of 4, single round, no two clubs of one country in a group, top 2 advance to a quarter-final and a Final Four on neutral water.
- **Knockout draws:** 5-metre shootout, 5 shots each and then sudden death. Shootout goals do not count in the score or in player statistics.

### Finances
- Weekly: sponsorship in, wages out. Home matches pay a gate that depends on the club, the rival and the competition. Prizes for league position and cup progress.
- A club without money cannot buy. There is no bankruptcy and no firing.

### Training
- One weekly focus. Progress depends on age and on the distance to the player's potential. AI clubs train with a rotating focus.
- The 6-on-5 and tactics focuses also raise a team drill level (50-100) that improves finishing in the live match.

### Transfers and youth
- The market is open all season. The asking price depends on value, importance to the seller, prestige gap and same-league rivalry. An offer is accepted, countered or rejected; after 3 failed offers the talks close for 6 calendar dates.
- A player refuses a club whose level is far below their own.
- AI clubs bid on listed players at weekends, and sometimes on unlisted ones. AI clubs do not trade with each other.
- Youth: 4 candidates a season, up to 2 promoted. The rest leave at the end of the season.

### Season rollover
- Titles, prizes and a history entry are saved after the last date. Then: age +1, development up to 28, decline from 31 (swimming first), retirement possible from 33, AI squads refilled with young players, club prestige moves by up to 2 points. No relegation.
- A user squad that drops below the minimum is completed with free young players.

### Saves
- `SAVE_VERSION` is 2. Phase 1 saves are not opened or migrated. They stay listed as a previous version and can be exported or deleted.


## 8. Phase 3 - Status and Decisions (built 2026-12-25)

Phase 3 is implemented. This section overrides the earlier ones where they differ.

### Landscape UI
- **Landscape only.** Designed for 844x390 to 932x430, checked down to a height of 330 (phone browser with an address bar) and on a 1440x900 desktop.
- **Navigation:** `SideNav` on the right with 7 tabs (finances is now a tab; `לו"ז` was added in section 19), the mute button, and a full-screen toggle where the browser supports it (not on iPhone). The start screen has both buttons too. History opens from the home screen.
- **Management screens:** `Page` + `Columns` + `Column` in `bits.jsx`. Every column scrolls on its own. The player card and the negotiation sit in the second column instead of a pop-up.
- **Portrait:** `RotateOverlay` covers everything, open dialogs included, and holds the live match.

### Live match
- **Projection:** `src/render/projection.js` turns the pool by 90 degrees (a rotation, not a mirror) in the renderer only. The engine still uses x across and y along the pool.
- **Camera tilt:** a 25x20 m pool does not fill 70% of a phone's width at the available height, so depth is foreshortened to 0.6-0.92 of the length scale, like a tilted broadcast camera. Players, ball and text are never distorted.
- **Sides:** the home team defends the right goal in the first half, on the side of its name in the scoreboard.
- **Coach panel:** always open, 30% of the width. Tactics and substitutions are two tabs because both do not fit in 390 pixels. Timeout, pause, speed, mute and exit are always visible.
- **6 on 5:** a banner with the team, the excluded cap and the countdown, plus a highlighted exclusion corner and a ring around the player.

### Crests and portraits
- `src/art/crest.js`: shield, pattern and charge come from the club's place in the list, so all 64 combinations differ. Stars follow the fixed opening prestige and do not change between seasons. The crests are original and do not copy real logos.
- **Files:** 224 portraits, 192x192 WebP, in `public/portraits/` (about 1.3 MB, limit 1.5 MB): `young_00..63`, `prime_00..79`, `vet_00..47`, `gk_00..31`. `scripts/cutPortraits.mjs` cuts them from the 4x4 sheets in `portraits_raw/` (not in Git). It keeps 78% of each cell (head, cap and chin), so the cap is large enough for a number. It needs `npm install --no-save sharp`.
- **Assignment:** `src/art/portraits.js`. Goalkeepers use `gk` (up to 25 prefer `00..15`, from 26 prefer `16..31`). Field players use `young` up to 20, `prime` at 21-29 and `vet` from 30. The order of preference comes from the player id. Since 1.6.0 the face is saved, see section 20.
- **Youth:** up to 16, the hand-picked young faces in `BOYS` come first. A player who already has one keeps it as his first choice at 17.
- **No duplicates in a club:** the seniors, under 18 and under 16 are assigned together. The pools are larger than any legal club. A player of another club (or a free agent) with a portrait that is already in my club is mirrored; the number is not.
- **Known limits:** nationality is not considered. Which faces change, and when: section 20.
- **`PlayerAvatar`:** the image, a live cap number at 14% of its height (at least 10 px), and a ring. A silhouette with a cap is behind the image until it loads or if it fails. In a live match the portraits are fixed at the start.
- **Ring:** `ringOf` in `src/art/avatar.js`, first match wins: selected gold, injured or excluded red, doubtful orange, away team blue, goalkeeper aqua, others silver. In the squad pool the stamina ring stays around it.
- **Offline:** the portraits are not in the precache, so the first load stays light. The service worker keeps them in a `CacheFirst` runtime cache (`PORTRAIT_CACHE`), and `src/pwa/warmPortraits.js` downloads the missing ones in the background after the first screen, unless data saver is on. Change the number in the cache name when images are replaced.

### Sound
- `src/audio/sound.js` synthesizes everything with Web Audio, with no files. `matchSounds.js` maps engine events and effects to sounds. The engine was not changed.
- Audio starts after the first touch or key. Mute is saved in `localStorage` under `wpm-muted`.

### PWA
- `vite-plugin-pwa` generates the service worker. The manifest and icons are static files in `public`.
- A new version waits for the user's approval and is never offered during a match, because a match in progress is not saved.
- `base: './'` keeps every path relative, so the build works under a GitHub Pages sub-path. `.github/workflows/deploy.yml` builds and publishes `dist` on every push to `master`.
- iPhone does not support an orientation lock, so there the rotate screen is the solution. An app installed on iPhone keeps its saves apart from Safari; use export and import to move a career.

## 9. Rules Update - Status and Decisions (built 2026-12-26)

This section overrides the earlier ones where they differ.

### Shot clock
- 28 seconds. An offensive rebound or an exclusion raises it to at least 18 and never shortens a higher clock. An exclusion still lasts 20 seconds.
- Measured over 400 matches: 11.8 goals and 8.2 steals per team per match, inside the targets of section 7.

### Squads and match sheet
- A generated squad has 17 players: 2 goalkeepers and 15 field players. A squad may hold up to 20 and never less than 2 goalkeepers and 13 field players.
- 15 are registered for a match: 7 in the water and 8 on the bench, exactly one of them a reserve goalkeeper. The rest stay outside the match sheet.
- AI squads stay at 17 (they may reach 19 by buying from the user and are trimmed at rollover). Sponsorship and prizes are derived from the wage level of 17 players.

### Foreign players
- A foreigner is a player whose nationality differs from the club's league. Cap for the whole squad: Israel and Greece 2; Italy, Croatia and Montenegro 3; Hungary, Spain and Serbia 4.
- Generation stops creating foreigners once a club is at its cap. Youth candidates and the prospects that fill squads are always local.
- A deal is checked against the squad as it will be after all pending transfers, for AI buyers too.

### Transfer windows and pending transfers
- Open on weekends 1-3 and 9-11, including the midweek date that follows each of them.
- Talks and deals go on all season. In a window the player moves at once. Otherwise the deal is pending and happens when the next window opens (weekend 9, or the next season).
- The buyer pays when the deal is agreed. The seller is paid when the player leaves.
- A player with a pending deal cannot be bought, listed or sold again, and a deal cannot be cancelled by the user.
- Squad size, wage cap and foreign cap include pending deals. Squad size is checked on the current squad as well (youth promotion).
- At rollover: retirements first, then pending deals, then squad filling. A deal for a player who retired is cancelled and the fee is refunded. Arrivals are never cut in that rollover.
- Youth promotion is immediate all season. It is limited by squad size and the two promotions a season, not by the wage cap.

### Three budgets (user club only; AI clubs keep a single cash balance)
- **Club cash:** the real balance. All income goes in, weekly wages and transfer fees go out.
- **Transfer budget:** a purchase takes the fee from both the transfer budget and the cash. A sale returns 100% of the fee to both. An offer is limited by the lower of the two.
- **Wage cap (weekly):** the wages of the squad after pending deals must fit in it for a new signing.
- **Conversion slider:** 1 a week of wage cap equals 18 of transfer budget (the weekly wages of one season). The cap cannot go below committed wages, the transfer budget cannot be raised above the cash, and the cap cannot be raised beyond what the cash covers for a season.
- **Each season opens with:** transfer budget = 60% of cash; wage cap = current wages + the lower of 25% of wages or 25% of cash divided by 18. With negative cash the transfer budget is 0 and the cap equals the wages.

### Referees
- `src/render/referees.js`, drawing only: two referees in white on the far and near deck. One leads the play and one trails, and they swap with the direction of attack.
- On a foul, exclusion, penalty or goal (and any other whistle) the nearer one stops for a moment and raises a hand. The engine now emits a silent `foul` effect for an ordinary foul.
- The deck margin on the far side grew from 1.9 m to 2.8 m to fit the referee.

### Saves
- `SAVE_VERSION` is 3. Older saves are not opened or migrated. They stay listed as a previous version and can be exported or deleted.

## 10. Player Profile, Training Load and Injuries - Status and Decisions (built 2026-12-26)

This section overrides the earlier ones where they differ.

### Start screen
- Only existing saves have a card: active, previous version or damaged. All of them take a slot.
- One `+ קריירה חדשה` button and one `ייבוא` button use the first free slot. With 3 saves both are hidden and a short message asks to delete one.

### Caps, flags and squad list
- **Portraits:** field players always wear a white cap with a navy number, goalkeepers a red cap with a white number.
- **Live match and its summary:** in the pool, home white, away blue, goalkeepers of both sides red. In the portraits the away team has a blue ring instead of a blue cap.
- **Squad tab:** three groups: starting seven, bench, outside the match sheet. The numbers in the titles follow the injuries. Foreign players, the flag and the strong hand are marked in the pool too.
- **Flags:** `Flag.jsx` draws SVG flags from `leagues.js`, so right-to-left text cannot mirror them. A flag is shown next to every player in the squad, market, youth and training lists and on the player card. The live substitution panel has no flags because of its width.

### Attributes
- Field player (9): speed, endurance, strength / power, technique, passing / marking, blocking, composure.
- Goalkeeper (6): reflexes, angles, reach, oneOnOne, outlet, composure.
- `WEIGHTS` in `positions.js` turns them into the overall rating. Height, weight and hand are not part of the rating. They act only in the match, in the quick simulation and in the recommended lineup (hand only).
- `src/engine/skills.js` maps attributes and body to every match situation:

| Situation | Attacker | Defender or goalkeeper |
|---|---|---|
| Shot from outside 5 m | power, technique, height | angles, reach, reflexes, height |
| Close shot | technique, power, strength | reflexes, angles, oneOnOne (more when the shooter is free) |
| Center's shot | technique, strength, power | as a close shot |
| Penalty | technique, composure, power | oneOnOne, composure |
| Lob | technique | reach, height |
| Steal | passing, or strength and weight near the goal | marking |
| Block | technique, height | blocking, height |
| Exclusion and 2 m duel | strength, weight | marking, strength, weight, composure |
| Swimming and fatigue | speed, endurance, minus weight | same |
| Goalkeeper's outlet pass | outlet | - |
| Last 4 seconds of a clock, or last 3 minutes within 2 goals | composure | composure |

### Strong hand
- Left-handers: 36% of right wings and right drivers, 7% of the rest, about 13% overall. At most 3 in a generated squad. Transfers are not limited.
- Left-hander on the right side: +6% shot quality, 12% faster release, 15% fewer blocks, a safer pass to the center, and another +4% shot quality on 6 on 5. On the left side: -6%.
- Right-hander: no change on the left, -4% on the right wing, -2% at right driver.

### Body
- Ranges by nationality and position are in `src/data/physique.js`. About 5% of players are outside them by up to half a range. Center backs are in the upper part and wings in the lower part.
- The stored height and weight are those of an adult. A 16 year old is 4 cm and 9 kg below them, and the gap closes at 22 (`bodyOf`).
- Israeli field players: +3 speed and endurance, -3 strength, corrected so the overall rating does not change.
- 10 kg are worth 4 points in duels, 1.5% of the swimming speed and 6% more fatigue.

### Training
- 8 focuses: shooting, swimming, strength, attack, defense, powerplay, mandown, tactics. Goalkeepers have their own weights.
- 3 drill levels (50-100): 6 on 5, 5 on 6 and tactics. The 5 on 6 drill lowers the rival's shot quality on a power play and raises blocks.
- 3 to 10 sessions a week (`src/data/training.js`). The default is 6, and AI clubs always train 6.

| Sessions | Load | Progress | Recovery a week | Morale a week | Weekly injury risk |
|---|---|---|---|---|---|
| 3 / 4 | light | 60% / 75% | 62 / 58 | +1 | 0.4% / 0.6% |
| 5 / 6 | normal | 90% / 100% | 55 / 52 | 0 | 0.8% / 0.9% |
| 7 / 8 | intense | 112% / 124% | 47 / 42 | -1 | 1.4% / 2% |
| 9 / 10 | extreme | 134% / 142% | 36 / 30 | -3 | 3% / 4% |

### Injuries
- Shoulder (2-3 weeks), finger (1-2) and muscle strain (1-3). They happen after a match (0.5% for each player who took part) or in the training week, never during a live match. Risk is 1.5 times higher below 40 stamina and 1.25 times higher from age 30. AI clubs have them too.
- A week is removed at every weekend, before new injuries are added. The off-season heals everyone.
- An injured player leaves the match sheet at once and does not train. The bench gets shorter when there are fewer than 15 fit players. A recovered player returns only to an empty place on the bench.
- An injury is cancelled if it would leave a club with fewer than 13 fit players or without a fit goalkeeper, now or after its pending transfers. A sale that would do that is blocked. An injured player may be sold or bought.

### Engine balance
- Measured over 759 random matches: 11.2 goals and 7.9 steals per team per match. `quickSim` matches the full engine within half a goal in every range of strength gap.

### Saves
- `SAVE_VERSION` is 4. Versions 2 and 3 are migrated (section 12).

## 11. Scouting Report - Status and Decisions (built 2026-12-26)

- **Entry points:** the crest and name of the rival or the `דוח יריבה` button on the next match card, and every club in league tables, group tables, cup brackets and fixture lists. The screen below stays mounted, so going back keeps the chosen league and view (`App.jsx`).
- **Logic:** `src/world/scouting.js`, no React. Everything is derived from the save, nothing new is stored.
- **Header:** position, won / drawn / lost and average goals are from the league only. A club from another country shows its position in its own league.
- **Last 5 and head to head:** this season, all competitions, newest first. A shootout counts as a win or a loss and is marked `פנ׳`. Head to head is from the user's side.
- **Expected lineup:** the same `autoLineup` the AI uses before a match, so it is exactly the lineup that will play.
- **Player row:** flag, name, position, overall, hand, height / weight, stamina, season goals (saves for a goalkeeper) and exclusions. Tags: `מפתח` for the 2 best overall ratings, `מלך שערים` for the club's top scorer, `זר` relative to the league of that club, and the injury.
- **Player card:** opens in place of the first column. `הגשת הצעה` opens the market on that player. When an offer is not possible the reason is shown instead. The user's own players have neither.
- **The user's own club:** same report with the chosen lineup, without insights and head to head.

Coach insights, by priority. At most 4 are shown:

| Insight | Condition |
|---|---|
| Key player missing | one of the 3 best players is injured and would have started |
| Dominant center, suggests double marking | 98 kg or more, and 6 points stronger in a duel than the user's center back |
| Fast and light, suggests a quick retreat | field starters 3 points faster than the user's, and lighter |
| Dangerous left-hander | starts on the right side, rated at least as the average field starter |
| Outstanding goalkeeper | 3 points above the average field starter |
| Weak goalkeeper, suggests outside shots | 5 points below that average |
| Slow team, suggests counterattacks | 3 points slower than the user's |
| Tired lineup | average stamina below 70 |
| Depends on one scorer | at least 5 goals and 20% of the squad's goals |

With fewer than 2 insights, lines comparing attack, defense and goalkeeper with the user's team are added.

## 12. Save Migration to Version 4 - Status and Decisions (built 2026-12-26)

- `src/state/migrate.js` converts versions 2 and 3 straight to the current version. Every read goes through `readCareer` in `saves.js`: loading from the browser, the list on the start screen and importing a file. The result must pass the full `validateCareer`.
- **Safety:** the source is never changed. The stored save is replaced only by the first automatic save after the career was opened. No extra copy is kept; the original can be exported from its card before opening.
- **Not migrated:** version 1 can only be exported or deleted. A save from a newer version gets its own message. A damaged file is marked as damaged.
- **Unchanged:** club, date, fixtures, results, tables, titles, money, ledger, offers and, for every player, overall, potential, value, salary, morale, stamina and statistics.
- **Deterministic:** every random choice uses the career seed and the player id.
- **Attributes:** each new attribute is a mix of the closest old ones, the old position bias is replaced by the new one, and then all are shifted together until the overall rating is identical. Youth candidates are converted the same way.
- **Hand and body:** the same rules as a new world, at most 3 left-handers in a squad, with the right side first.
- **Squad size, version 2 only:** squads below 17 are filled with local players at the club's bench level, in the missing positions. Version 3 squads of 15 or 16 are legal and stay as they are. The starting seven and the bench are kept and the bench is filled up to 8.
- **Foreign players:** everyone stays, even above the cap. No foreigner can be signed or promoted from the youth team until the club is below the cap. For this reason `validateCareer` no longer checks the cap; it is enforced when a player is signed.
- **Money, version 2 only:** `transferBudget` and `wageCap` use the season opening formula on the current treasury and the wages after the squad was filled. `market.pending` starts empty. The state of the transfer window is always computed from the date.
- **Training:** `fitness` becomes `swimming`, the other focuses are the same. 6 sessions, 5 on 6 drill at 50, no injuries.
- An inbox message tells who joined the squad and whether the club is above the foreign cap.
- `tests/fixtures/save-v2.json.gz` and `save-v3.json.gz` were created by the code of those versions (commits `135d9ba` and `da36497`), after one season and 11 dates.
- Versions 2 and 3 are converted to version 4 as described here, and then to version 5 (section 14).

## 13. Pool Markings, Re-entry Area, Transitions and Saved Place - Status and Decisions (built 2026-12-27)

This section overrides the earlier ones where they differ.

### Saved place
- `wpm-last` in `localStorage` holds the save slot, the screen and the club whose report is open. All tabs, the history screen and the club report are restored (`resumeLast` in `saves.js`).
- On start the career opens on that screen, without the start screen. Closing during a live match returns to the home screen, because a match is not saved in the middle.
- Only the exit button on the home screen clears it. When the save is missing or cannot be read, the start screen opens.
- **Start screen:** the mute and full-screen buttons are in the normal flow under the text, so they cannot overlap it at any height.

### Strong hand and squad selection
- The hand is plain text after the age: `שוער, גיל 24, יד ימין`. Only `יד שמאל` is colored. It is shown in the squad, market, youth and training lists and in the club report, and no longer on the pool diagram.
- A row in the club report has a second detail line for height / weight, goals or saves, and exclusions.
- In the squad tab only the tapped player is marked (frame and background in the list, ring in the pool). Players who cannot be swapped with him are dimmed, all others keep their normal look, and a strip at the top names the selected player.

### Markings (World Aquatics)
- Distances are in `DIST` in `rules.js`, and the drawing data in `src/render/markings.js`.
- **Cones on both decks:** white at the goal line and at half, red at 2 m, red with the digit 5 at 5 m, yellow at 6 m.
- **Lane floats:** red to 2 m, yellow to 6 m with a large red float at 5 m, white between the 6 m lines.
- **In the water:** dashed red line at 2 m, dashed yellow line at 6 m, a red penalty spot at 5 m. The squad diagram has the same.
- An outside shot is now from beyond 6 m (it was 5 m).
- **Ordinary foul:** from 6 m or more the player may shoot directly. Inside 6 m the ball must be passed first, even at the end of the shot clock.
- **Penalty:** given for a foul inside 6 m, taken from 5 m.

### Re-entry area
- In the near corner behind the goal line of the defending team. The water behind each goal line grew from 1.25 m to 2 m, which makes the pool up to 5% smaller on the screen.
- An excluded player swims along the goal line to the corner, crosses it there, waits, and comes back from there. A substitute for an excluded player enters from there too. Nobody else can cross the goal line.

### Transitions
- **The old bug:** a defender chased the current position of his attacker and slowed down near him, so 4 seconds after a turnover 5.4 of 6 attackers had passed their marker.
- **Now:** the defender swims to the goal side of the place his attacker is heading to, at the attacker's pace, and faster when he is behind him. In a regular transition fewer than 0.3 attackers are past their marker.

### Counterattacks (`src/engine/transition.js`)
- **Start:** only after a steal, a recovered block or a goalkeeper's save. The chance depends on swimming speed with the current fatigue of both teams, on the outlet pass (`outlet` of the goalkeeper or `passing` of the player), on the attack tactic (`מתפרצות` x1.45) and on the rival's defense tactic (`אישית לוחצת` x1.35, `חזרה מהירה` x0.35).
- **Advantage:** some defenders react 1.7-2.9 seconds late (40% less with `חזרה מהירה`). The type is decided when the first runner reaches about half of the pool, by the players who are really there: 0, 1 or 2 defenders on the goal side give `1 על 0`, `2 על 1` or `3 על 2`. With no real advantage it is a regular attack.
- **Play:** the ball goes to a runner near half. Alone he shoots from 4-5 m. With a partner he passes when a defender comes to him, and the receiver shoots at once. If enough defenders return, play settles into 6 on 6.
- **Foul from behind:** a penalty inside 6 m, an exclusion outside it.
- Runners and chasing defenders lose 1.7 times more stamina.

### Engine balance
- Measured over 360 random matches, per team per match: 11.0 goals, 8.4 steals, 2.4 counterattacks and 1.1 goals from them. 76% of the teams had 1 to 4 counterattacks in a match, 12% had none.
- `SHOOTING.base` went down from 0.675 to 0.645, and `quickSim` to 11 goals and a gap factor of 0.03. It matches the full engine within 0.3 goals for strength gaps up to about 8 points, and within 1 goal beyond that.

### Saves
- `SAVE_VERSION` stays 4. Existing careers are not affected.

## 14. Youth Academy, Professional Staff and Injuries in Days - Status and Decisions (built 2026-12-27)

This section overrides the earlier ones where they differ.

### Navigation
- `קבוצה` replaces `סגל` in the menu. Its sub-tabs `בוגרים`, `נוער` and `צוות` stand in the title row. The market screen is called `העברות`, with buying, selling and pending only.
- `wpm-last` also holds the sub-tab (`view`). An old place with `squad` opens `קבוצה`, `בוגרים`.

### Youth (`src/world/youth.js`, user club only)
- `career.youth = { u18, u16, watch, tables }`. Only the user club has full youth squads, to keep the save size within the browser quota. A save is about 0.75M characters.
- Each layer always has 15-22 local players, 2-3 of them goalkeepers, and starts with 19. A 17-year-old is always in `עד 18`. The best 16-year-olds move up early if there is room.
- A youth player has the full player structure. Height and weight grow with age.
- **Growth:** weekly, a part of the distance to the potential, times the youth coach. The arrow shows the last 4 rounds and the number shows the change since the season started.
- **Potential:** 1-5 stars relative to the level of the club. The error is 10 points with no staff and 0.5 at level 5, by the better of the youth coach and the analyst. The exact number is shown only after promotion.
- **Watch list:** the star next to a player. A message is sent for every 2 rating points gained.
- **Youth league** (`src/world/youthLeague.js`): each layer plays the fixtures of the senior league against the same clubs. The other clubs have a strength only, from prestige and their youth coach. Players of the user get appearances, goals, saves and ratings.
- **Promotion:** from age 16, at any date, up to 20 seniors including pending transfers and within the foreign cap. The old limit of 2 a season is cancelled. A layer that drops below its minimum is refilled: `עד 18` from the best of `עד 16`, and `עד 16` with a new local player.
- **Season end:** every 18-year-old must be signed or released before the next season can start. Then the rest move up a year, and at least 5 new players aged 14-15 join.
- A user squad below the minimum is completed from the academy first.

### Staff (`src/data/staff.js`, `src/world/staff.js`)
- Seven roles, one person each, levels 1-5. Every club has staff, and the effects apply to AI clubs too.

| Role | Missing | Levels 1 to 5 |
| --- | --- | --- |
| עוזר מאמן | field training and team drills -10% | +4% to +20%, composure in a live match +0.4 to +2 |
| מאמן שוערים | goalkeeper training x0.5 | x1 to x1.7 |
| פיזיותרפיסט | injury risk +20%, recovery -10% | risk -8% to -40%, recovery +2% to +10%, healing time -2% to -10%, load warnings |
| רופא קבוצה | healing time +25%, 15% setback, 35% aggravation | healing time -5% to -35%, setback 8% to 1%, aggravation 30% to 10%, a more exact return estimate |
| מאמן נוער | youth growth x0.6, new players -4 potential | x1 to x1.5, new players -1 to +5, reports |
| מאמן כושר ושחייה | speed, endurance and strength training -10% | +4% to +20%, fatigue in the water -1% to -5% |
| אנליסט / סקאוט | no insights and no price estimate | 2, 3, 4, 4, 4 insights, price estimate within 20% to 3% |

- **Start:** prestige below 65 has 1-3 people of level 1-2, 65-79 has 3-5 of level 2-3, 80 and above has 5-7 of level 3-5.
- **Market:** 2-3 candidates per role, replaced every 4 rounds and every season. Level 3 needs prestige 58, level 4 needs 72 and level 5 needs 86. At least one candidate per role is ready to sign.
- **Pay:** about 200, 400, 800, 1,500 or 2,500 a week, from the general treasury, in a separate `שכר צוות` line. It is not part of the player wage cap. Sponsors grew by the cost of a typical staff for the prestige.
- **Contracts:** 1-3 seasons. In the last season the user can extend, otherwise the person leaves for free. Dismissal costs the salary to the end of the season, at least 4 weeks. A role must be vacant before hiring.
- **Reports:** the youth coach every 4 rounds. The physio warns every 3 rounds, only when fit players are below 55 stamina (65 from age 30).

### Injuries
- `injury = { type, days }`, 19 water polo injuries. Light 50% (3-7 days), medium 40% (8-21), severe 10% (28-42), before the effect of the staff. The real days between dates (3, 4 or 7) are removed at each date.
- **Frequency:** 5.1 per club per season at 6 sessions, measured over 6 seasons of all 64 clubs. The risk per training week is 1.15% at 6 sessions and 4.5% at 10.
- **Live match:** a contact injury in an exclusion foul or a block, about one per 6 matches, at most one per team. The player leaves, the best substitute enters and the ticker reports it. In a live match only contact injuries happen. A simulated match has a 0.6% risk per player.
- **Doubtful (`בספק`, orange):** the last 3 days. The player is out of the match sheet until the coach picks him, again for each match. He plays 10% below his level and may aggravate the injury by 5-12 days.
- 13 fit players and a fit goalkeeper always remain. At 14 or fewer a message suggests a youth player. A promoted player enters a bench that is short because of injuries.

### Saves
- `SAVE_VERSION` is 5. `migrate.js` converts 2 and 3 to 4, and 4 to 5.
- **4 to 5:** weeks become days, and the old types become the closest new ones. The youth candidates join `עד 18` and the layers are completed around them. The youth league is filled up to the current date. Staff is created by prestige, so a club may open without an analyst, and then its report has no insights until one is hired.
- `tests/fixtures/save-v4.json.gz` was created by the code of version 4 (commit `4b3e47c`).
- When `SAVE_VERSION` changes again, `migrate.js` must also convert version 5.

## 15. Tactics, Condition, Training Units and Versioning - Status and Decisions (built 2026-12-27, version 1.3.0)

This section overrides the earlier ones where they differ.

### Screen wake lock (`src/ui/wakeLock.js`)
- The screen stays on while the app is in front, in every screen. The lock is requested on start, on every return to the front, and on the next touch if the system refused or released it. It is released when the app is hidden or closed. A browser without `navigator.wakeLock` does nothing and shows no error.

### Clearing the lineup
- `נקה הרכב` replaces `הרכב מומלץ`. It empties the 7 starting slots and keeps the bench. The first empty slot is selected, the players who can fill it are listed first by strength, and each tap fills the slot and moves to the next one. An empty slot can also be tapped in the pool.
- An empty slot is `null` in `lineup.starters`. An unfinished lineup is saved as it is. A sale or an injury only empties more slots, and nothing is filled automatically. When the last slot is filled the bench is completed from the best players left.
- `למשחק` is disabled with `חסרות N עמדות בהרכב` until all 7 slots are filled. The preview and the report complete the lineup for the calculation only.

### Tactics (`src/data/tactics.js`, `src/engine/rules.js`)
- `tactics = { attack: [..], defense: [..], intensity, side, spot }`, one or two of each. New attacks: `drive`, `wide`, `patient`. New defenses: `wings`, `side`, `spot`.
- **Conflicts:** `normal` is always alone. `counter` conflicts with `patient`. `press`, `zone`, `wings`, `side` and `spot` are formations, and only one is possible. `retreat` conflicts with `press`. `double` conflicts with `zone` and `wings`.
- A tap on a conflicting tactic (dimmed) replaces the one it conflicts with. A third tactic replaces the older one. Without an attack tactic the choice returns to `normal`, and the last defense cannot be cancelled.
- **Two tactics:** each works at 75% of its strength (`PAIR_SHARE`).
- **In the water:** in `wings`, `side` and `spot` the defenders of the chosen attackers drop toward the center forward and return late when their player gets the ball. The others mark tighter. `side` and `spot` are the side and the position of the rival attacker, and the picker title says so.
- **Matchups:** `drive` gains 8% shot quality against `press`. `wide` gains 6% against `zone`, `double` and `wings`.
- **AI:** the base plan has one or two tactics by the squad. From the second quarter the attack answers the defense in front of it, and the defense answers the attack at any time. It drops off the weakest shooter. `quickSim` changes the expected goals by up to 6%.
- **Balance (measured):** AI against AI between equal teams: 11.3-11.8 goals, 7.9-8.4 steals and 1.4-1.9 counters per team. A single tactic against the default between equal teams (100 games each): 9.9-12.1 goals and 37-61% wins. The 22 legal pairs (60-100 games each): 9.7-12.2 goals and 36-62% wins, where the strongest is `wings` with `retreat` and the weakest `outside` with `wide`. `node tests/calibrate.js defense:zone+retreat` measures a pair.

### Condition (`src/world/condition.js`)
- Two separate values, 0-100, higher is better. `stamina` is `רעננות` and `sharpness` is `כושר משחק`. Both appear in the squad list, the player card, the substitutions panel, the club report and the home screen. The ring in the pool is the live `stamina`.
- **`stamina`** drops in the water and with training, and returns with rest. Below 70 it lowers speed, endurance, strength and reach, down to 62%. Below 60 it raises fouls and injuries.
- **`sharpness`** affects all the other attributes, from 86% at 0 to 100% at 85. A rusty player also tires up to 34% faster. A full game (20 minutes or more) closes 35% of the distance to 100. Without playing it drops by 5 a week to the training floor (60-70, by load, physical units and the fitness coach), or rises by 6 a week up to it. An injured player loses 8 a week down to 20.
- After the summer `sharpness = 40 + 20%`, so a season opens around 55. A new career opens at 57.

### Training units (`src/data/training.js`, `src/world/training.js`)
- 2 units per session, 6-20 a week, divided with `+` and `-` between 10 topics. Unassigned units are allowed and contribute nothing. Fewer sessions remove the extra units from the largest topics.
- The units divide the weekly improvement and do not multiply it. A topic with a share `s` of the week gives `s * (1 - 0.45 * s)`.
- `center` trains strength, technique and marking for centers and center backs, passing for the others, and reflexes for goalkeepers.
- **Drills:** `powerplay`, `mandown`, `cohesion` and `zonal`, 50-100. One unit a week holds 50, two lead to about 75 and four to about 88. `zonal` changes shot quality by up to 10%, for our zone defenses and for our attack against zones.
- **Load by topic:** physical topics raise the sharpness floor and reduce recovery. Tactical ones are light.
- **Progress:** diminishing returns: full up to 80, 40% at 88 and 5% from 95. An attribute more than 2 above the player rating slows down, to 10% at 10 above. From age 29 training only slows the decline. AI clubs train 3 random topics a week.
- **Measured** (4 seasons, 3 seeds): the league mean moved from 72.2-72.3 to 72.5-73.0, and the players rated 85 or more from 36-42 to 44-54. A season with the summer gives +1.8 to +2.7 at ages 16-21, about +0.5 at 22-27, and about -1.7 from 30. A whole season on one topic at maximum load and staff gives ages 16-19 about +11 in one attribute (up to 19), but only +1.8 rating, half of a balanced plan.

### Version
- `version` in `package.json` is the only source. Vite exposes it as `__APP_VERSION__`. The tag in the start screen and at the bottom of the side menu opens `מה חדש`.
- For every release update `package.json`, `package-lock.json`, `CHANGELOG.md` and `src/data/changelog.js`. `tests/version.test.js` fails if they differ.

### Saves
- `SAVE_VERSION` is 6. `migrate.js` converts 2 and 3 to 4, 4 to 5, and 5 to 6.
- **5 to 6:** each tactic becomes a list of one, all the units go to the old focus, `zonal` is 50, and `stamina` is kept. `sharpness` is 82 for starters, 70 for the bench, 62 outside the match sheet and 45 for the injured. At the opening of a season everyone has 57.
- `tests/fixtures/save-v5.json.gz` was created by the code of version 5 (commit `7d4b811`).
- When `SAVE_VERSION` changes again, `migrate.js` must also convert version 6.

## 16. Mobile Height, Youth Return, Drills, Live Statistics and Pool Update - Status and Decisions (built 2026-12-27, on `side-branch`, no version bump)

This section overrides the earlier ones where they differ. `SAVE_VERSION` stays 6 and the version stays 1.3.0.

### Screen height (`src/ui/viewport.js`)
- The app height is `--app-height`: the smaller of `innerHeight` and `visualViewport.height`. On Android with the status bar visible, `100dvh` can be taller than the visible area, and then the bottom of every column is cut. The value is ignored while typing or zooming.
- The squad pool has no minimum height. Players, names and slots are sized in `em` from the height of the pool, so all 7 fit from 280px. The side menu fits with the version tag from 330px.

### Youth and seniors, both ways (`src/world/youth.js`)
- `החזר לנוער` in the senior card, ages 16-18. A 16-year-old returns to `עד 16`, and to `עד 18` when it is full. Ages 17-18 return to `עד 18`.
- **Blocked, with the reason under the button:** the squad is at its minimum or has too few fit players (`leaveBlock`, the same check as a sale), the layer is full (22, or 3 goalkeepers), an injury, an agreed transfer, or the season is over.
- The player leaves the transfer list, his offers and talks are dropped, and the best substitute enters the lineup. Stamina, sharpness and morale move with him.
- **Statistics** of the two levels are separate. The other level is kept in `player.elsewhere = { season, ratings }`, so youth goals do not count for the senior top scorer. Both are reset at the new season.
- **Condition:** a youth match is 16 minutes. It raises sharpness and costs 25-45 stamina. Between dates the youth rest and train at a fixed normal load.
- **Wages:** a player who grew in the academy earns 0, in the youth and in the seniors, until he signs at 19 at the end of the season (or when an 18-year-old is signed in the season-end decision). In the seniors this is `salary: 0`. A player with a senior contract keeps his salary in the youth (`signed: true`), and it counts in the weekly pay, the budgets and the wage cap. An unsigned player who is sold signs at his new club. Players aged 16-18 who were already seniors in an old save keep their salary.

### Drills
- Seven levels: `attack`, `defense`, `powerplay`, `mandown`, `center`, `zonal`, `cohesion`, in two columns. A missing level in an existing save starts at 50.
- The weekly loss is 1.2 instead of 1.5. One unit a week settles at 60, two at 80, three at 87 and four at 90, never below 50.
- `attack`, `defense` and `center` work only in 6 on 6. At 100 against 50: `attack` gives 20% fewer failed passes and +5.5% shot quality. `defense` gives -5.5% rival shot quality, +20% blocks and +12.5% steals. `center` is measured against the rival's level: passes to the center 15%, his shots 6% and fouls on him 10%.
- **Measured** (240 games each, equal teams, about 0.3 goals of noise): goals for and against were 10.9-10.7 with no drills, 11.3-10.8 with `attack` 100, 10.7-10.6 with `defense` 100, 12.0-10.1 with `center` 100, and 11.7-9.8 with all three at 80. The effect of `defense` alone is within the noise. `quickSim` has no drills: it never plays the match of the user, and AI clubs have none.

### Home
- The messages card is replaced by an envelope in the header. The badge counts unread messages (`career.unread`, up to 40) and is reset when the sheet opens. The results of the round stay.

### Pool and referees
- The 5 m mark looks like the 2 m mark: a plain red cone, a regular red float exactly on the line and a dashed red line. The label, the large float and the penalty spot are removed.
- **Goal line** (`GOAL_LINE` in `src/render/markings.js`), the same at both ends and in the squad diagram, one thickness. From the top wall down: 6.5 m white, 2 m red up to the post, the goal (3 m), 2 m red from the other post, 4.5 m white, and 2 m red at the bottom wall, in front of the re-entry area. Drawing only, no rule changed.
- The re-entry area behind the line has no outline. A pulsing red glow appears there only while a player is excluded.
- Referees move in match time at up to 4 m/s, so they keep up at every speed and stop in a pause. In a counterattack the lead referee runs with the first runner. A referee more than 3 m from his place keeps walking while he signals.

### Substitutions
- All 15 players are always listed: `במים (7)` and `בספסל (8)`. The swap is two taps in either order. Players who do not fit the selected one are dimmed, and a fouled-out or injured player stays listed and disabled.
- Each row shows the live match rating as a colored tag above the foul dots, or a dim `—` under 2 minutes in the water. The general rating is the plain white number next to the position.
- Personal fouls are three dots (`FoulDots`): one white, two orange, three red.

### Live statistics (`src/ui/match/StatsPanel.jsx`)
- `סטטיסטיקה` in the scoreboard opens a panel over the pool, and the match waits. Tabs: `קבוצתי`, `הקבוצה שלי`, `יריבה`. The same panel is in the match summary, next to the best player of both teams. In a tie the winner's player is chosen.
- **Turnover:** a steal from the holder, a pass that ends with the rival, or a shot-clock violation. A missed shot is not a turnover.
- **Saves** are out of the shots on target faced by the goalkeeper who was in goal. The shootout is not counted. A penalty goal is no longer a man-up goal.
- **Rating** (`matchRating`, 1.0-10.0): one formula, also for `יכולת אחרונה`. Simulated matches use only the fields they have. Measured in the full engine: field players average 6.6 and goalkeepers 6.5, and a goalkeeper is the best player in about 6% of the matches. Green from 7, yellow from 5.5, red below.
- **Minimum of 2 minutes:** `matchRating` returns no rating below 120 seconds in the water (`MIN_RATED_SECONDS`), so the rule is the same in the substitutions list, the statistics panel, the match summary, the choice of the best player and `יכולת אחרונה`. The seconds are match-clock seconds in play: stoppages, the bench and time in exclusion do not count. The appearance, goals and sharpness of a shorter stay still count.

## 17. Contracts, Free Agents and Version 1.4.0 - Status and Decisions (built 2026-12-28, on `side-branch`)

This section overrides the earlier ones where they differ. `SAVE_VERSION` is 7 and the version is 1.4.0, which also covers section 16.

### Contracts (`src/world/contracts.js`)
- `contract` is the number of seasons left, including the current one, 1-4. `1` is the last season, `0` is no senior contract. For seniors `contract > 0` exactly when `salary > 0`. The youth field `signed` is gone.
- **The salary is locked** for the whole contract. It changes only in a renewal or a transfer (`moveTerms`: at least the salary of the current rating, and a contract to the end of next season at least).
- It drops by 1 at every rollover. Measured over 5 seasons in 4 worlds: 16%-29% of the players are in their last season, about 23% on average.
- An academy player aged 16-18 without a contract earns 0. At 19 in the seniors he signs automatically for 2 seasons. He cannot be taken for free, because only `contract: 1` is open to a pre-contract.
- `עונה אחרונה` is an orange tag in the squad list, the market and the player card. The squad list also shows `חוזה 2/3/4`.

### Negotiation
- Four kinds (`kindOf`): `renew` (up to 2 seasons left), `first` (academy, from 16), `bosman` and `free`. The user offers a weekly salary and a length, up to 3 rounds. Then the talks close for 6 dates.
- The player has a hidden minimum and an opening demand 6%-24% above it, different for each player. Every reasonable offer brings the demand halfway to the minimum. An offer under 75% of the minimum does not move it. Each season away from the length he wants costs 5%.
- **Demand:** rating, promise (up to 23), age 31+ (-5%), appearances (+12% under 35% of the matches, -3% above 70%), morale (-4% to +12%), a rival offer (+10%) and a star in a small club (up to +20%). A renewal is never below 80% of the current salary.
- **Refusal:** almost no matches with low morale, or a rating 13 or more above the club's level with morale under 80.
- Playing time is measured by appearances out of the team's matches, because minutes are not saved for a season.
- The wage cap is checked for this season and for next season, including pre-contracts (`nextWages`).

### Pre-contracts (Bosman)
- From weekend 9 (`BOSMAN_WEEK`). The deal waits in `market.pending` with `free: true`, is not carried out in the winter window, and moves at the next rollover. It needs a place in next season's squad and foreign quota.
- Rivals approach my players in their last season: 35% a week, up to 3 open approaches, until weekend 16. There are 2 weekends to renew, otherwise the player signs there.
- AI clubs renew just before weekend 9: key players 75%, others 50%, with early extensions a season before the end.
- Notices: season start, before round 8, every approach, and a warning with names in the season summary.

### Free agents (`src/world/freeAgents.js`)
- `career.freeAgents`, up to 60, shared between nationalities. A new career and a migrated save start with 3 per league. Measured: 17-36 at the season end.
- They sign at once, at any date, with no fee. The limits are 20 players, the wage cap and the foreign quota. In the pool the league filter works by nationality.
- Every week without a club lowers the demand by 2% (down to 65%) and the sharpness by 3 (down to 35). After a season without a club they retire. AI clubs sign from the pool too.

### Value, release and bonus
- `marketValue`: 4 seasons +25%, 3 seasons +15%, 2 seasons unchanged, last season -30%, and -45% from weekend 9. `player.value` stays the base value.
- **Release:** the full salary to the end of the season and half of the later seasons, from the club balance. It is blocked under 15 players, 2 goalkeepers or 13 field players, also in next season's squad.
- **Signing bonus:** 6-10 weeks of salary for a player at the league's level or above who comes without a fee.

### Graduates
- An 18-year-old at the season end signs only through a negotiation, for at least next season. One who is not signed joins an AI club or the free agents if he is worthy (rating up to 8 below the league's level, or potential at it). Otherwise he retires.

### Referees and drills
- After a goal both referees walk to the halfway line, within the 5 second stoppage.
- `defense` at 100 against 50 gives -7% rival shot quality, +20% blocks and +16% steals. Measured in goal difference per match (500-650 matches each, equal teams): -0.02 with no drills, +0.58 with `attack` 100, +0.79 with `defense` 100 (it was +0.36). Level 50 is unchanged.

### Saves
- `migrate.js` converts 2 and 3 to 4, and then each version to the next one, up to 7. The same path is used for `localStorage` and for an imported JSON file.
- From 6 to 7: every senior gets a contract by age with his current salary, the academy players who had signed get 2 seasons, and rivals make no approaches in the first 2 weekends.
- When `SAVE_VERSION` changes again, `migrate.js` must also convert version 7.

## 18. Weekly Calendar, Real Season and League Playoffs - Status and Decisions (built 2026-12-28, on `side-branch`, no version bump)

This section overrides the earlier ones where they differ. It is round A of two towards 1.5.0. `SAVE_VERSION` is 8. The version, `CHANGELOG.md` and `src/data/changelog.js` stay at 1.4.0 until round B (friendlies, camp and tournament in the free weeks). Round B may only add fields with safe defaults to version 8.

### Calendar (`src/world/calendar.js`)
- `career.calendar` is a sorted list of `{ date: 'YYYY-MM-DD', week, type, stage }` and `career.date` is always the date of one of its events. They replace `career.day`. Types: `preseason`, `league`, `cup`, `euro`, `winter`, `free`, `playoff`, `end`.
- Only `src/world/advance.js` knows that a step is a week. Moving to single days changes the step, not the calendar or the competitions.
- The season opens on the first Saturday from September 8 and has 38 weeks:

| Weeks | Content |
| --- | --- |
| 0-2 | Pre-season, summer window |
| 3-14 | 9 league weekends, cup rounds 1-2, the 3 Champions League group dates, one free week |
| 15-20 | Winter break, winter window. Pre-contracts open on its first day |
| 21-31 | 9 league weekends, Champions League quarter-final, cup semi-final (week 24) and final (week 28), free weeks |
| 32-37 | Playoffs. Champions League Final Four on the Friday and Sunday of week 35, with no playoff matches |
| 38 | Season end |

- Shorter leagues are spread over the same 18 weekends. The first half always ends before the break.
- **Windows:** open in every `preseason` and `winter` week. **Pre-contracts:** from the first `winter` date.

### Advancing (`src/world/advance.js`)
- `למשחק` when the user plays on the current date. Otherwise `המשך לשבוע הבא` closes the week, and dates in it where only others play are closed on the way.
- `המשך לאירוע הבא` repeats the week step until `stopReason`: season end, my match, a new transfer offer, a new approach, a new injury in my squad, or a new contract message. The home screen says why it stopped.
- Weekly things (wages, training, drills, market, contracts) run once, on the last date of the week.

### League playoffs (`src/world/playoffs.js`)
- Top 4 of the regular season, 1 against 4 and 2 against 3. Lengths are in `LEAGUES[].playoff` as `[semi-final, final]`: Israel `[1, 1]` on neutral ground, Spain `[3, 3]`, the others `[3, 5]`.
- The higher regular-season place hosts games 1, 3 and 5. A match exists only after the one before it, so a decided series simply ends and its week is free.
- A draw after 4 quarters goes straight to penalties, live and simulated.
- **Champion:** the winner of the final, for the title, the history and the first European ticket. `finalRanking` is champion, finalist, then the regular-season order, and it sets next season's seeds. League prize money still follows the regular-season place. The playoffs add, in league prize units: champion 4, finalist 2, losing semi-finalist 1.
- UI: a `פלייאוף` tab with the bracket and every game, a line under 4th place in the table, and the series status on the home screen, in the live ticker and in the match summary.

### Screens
- Home: a strip of the next weeks with date, type, rival, and a green dot for an open window. The match buttons are above the strength bars, so they are visible at 844x330.
- The season calendar (first a view in `תחרויות`, now the `לו"ז` tab, section 19): all 38 weeks by month, results of past weeks, dashed cells for weeks without a match of mine.

### Calibration
- `WEEK_SHARE = 18 / 38` scales weekly amounts so that the season total stays as in 1.4.0: wages, staff, training risk, youth progress, drills, offers. `1` of weekly wage cap equals 38 of transfer budget.
- Sharpness fades 2.5 a week down to the training floor. Injury risk in simulated matches is 0.006.
- **Measured** over 4 seasons with 5 clubs and a passive manager, against 1.4.0:

| | Now | 1.4.0 |
| --- | --- | --- |
| Rating gain at 16-21, by season, with the summer | 2.9, 2.5, 2.2, 2.0 | 2.7, 2.4, 2.1, 1.8 |
| Largest gain of one attribute in a season | 7.5-9.1 | |
| Players rated 85+ | 41 to 44-49 | |
| Injuries per club in a season | 3.1-3.6 | 3.5-4.2 |
| Average cash of an AI club, by season (M) | 1.04, 1.16, 1.22, 1.26 | 1.04, 1.15, 1.22, 1.25 |
| Offers for 2 listed players in a season | 11.9 | 9.6 |
| Approaches in a season (5 players in their last season) | 2.2 | 2.0 |

- Winter break: freshness returns to 100, sharpness drops by 9-13 points and stays near 70. Two training units hold a drill at about 71, and drills without units stay at 50.
- Youth leagues play on league weekends only, never in the break.

### Saves
- `src/state/calendarV7.js` keeps the old 28-date calendar and turns version 7 into dates. The match dates that were played stay before the current date and the rest after it. A week left empty becomes `free`.
- Results, tables, squads, contracts, pending transfers, offers, talks and cash are kept. Weekly salaries and the wage cap are multiplied by 18/38, so the cost of a season does not change. Inbox and ledger dates keep their order.
- A save in mid-season continues to playoffs. A save at the end of its season gets none retroactively, and its next season uses the new calendar.
- When `SAVE_VERSION` changes again, `migrate.js` must also convert version 8.

## 19. Preparation Events and Version 1.5.0 - Status and Decisions (built 2026-12-29, on `side-branch`)

Round B. It completes section 18, and its note about the version no longer applies: the version is 1.5.0. `SAVE_VERSION` stays 8.

### Model (`src/data/prep.js`, `src/world/prep.js`)
- `career.prep` is a list of `{ id, week, type: 'friendly' | 'camp' | 'tournament', cost, started, done, note, games, guests, official }`, one per week. A camp adds `camp`, a tournament adds `tournament`. The list is emptied at a new season.
- An event can be booked in the current or any later week with no official match of mine and none that is still possible (cup, Europe, playoffs). Camp and tournament: only in `preseason` or `winter` weeks, once each per break. Payment is on booking, with a full refund when it is cancelled before the first match or before the camp starts.
- Friendly results live only in the event. They never reach `fixtures`, tables, scorers, player statistics, history or titles.
- `advance` and `המשך לאירוע הבא` stop at a week whose event is not finished.
- **Lineup:** `official` keeps the official lineup from the start of the event. On finish or cancellation the guests are removed at once and the official lineup returns, with injured players replaced.
- **Guests:** up to 4 U18 players per event, not in a match against my own U18 side.

### Matches
- W is the weekly sponsor of my club. Cost: local club free, stronger local 0.3W, European 1W, own U18 free.

| | Sharpness gap closed | Freshness loss | Injury risk (simulated) | Drills |
| --- | --- | --- | --- | --- |
| Official | 0.35 | 1 | 0.006 | |
| Friendly | 0.28 | 0.65 | 0.002 | 1 |
| Against own U18 | 0.2 | 0.5 | 0.0015 | 0.7 |
| Tournament | 0.2 | 0.65 | 0.0015 | 0.5 |

- A win gives 1 morale. AI clubs do not start events, and a rival gets the same body effects as my players.

### Camp (`src/world/camp.js`)

| Level | Cost | Matches | Fitness: sharpness, physical weeks, freshness | Drills (2 chosen) | Bonding: morale, injury days |
| --- | --- | --- | --- | --- | --- |
| Local | 1W | 0 | +6, 1, -15 | +6 | +4, -2 |
| Abroad | 3W | 1 | +9, 1.5, -20 | +10 | +6, -3 |
| Elite | 6W | 2 | +12, 2, -25 | +14 | +8, -4 |

- Staff multiply the result by 0.85 to 1.25: fitness coach (fitness), assistant (drills, morale), physio (injuries). The physio also changes the freshness drop by 1.1 to 0.75.
- The freshness drop is applied after the recovery of the camp week, so it is felt at the start of the next week and recovers during it. The booking sheet warns when an official match follows.

### Tournament (`src/world/tournament.js`)
- Final four (2 matches), group of 4 (3) and group of 5 (4). Rest between rounds is 6 to 10 freshness. Knockout draws go to penalties.
- Eight candidates, 4 local and 4 European. Appearance fee: 0.45 of the guest's weekly sponsor, 1.5 times that when its prestige is more than 12 above mine, and it refuses above 30. Organizing: 0.35W a day. Ticket income depends on the prestige of the field. The forecast is shown before approval.
- Winner 6 morale, runner-up 3, and an inbox message. No title.

### Screens
- `PrepSheet`: one booking window for the three types, opened from a free week in the strip or in `לו"ז`, or from the buttons on the home screen and in `לו"ז`.
- `PrepScreen`: one screen for the three types, with the next match, rounds, table, condition and guests.
- `ScheduleScreen`, the `לו"ז` main tab between `קבוצה` and `תחרויות`: the season calendar moved here, and `תחרויות` keeps only the leagues, cups and Champions League. Every week that can be booked shows a `+ הכנה` chip and a yellow dashed frame, in the home strip too.
  - Side column: `קבע אירוע הכנה` opens `PrepSheet` on the nearest free week (`nextFreeWeek`), then the camp and tournament state of the current or next break (`breakStatus`), the booked events, and the key.
  - A booked event of this week opens `PrepScreen`, and leaving it returns to `לו"ז`. A later one opens its details. The X cancels at once with a full refund, only while `canCancel` allows it.
  - The home strip ends with a `לו"ז` button. `wpm-last` accepts `schedule`.
- `SideNav`: 18px icons and lower button rows, so 7 tabs, mute, full screen and the version fit in 330px without scrolling.
- Full league table: smaller form squares, so club names are never cut at 844px.

### Calibration
- **Measured** over 4 seasons with 4 clubs, passive coach against a coach who fills every free week (elite fitness camp, group of 4, European friendlies):

| | Passive | Every event |
| --- | --- | --- |
| Sharpness of the squad at the league opening | 60-66 | 73-85 |
| Freshness at the league opening | 100 | 94-100 |
| Rating gain at 16-21 in a season | 1.7-3.5 | 1.7-3.8 |
| Injuries of the club in a season | 1-6 | 0-8 |
| Cost of the events in a season | 0 | `isr-9` 91-166K, `isr-1` 185-232K, `hun-7` 435-508K, `hun-1` 497-701K |

- League positions stayed within 1 to 3 places of the passive coach. The physical weeks of the camp were lowered from 1, 2, 3 to 1, 1.5, 2, because the largest gain of one attribute reached 9.5. `tests/balancePrep.test.js` guards the ranges.

### Saves
- A version 8 save from before this round opens with `prep: []`. Versions 2 to 7 are converted to the same default. `validPrep` in `src/state/saves.js` checks events, guests and results.

## 20. Coach Talks, Penalties, Captain and Version 1.6.0 - Status and Decisions (built 2026-12-30, on `side-branch`)

This section overrides the earlier ones where they differ. `SAVE_VERSION` is 9 and the version is 1.6.0, which also covers the portraits (section 8).

### Restart after a timeout (`placeRestart` in `movement.js`, `restartPass` in `matchEngine.js`)
- During the timeout everybody swims to a formation: 6 on 6, or 4-2 in a power play. When it ends the engine puts everyone who is late in place, the excluded player at the re-entry spot included.
- The goalkeeper of the attacking team holds the ball on the half line, passes after about 0.5 seconds to `LD`, `RD` or `CB` (only `LD` or `RD` in a power play), never shoots, and sprints back.
- The match clock, the shot clock and the exclusion clock continue from the same moment. Substitutes start in position. The same code runs for both teams.

### Coach talks (`src/data/talks.js`, `src/engine/talks.js`)

| Message | Benefit | Price |
| --- | --- | --- |
| `עודד` | shots +5%, failed passes -10% | |
| `נזוף` | steals and blocks +10% | fouls +5% |
| `שבח` | failed passes -12%, shots +3% | |
| `הרגע` | fouls -18%, failed passes -12% | swimming -2% |
| `דחוף` | swimming +4% | fatigue +12%, fouls +6% |

- Reaction of each player: green gives the full effect, grey a quarter, red turns the benefit around at half power and keeps the price. It depends on the score, live rating, fouls, freshness, morale, the captain in the water and some luck from its own generator (`coachRng`).
- **Live:** 60% power for 90 match seconds, one message in 150 seconds, shared by the team and a single player. **Timeout and break:** full power for 240 seconds, one team message and one personal word per stop. A personal word is 1.4 times stronger.
- `mental` (-10 to 10) moves with every reaction and fades. Each point is 0.12% of every attribute.
- Morale at the end: good minus bad talks, divided by 4, from -1 to +3.
- The rival coach talks to his team at timeouts and breaks only, with no message in the ticker.

### Penalties (`src/engine/penalties.js`)
- **In the match:** `awaiting === 'penalty'` for my team, unless `autoPenalty` is on (`wpm-auto-penalty` on the device). The shot waits until the shooter is within 0.7 m of the 5 m line, 5 seconds at most.
- **Shootout:** five shooters from every field player on the match sheet, bench included, without injured players and players with 3 fouls. Order, goalkeeper and substitutions are locked from the first shot. Sudden death repeats the same order. With fewer than five eligible players the list repeats.
- Shooter and goalkeeper are measured in their natural position. Experience, `mental` and the shooter's freshness count.

### Experience, leadership and captain (`src/world/experience.js`, `src/world/captain.js`)
- **Experience** (1-99) starts from the age: about 8 at 17, 42 at 25, 84 at 35. It grows by minutes in official matches (league 1, cup 1.5, Europe and playoffs 2), more slowly when it is high. Youth league matches give a little, preparation matches nothing.
- In the engine: up to 10% on fouls, lost passes and stolen balls, calm in clutch shots and penalties, and up to 3% of all attributes when trailing by 3 or more without experience.
- **Leadership** (1-99) is about 50 and grows by 1 a season until 32. It matters for the captain: in the water he cuts the trailing drop by up to 60%, makes talks up to 25% stronger and adds calm. If he played, a loss costs 1 to 3 morale instead of 3.
- `career.captains` is `{ clubId: playerId }`. The choice is open (`captainOpen`) from the season opening until the end of my first official match. AI clubs appoint by themselves.
- **A captain who leaves:** on the day he actually leaves the squad loses `4 + leadership * 0.08` morale, an urgent message is sent and `המשך לאירוע הבא` stops. Retirement does not hurt morale. My club has `null` until I choose. Before the next official match the choice opens and then the match starts. Preparation matches and the engine work with `null`, only without the bonus.
- The captain cannot be returned to the youth teams.
- `quickSim` adds a small effect of both, relative to the rival, so the average of goals does not move.

### Faces (`src/world/faces.js`)
- Every player saves `face`, and `mirrored` when he joined a club where the face was taken. Nobody else's face changes.
- One change only, at the season rollover: a player of 21 or more with a `young` face, or a goalkeeper with a boy's face, gets an adult one. `prime` faces stay until retirement, and `vet` is only for players created at 30 or more.

### Screens
- `CoachPanel` has three tabs: `טקטיקה` (with the penalty setting under it), `חילופים`, `שיחה`.
- The timeout and break dialog has a talk row above the drill choice. `PenaltyPicker`, `ShootoutOrder` and `CaptainPicker` are new. Checked at 844x330, 844x360 and 844x390: the timeout, break and penalty dialogs fit without scrolling, and in the shootout dialog only the list of players scrolls.

### Calibration
- Equal teams (`hun-4` and `hun-5`, 80 matches), per team unless noted:

| | Before | After | Target |
| --- | --- | --- | --- |
| Goals | 11.6-11.8 | 11.6-11.8 | 11.7 +-0.5 |
| Exclusions | 8.1 | 7.8 | 8.1 +-0.5 |
| Penalties in a match | 1.2 | 1.3 | 1.2 +-0.3 |
| Steals | 7.9 | 7.7 | 7.9 +-0.7 |

- Four seasons: league morale 75.8-79.1 (before 74.4-77.4), experience 51.5-53.3 and leadership about 51, all stable.
- Talks, `hun-4` against `hun-5`, 100 matches: a silent coach +0.9 goals a match, the same talks as the rival coach +1.9, a good message at every chance +2.5, bad messages +0.2.

### Saves
- `toV9` in `migrate.js`: the faces that were shown before the update are locked as they are, traits come from the age, every club gets a captain, and my choice stays open until the end of my next official match.
- `tests/fixtures/save-v8*.json.gz` were made with the 1.5.0 code: mid-season, end of season, and in the middle of a tournament.
- When `SAVE_VERSION` changes again, `migrate.js` must also convert version 9.

## 21. Man-up Formations, Pulled Goalkeeper and Live Tips - Status and Decisions (built 2026-12-30, on `side-branch`, round A of two towards v1.7.0, no version bump)

### Man-up and man-down formations (`MAN_UP` and `MAN_DOWN` in `src/engine/rules.js`, positions in `src/engine/movement.js`)
- `tactics.manUp`: `4-2` (default) puts four players near 2 m and two on the arc. `3-3` puts three and three.
- `tactics.manDown`: `zone` (default, `אזורית`) is compact in front of the goal. `press` (`לחץ`) keeps one player low and four high, and one goes out to the ball.
- Zone is strong against `4-2`, press is strong against `3-3`. The multipliers in `MAN_UP` correct the shot quality on top of what the positions already do. Press also brings more lost passes and steals, fewer blocks, and 15% more fatigue for the defenders.
- With fewer than five field defenders (4 on 6) the defence is always compact.
- Goals in a power play, both teams with the same pair, 120 matches for each pair (+-0.9%):

| | `zone` | `press` |
| --- | --- | --- |
| `4-2` | 35.3% | 42.5% |
| `3-3` | 44.7% | 37.7% |

- The club default is chosen in `קבוצה -> בוגרים -> טקטיקה`. The segment `6 על 5` in the live `טקטיקה` tab changes only this match, at once, and shows what the rival plays now.
- The drills `אחד יותר` and `אחד פחות` keep their full effect in all four pairs. `quickSim` ignores the formations.
- **Rival coach** (`pickManUp`, `answerManUp` in `coachAI.js`): chooses by his squad, without extra random draws. He answers my formation after two power plays, once a quarter at most, separately for attack and defence.

### Pulled goalkeeper, 7 on 6 (`src/engine/pullKeeper.js`, constants `PULL` and `EMPTY`)
- Allowed in the fourth quarter, from 2:00 to the end, when trailing by 1 to 3. Returning him is always allowed. Not in the shootout.
- The button `הוצא שוער (7 על 6)` / `החזר שוער` is above the tactics in the live tab and in the timeout dialog.
- When his team attacks, the goalkeeper swims to the arc and counts as an extra player from the half line. His field ability is 80% of his outlet skill, and shots in this formation are at 78% quality because it is rarely trained.
- **With exclusions:** 7 on 5 when the rival is short. When my player is out he fills the empty place on the arc, 6 on 6. It is never counted as an `אחד יותר` try, only a real exclusion is.
- **After a timeout** he restarts from the half line as usual and goes on straight to the arc, also when the pull was chosen inside the dialog.
- **Empty net** (`exposed`): until he is back within 4.5 m of the goal the rival shoots from far, his goalkeeper included, and has more counters. A goal into an empty net counts in `stats.emptyGoals` and not in the goalkeeper's `conceded`. After a miss only the defending team collects the ball.
- **Automatic cancel** with a line in the ticker: a tie, a lead, or a gap of 4. A penalty against puts him back in the goal.
- **Rival coach:** pulls when trailing by 1 or 2, from 1:00 in cup, playoff and Europe and from 0:45 in other matches.
- Chance to finish level or better, without and with the pull: 2:00 at -1 30.3% and 31.7%, 2:00 at -2 6.2% and 7.6%, 1:00 at -1 22.5% and 25.8%, 1:00 at -2 2.2% and 3.8%, 0:45 at -1 18.0% and 25.6%. It pays late and is close to even early.

### Live tips from the assistant coach (`src/engine/tips.js`, `src/ui/match/TipBar.jsx`)

| Assistant level | Tips | Gap (match time) | Most in a match |
| --- | --- | --- | --- |
| none | none | | 0 |
| 1-2 | my tired player, my player with 2 fouls | 5:00 | 2 |
| 3 | all | 3:00 | 4 |
| 4-5 | all | 2:30 | 5 |

- All the types: pull the goalkeeper, a rival run of goals, goals against in 5 on 6, goals from far, goals from the centre, a rival with 2 fouls, and the two basic ones.
- The bar takes the place of the ticker line under the pool, one line with one button (`יישם`, `פסק זמן`, `הרגע`, `לחילופים` or `לשיחה`) and `X`. It never covers the water.
- It stays for 60 match seconds and at least 11 real seconds, also in x2 and x4. It closes earlier when it is applied or closed, when play stops for a dialog, or when it is no longer true.
- A tip never repeats in the same match. One place is kept for the goalkeeper tip, and near the last minute when trailing by 1 or 2 no other smart tip is shown.
- `המלצות העוזר` in the live `טקטיקה` tab mutes them for this match only.

### Screens
- In the live panel each segment has a second line: how many tactics are active, the intensity, or the formation. The line `פעיל` above the choices names the active tactics.
- Checked at 844x330, 844x360 and 844x390: the panel scrolls between the tabs and the timeout button, the timeout dialog fits without scrolling, and the tip bar is not cut.

### Calibration
- `hun-4` against `hun-5`, 490 matches with the old engine and the new one, per team unless noted:

| | 1.6.0 | Now | Target |
| --- | --- | --- | --- |
| Goals | 11.64 | 11.92 | 11.3-12.0 |
| Exclusions | 7.69 | 8.06 | 7.8-8.2 |
| Penalties in a match | 1.13 | 1.26 | 1.2-1.3 |
| Steals | 7.47 | 7.77 | 7.7-8.2 |
| Power play goals | 40.6% | 40.4% | |

- In a mix of four leagues (560 matches) goals moved from 11.88 to 12.21. A pull happens in 0.4-0.5 of the matches and an empty-net goal in 0.2.
- Manual tools: `node tests/calibrateManUp.js 4-2 zone` and `node tests/calibratePull.js 60 -1`.

### Saves
- `SAVE_VERSION` stays 9. `withNewFields` in `saves.js` adds `4-2` and `zone` to every save without them, and an unknown value is rejected. The next save version comes in round B.

## 22. Trophies, Records, Awards, Former Players and Version 1.7.0 - Status and Decisions (built 2026-12-31, on `side-branch`, round B, closes v1.7.0 together with section 21)

This section overrides the earlier ones where they differ. `SAVE_VERSION` is 10 and the version is 1.7.0. `withNewFields` from section 21 is gone, because `toV10` does its work.

### History screen (`src/ui/screens/HistoryScreen.jsx`)
- No new main tab. It opens from home and from `תחרויות`, and goes back to where it was opened (`historyFrom` in `App.jsx`). Three views: `ארון תארים`, `שיאים`, `פרסים` (section 26 adds `קריירה`).
- `Trophy.jsx` draws one cup for each competition. An empty place in the cabinet is a dark silhouette.

### Records (`src/world/records.js`)
- **Every match is counted once.** Three sources that never overlap:
  - `career.legends[playerId] = { name, apps, goals, saves, base }`: everyone who played for my club, also after he left. It grows with each official match and already includes this season, so `player.season` is never added to it. `base` is his goals before this season, for the single-season record.
  - `career.records = { win, leagueWin, goals, streak: { best, year, run } }`: finished seasons only. Written once, in `startNextSeason`.
  - The current season is always read from the fixtures. `recordsOf` joins it with `records` and can be called any number of times.
- A shootout win keeps a winning streak going, and a draw stops it. A shootout is never the "biggest win". On a tie the first record stays.
- League records use league and playoff matches. The most titles and the season goals record are read from `history`.

### Career statistics (`careerStats` in `players.js`)
- `player.past = [apps, goals, saves]`: senior official matches from finished seasons. `resetSeason` moves the season into it, once. For a youth player (`marks`) the senior season is in `elsewhere`, and youth league numbers never enter.
- Shown as one line in `PlayerCard`, together with a tag for each award.

### Season awards (`src/world/awards.js`, `src/data/awards.js`)

| Award | Rule |
| --- | --- |
| `mvp` | season score + 0.2 x goals per match, at least 60% of the club's matches |
| `keeper` | season score - 0.05 x conceded per match, at least 60% |
| `rookie` | up to 21, season score + 0.05 x overall gained this season, at least 40%, not the MVP |
| `scorer` | most goals, as in `topScorers` |
| `euro` | the best `mvp` value in the club that won the Champions League, because statistics are not kept for each competition |

- Given in `closeSeason`, so they are in the season summary. All 8 leagues get `player.awards = [{ type, year }]`. `history[].awards` keeps the full entry (name, club, face, number, note) only for my league and Europe, about 1 KB a season.
- **Season score** (`seasonScore`): separate from the rating on screen. A live match gives higher ratings and more saves than a simulated one, so it uses only what both have, with its own weights for each. Mean in 60 live and 1,200 simulated matches: starters 6.74 and 6.70, bench 6.13 and 6.30, goalkeepers 6.44 and 6.46. Saved in `season` as `score`, `rated` and, for goalkeepers, `conceded`.
- **Boost for one season** (`boostOf`): `mvp` and `euro` +8 morale and +10% value, the others +5 and +6%. Only the largest one counts. It is applied in `agePlayer` on a value that is built again from the overall every season, so it cannot pile up and disappears by itself. Salary does not change.

### Former players (`src/world/formerPlayers.js`)
- `legacy = 0.5 overall + 0.3 leadership + 0.2 experience` on the day he retires. Chance: `(legacy - 58)%`, between 1% and 30%, and three times that for my own players, up to 60%. At most 6 a season, mine first. In practice about 4 a season.
- Level: under 58 is 1, from 58 is 2, from 68 is 3, from 76 is 4, from 84 is 5. Measured: 19% level 2, 50% level 3, 28% level 4, 3% level 5.
- Role: a goalkeeper becomes `keepers`, others `assistant`, `youth`, `fitness` or `analyst` by their strongest side. Never doctor or physio.
- `person.former = { clubId, position, number, face, mirrored }` stays with him in the market, after he is hired and through every season. He is not replaced in the refresh every 8 weeks and leaves the market at the end of the season. Salary and prestige rules are the same as for everyone. Computer clubs do not hire from this list.

### Saves
- `SAVE_VERSION` 10. `toV10` keeps `manUp` and `manDown`, and adds the defaults if they are missing. Overall, attributes and faces do not change.
- `legends` starts from the current season of my squad, and the season goals record also from past top scorers of my club. Career statistics start in the current season. Past awards are not invented.
- For the awards of a season in progress, the season score is estimated from the last five ratings and the conceded goals from the club's results.
- Size: about 900 KB at the end of a season and 800 KB after the change, and it does not keep growing.
- Fixtures: `save-v9` and `save-v9-end` were made with the code of 1.6.0, and `save-v9-manup` with round A.

## 23. Sponsors, Facilities and Finance Screen - Status and Decisions (built 2026-12-31, on `side-branch`, round A of two, no version bump)

This section overrides the earlier ones where they differ. `SAVE_VERSION` stays 10 and the version stays 1.7.0. `CHANGELOG.md` and `src/data/changelog.js` were not touched.

### Sponsors (`src/world/sponsors.js`, `src/data/sponsors.js`)
- `career.sponsors = { main, kit, offers, broken }`, only for my club. Computer clubs have no weekly ledger, so they have no contracts.
- `W = weeklySponsor(club)` is no longer paid. It stays as the size unit for contracts, camps, friendlies and tournaments. Income comes from the two contracts, once a week, 38 times a season. Signing late pays the weeks that passed, so every contract is worth a full season.
- `openSeason` creates offers for each vacant slot: 4 for `main` (one of each profile, and a fourth that is solid or ambitious) and 3 for `kit`. Everything comes from `hashSeed(seed, year, ...)`, so loading a save again gives the same offers.

| Main profile | Base (of W) | Length | Place target | Floor | Bonuses (of 38 W): place, playoff, cup, title, Europe |
| --- | --- | --- | --- | --- | --- |
| `solid` | 0.76 | 2-3 | expected | none | 2%, 2%, 3%, 5%, 3% |
| `ambitious` | 0.66 | 2 | expected - 1 | expected + 2 | 8%, 6%, 10%, 16%, 10% |
| `bridge` | 0.70 | 1 | expected | none | 3%, 3%, 4%, 7%, 4% |
| `basic` (default) | 0.68 | 1 | none | none | none |

- "Expected" is the club's prestige rank in its league. The base moves by up to 2% at random, and by last season's results (up to +8%, down to -6%).
- **Favourites get smaller trophy bonuses**: cup, title and Europe are multiplied by 0.5 for the expected 1st and by 0.7 for the expected 2nd. Without this a giant club received about 120% of the old income.
- The Europe bonus is offered only to a club that plays in the Champions League this season.
- **Kit sponsor**: 0.20 W without a perk, 0.17 W with one, 0.17 W by default. The perk is always usable: 0.25 W for each European match (only for a club in Europe, one season only), otherwise 0.35 W for each state cup match, and in both cases an offer with 10% or 15% off training camps.
- **Floor**: finishing below it cuts the base to 80% for the rest of the contract. A second miss ends the contract. After any miss, the next offers are 8% lower.

### Negotiation
- The coach sets base, length (1-3 seasons, kit 1-2, Europe perk 1) and, for `main`, the target level: modest (base x0.94, bonuses x0.75, one place easier), normal, or ambitious (x1.06, x1.25, one place harder, and always with a floor).
- Each company has a hidden limit of 104%-112% of its first offer. Each season away from the length it prefers costs 3%.
- A demand up to the limit is signed at once. Above it patience drops by 25 (up to 5% over), 45 (up to 15%) or 70 (more). Up to 15% over, the company answers with an offer that closes 40% of the gap. More than that gets no counter-offer.
- 3 rounds. Then only the last offer can be signed. At zero patience the company leaves.
- **Safety net**: when every company has left, the default offer is available. A slot that is still vacant before round 1 is signed with the default, with an inbox message.
- Reminders: a button on the home screen, a number on the sub-tab, and one stop of `המשך לאירוע הבא` in the last preseason week (`STOPS.sponsor`). `המשך לשבוע הבא` does not stop for it. If another reason stops the same week, only that one is named, and the home button is still there.
- `autoSignSponsors(career)` signs the best offer by expected value. It is not called by the game yet. It is ready for the "coach only" mode of round B.

### Facilities (`src/world/facilities.js`, `src/data/facilities.js`)
- `career.facilities = { training, academy }`, each `{ level, weeksLeft }`. Computer clubs get a level from their prestige (`START_PRESTIGE`) and it is not saved.

| Level | Cost | Weeks | Upkeep a week | Training pace | Recovery | Youth intake potential | Youth pace |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | - | - | 0 | 96% | 97% | -1.5 | 92% |
| 2 | 50,000 | 8 | 150 | 98% | 98.5% | -0.75 | 96% |
| 3 | 150,000 | 12 | 450 | 100% | 100% | 0 | 100% |
| 4 | 400,000 | 16 | 1,100 | 102.5% | 102% | +1 | 106% |
| 5 | 900,000 | 24 | 2,400 | 105% | 104% | +2 | 112% |

- Level 3 is neutral and close to the world average, so facilities separate clubs and do not raise the whole world.
- Paid at once from the general treasury, never from the transfer budget. 4 weeks of wages, staff and upkeep must remain. During the building the old level, effect and upkeep stay.
- The summer counts as 14 weeks. A finished upgrade sends an inbox message, also when it ends in the summer.
- `upgradePlan` and `upgradeBlock` only calculate, `startUpgrade` pays. In round B a board can approve the plan between them.

### Screens
- `FinanceScreen` has three sub-tabs in the header row: `תקציב ותנועות`, `ספונסרים`, `מתקנים`. No new main tab. `wpm-last` keeps `financeView`. An old or invalid value opens the budget.
- Negotiation is in `SponsorSheet`, two columns. Measured with an ambitious target, a floor and five bonuses at 844x330: the window ends at 290px and does not scroll. Also opened at 844x360 and 844x390.
- The camp window shows the price after the sponsor discount, and says so.
- New ledger types: `kit`, `sponsorBonus`, `upkeep`, `facility`. `sponsor` is now the main sponsor.

### Saves
- `withEconomy` in `migrate.js` fills a v10 save that has no `sponsors` or `facilities`, always with the same result: two contracts until the end of the season that add up to exactly W (80% and 20%, profile `legacy`), and facility levels by prestige. Nothing else changes. New offers come at the next season.
- Broken contracts, offers or facilities are rejected in `saves.js`.
- A save from this branch cannot be imported into the published 1.7.0, because of the new ledger types.

### Calibration (`node tests/calibrateEconomy.js <club> <basic|auto|solid|ambitious> [build|top] [seed]`)
Four seasons with a managing coach who renews contracts at the asked salary. Income is main + kit + bonuses, as a share of what the old system paid.

| Club | Choice | Seed: income | Lowest treasury | Facilities after 4 seasons |
| --- | --- | --- | --- | --- |
| `isr-10` | default only | 42: 0.85, 7: 0.85 | +44K, -89K | 1/1 |
| `isr-10` | auto | 42: 0.99, 7: 0.97 | +54K, -55K | 1/1 |
| `isr-1` | auto, upgrades | 42: 0.93, 7: 0.91 | +89K, +94K | 3/3 (from 2/2) |
| `hun-5` | auto, upgrades | 42: 1.01, 7: 1.00 | +37K, +3K | 4/4 (from 3/3) |
| `ita-1` | auto, upgrades | 42: 1.09, 7: 1.07, 5: 1.16 | +1,203K, +1,145K, +1,226K | 5/5 (from 5/4) |

- **Known limit: the smallest club can still go below zero for a while.** The plan asked that `isr-10` never does, even with the default only. It holds for seed 42 but not for every seed. With the default only, the lowest treasury was -23K (seed 3), -15K (5), -89K (7) and -45K (11). The old economy itself reached -34K with seed 7. The treasury recovers and does not spiral. A negative treasury only blocks buying players and hiring staff.
- The default was raised from 0.62 + 0.16 to 0.68 + 0.17 because of this. At 0.74 + 0.19 the dips almost disappear, but then the default is worth more to a small club than a real `bridge` offer.
- `ita-1` passes 110% only in seasons with titles. Its income without bonuses is 85%-91%.
- Facilities and staff at level 5 for four seasons (`ita-1`, seed 5): league average +0.70, players of 85 and over 37 to 50, ages 16-21 in the whole world gain 1.90-2.88 a season, largest rise in one attribute 7.3.
- Old and new code, `isr-5`, seeds 3, 5, 7, 11, four seasons: league average +0.73, +0.24, +0.68, +0.42 before and +0.83, +0.19, +0.73, +0.42 after. The world did not inflate.
- Guards: `balanceEconomy.test.js`, `balanceFacilities.test.js`. Rules: `sponsors.test.js`, `facilities.test.js`, `economyFlow.test.js`.

## 24. Loans, Shortlist, Scouting and Market Tabs - Status and Decisions (built 2026-12-31, on `side-branch`, round B of two, no version bump)

This section overrides the earlier ones where they differ. `SAVE_VERSION` is 11 and the version stays 1.7.0. `CHANGELOG.md` and `src/data/changelog.js` were not touched.

### Data model
- `clubId` is where the player **plays**. Only a player on loan has `player.loan = { from, share, role, since, start }`: `from` is the parent club, `share` is the percent of the salary paid by the host, `role` is `starter` or `rotation`, and `start` keeps apps, goals, saves and overall on the first day.
- `ownerOf(p)` is `loan.from`, or `clubId`. `loanedOut` and `loanedIn` count both directions (`squads.js`).
- New `career.market` fields: `loanListed` (ids I marked), `loanOffers = [{ id, playerId, clubId, share, role }]`, `loanTalks = { [playerId]: { attempts, share, fee, factor, closedUntil } }`, `rivalBids = [{ playerId, clubId, amount, until }]`.
- `career.shortlist = { [playerId]: [statuses already reported] }`.
- `career.scouting = { jobs: [{ playerId, weeksLeft }], reports: [{ playerId, year }] }`, reports from old to new.
- A new ledger type `loan` (`דמי השאלה`). Like `buy` and `sell`, it also changes the transfer budget.

### Loan rules (`src/world/loans.js`)
- Every loan lasts until the last date of the season, and there is no early return. The contract and the salary do not change. Up to 3 loans in each direction (`LOAN_MAX`).
- **Weekly order** (last date of the week): loans, rival bids, scouting, shortlist. Offers and new loans happen only while a transfer window is open. When it is closed, loan offers and loan talks are cleared.

**Outgoing**
- The coach marks players with the `השאלה` button, also while the window is closed. Blocked: a player in the last season of his contract, a pending deal, and a loan that would leave the squad (today or after pending transfers) under the minimum of keepers, field players or fit players.
- Every week each marked player gets a new offer with a 75% chance, up to 3 open offers. A host has fewer than 18 players, no other player on loan, room in the foreign quota, a level close to his (his overall minus the club level is between -7 and +8), and a lineup in which he would be a starter, or on the bench if he is not a keeper.
- The host pays 70%-100% of the salary for a starter and 50%-80% for rotation, in steps of 5%. A new offer stops `המשך לאירוע הבא`.

**Incoming**
- A player is available when: the window is open, his contract has at least 2 seasons, his club has not lent anyone, he is not its captain or in its best starting lineup, no pending deal or rival bid, and its squad can spare him. On top of that there is a chance by age (up to 21: 70%, 22-24: 45%, older: 25%), fixed for each window.
- He refuses a club that is too weak (his overall is more than 7 above my club level). The market filter of willing players uses the same rule in the loan pool. He needs a place in today's squad and foreign quota. Next season's squad is not checked.
- The coach picks his part of the salary (50%, 75% or 100%) and the loan fee. The asking fee is 0% of the value up to age 21, 5% for 22-24 and 8% from 25, times 0.9-1.15, plus the part of the salary that the coach did **not** take, for the weeks that are left.
- An offer at the asking fee is signed at once. From 60% of it the club comes down by 35% of the gap. After 3 failed offers the talks close for 28 days. The share of the salary must fit the wage cap and the fee must fit the transfer budget.
- Extension or release of a player on loan is blocked, and so are selling him and sending him to the youth.

**Between computer clubs**
- 2-4 new loans in every open week, up to 30 a season. Only players up to 24 (up to 22 are four times more likely), not captains and not starters. The host has prestige of at most the parent's + 3. Each club lends at most one player and takes at most one.

**Wages**
- I pay only the host share of a player on loan here, and `salary - host share` of my player on loan out. Computer clubs have no weekly ledger.

**Return and career**
- Return is the **first step** of the season rollover, so aging, retirement, contracts, pending deals and messages see every player at his owner. An inbox message names who came back. A computer club that trims its squad keeps the returned players.
- An unsigned 18-year-old on loan returns first, and then signs his first contract with the parent at 19.
- A captain who goes on loan is treated like a sold captain (squad morale drops and a new one is chosen). A player on loan cannot be a captain.
- A player on loan counts in next season's squad and foreign quota of the parent, also while he is away.
- Development: the normal training week of the host, with the better staff of the two clubs for every role, plus a bonus from the matches: up to `LOAN_BOOST` 0.75 of a training week, x the share of the host's matches that he played since the loan. The bonus is spread evenly over all the training subjects and does not depend on the staff, so one attribute does not jump.

**Buying a player who is here on loan**
- The seller is the parent. No new place in today's squad is needed, only next season's, and his salary replaces the host share in the wage cap check.
- **Window open:** he becomes mine at once and keeps his cap number.
- **Window closed (autumn):** the fee is paid now, he stays on loan, and the deal is done when the winter window opens.
- **Window closed (after winter):** the same, and the deal is done at the season rollover.
- **He retires before that:** the deal is cancelled and the fee is returned.
- A player of another club who is on loan somewhere else cannot be bought until he returns. My own player on loan cannot be bought or sold.

### Shortlist and rival bids (`src/world/shortlist.js`, `src/world/rivalBids.js`)
- Up to 30 players who are not mine, also free agents. The star on the player card adds and removes.
- Four statuses: `פתוח לקדם-חוזה`, `חופשי`, `זמין להשאלה`, `קיבל הצעה`. Only a **new** status is reported. What is true when the player is added is not reported, and loan availability is not reported twice in one window.
- One inbox message a week (under 200 characters, the rest as `ועוד N`), and it stops `המשך לאירוע הבא`. A player who retired or left the game is removed with a line in the message. A player who became mine is removed silently.
- **Rival bids** are only on shortlisted players of computer clubs, who are not on loan and have no pending deal. In an open window there is a 20% chance a week for one new bid, at most 2 at a time: value x 1.0-1.3, from a club of a fitting level (overall minus level between -5 and +10) with money, a place and foreign room.
- After 1-2 weeks the bid is decided: 50% that he really moves, otherwise he stays. Both send a message. A bid that is still open when the window closes disappears without a message.
- Until then I can get there first. The asking price is never below the rival bid, and such a player is not available for loan.

### Scouting (`src/world/scoutReports.js`, `EFFECTS.analyst` in `src/data/staff.js`)

| Analyst level | 0 | 1 | 2 | 3 | 4 | 5 |
| --- | --- | --- | --- | --- | --- | --- |
| Checks at once | 0 | 1 | 2 | 3 | 3 | 4 |
| Weeks for a report | - | 2 | 2 | 2 | 2 | 1 |
| Potential error (points) | 10 | 7 | 5 | 3.5 | 2 | 1 |
| Wage estimate error | none | 25% | 20% | 15% | 10% | 5% |
| Price estimate error | none | 20% | 15% | 10% | 6% | 3% |

- The potential of another club's player is now a range. It **always contains the truth**, the truth is not always in the middle, and it does not jump from week to week. It is exact for my players, from age 29, and with a valid report.
- Sorting by potential uses the middle of the range.
- A report is valid in the season it was made and in the next one. It gives exact potential with stars, his place in my squad (`פותח`, `רוטציה`, `עומק`), fit to my tactics, fair price (2% error), exact wage demand, willingness to move and loan availability.
- A lower analyst level does not cancel checks that already run. With no analyst they are cancelled with a message. The summer finishes every check.
- **Cap of 60 reports.** A new one first removes an older report on the same player and expired reports, then the oldest. The cap never blocks sending a scout.

### Screens
- The market header has 5 sub-tabs: `קנייה`, `מכירה`, `השאלות`, `מעקב`, `ממתינות`, with counts, and a short window status. No eighth main tab. The side menu counts sale and loan offers together.
- `wpm-last` keeps `marketView`. An old or invalid value opens `קנייה`.
- **Landing rule:** a target given by the button that was pressed wins. A player from a club report opens `קנייה`. Otherwise sale offers open `מכירה`, then loan offers open `השאלות`, and with nothing waiting the last sub-tab stays.
- `קנייה` has a fourth pool, `להשאלה`, and a `להשאלה` tag in the all-clubs and last-season pools. `מכירה` has two toggles, `מכירה` and `השאלה`.
- `השאלות` shows offers, `בחוץ` and `אצלי` (both out of 3) with apps, goals or saves, and the change in rating.
- The player card of another club has the shortlist star and a closed `סקאוטינג` strip (open in the shortlist) with `שלח סקאוט`. The ways to sign are `רכישה`, `חינם בקיץ`, `השאלה` (`LoanCard`).
- Also: `מושאל` tag, `מושאלים בחוץ` in the squad list (view only), a home button for loan offers, and `הצעת השאלה` in a club report.

### Saves
- `SAVE_VERSION` 11. Versions 2-10 are converted by one path (`migrateCareer`, last step `toV11`, which also includes `withEconomy` of section 23). No player changes. There are no past loans, the shortlist and scouting start empty, and an inbox message explains the new features.
- Fixtures: `save-v10.json.gz` was made with commit `325a313` (before sponsors and facilities) and `save-v10-economy.json.gz` with `6dfdefd`.
- `saves.js` rejects: broken loan data (unknown or same parent, share outside 50-100, last-season contract), a loan on a free agent or youth player, a captain on loan, more than 3 of my loans in either direction, broken loan lists, offers or talks, more than 2 rival bids, more than 30 shortlist entries or an unknown status, more than 4 scout jobs, weeks left outside 1-2, more than 60 reports, and two jobs or reports on the same player.
- A save of version 11 cannot be imported into the published 1.7.0.

### Known limits
- A squad of 17 (2 keepers, 15 field players) can loan out only 2 field players, and a keeper only when a third one exists.
- AI clubs normally have exactly 2 keepers, so keepers are almost never available for loan.
- There is no early return.
- If a rival bid on a player ends and a different club bids for him in the same week, the second bid is not announced again.

### Calibration
- League average after four seasons, old code (`6dfdefd`) against the final code, `fourSeasons`: mean change +0.07 over 6 runs. **The target of 0.1 holds for the mean, not for every seed.** A loan or a rival bid changes the course of the world, and one seed moved by 0.24.

| Club, seed | Old | New | Change |
| --- | --- | --- | --- |
| `isr-1`, 42 | 72.71 | 72.72 | +0.01 |
| `isr-1`, 11 | 72.65 | 72.74 | +0.09 |
| `isr-10`, 7 | 73.04 | 73.06 | +0.02 |
| `isr-10`, 12 | 73.04 | 73.28 | +0.24 |
| `ita-1`, 5 | 73.01 | 73.08 | +0.07 |
| `ita-1`, 13 | 72.97 | 72.96 | -0.01 |

- AI loans per season: 24-28 in every season measured.
- Development of a player who plays on loan against the same player in the same world who stays: mean x1.46 over 20 players (lowest 1.23, highest 1.88). The target was x1.3. A first version multiplied the trained subject instead of spreading the bonus, and one attribute rose by up to 13.2 in a season.
- One attribute in one season, 4 seasons of `isr-9` seed 42 and `hun-7` seed 7: up to 11.9 for a player on loan and 9.6 for the others. `balance.test.js` and `training.test.js` keep their old limits (10.5 and 8.5) for players who are not on loan, and have separate limits for players on loan (12.5 and 11).
- Up to three loans in at week 0 against none, final league position, 9 pairs (`isr-1`, `isr-5`, `ita-5`, seeds 1-3): mean 4.44 against 5.22.
- A coach who never uses loans, 4 seasons, 6 seeds each, old code against new: mean position `isr-1` 2.88 -> 3.38, `isr-10` 8.21 -> 7.96. The league rivals of `isr-1` are 0.13-0.2 points stronger, because they use loans too.
- `balanceEconomy.test.js`: the training facility of `isr-1` may now end at level 3 or 4 (was exactly 3). The old code also reached 4 with seed 5.
- Four seasons with loans both ways: save about 940KB, the new fields take about 3KB of it.
- Guards: `balanceLoans.test.js` (with `calibrateLoans.js`: weekly checks of every player existing once, squads, foreign quotas in all 64 clubs, wages to the euro), `loans.test.js`, `shortlist.test.js`, `scoutReports.test.js`, `migrateV10.test.js`, `place.test.js`. Tool: `node tests/calibrateLoans.js <club> [seed] [none|dev]`.

## 25. Game Modes, Board and Coach Career - Status and Decisions (built 2026-12-31, on `side-branch`, round A of two, no version bump)

This section overrides the earlier ones where they differ. `SAVE_VERSION` stays 11 and the version stays 1.7.0. `CHANGELOG.md` and `src/data/changelog.js` were not touched. All numbers and texts are in `src/data/board.js`.

### Data model
- `career.mode` is `owner` or `manager`.
- `career.manager = { name, reputation, seasonsManaged, matches, wins, draws, losses, trophies, stints }`, in both modes. A stint is `{ clubId, from, seasons, matches, wins, draws, losses, trophies, end }`. The totals are always the sum of the stints.
- The name is only in `manager.name` (`career.managerName` was removed in version 12, section 26). An empty name becomes `קואץ'`.
- A coach is without a club when the last stint has an `end = { date, year, reason, trust }`. The reason is `ultimatum`, `season` or `contract`, and since section 26 also `resigned` or `moved`. There is no other flag.
- `career.board` is `null` for an owner. For a manager: `{ trust, strength, expected, warned, played, run, goals, youthApps, log, ultimatum, graceUntil, requests, contract, talk, staffCap }`. The log holds the last 20 trust changes.
- Code: `src/world/manager.js` (profile and reputation), `board.js` (budgets, goals, trust, ultimatum), `boardDeals.js` (requests and contract).

### Modes
| | `owner` (`מאמן ובעלים`) | `manager` (`מאמן בלבד`) |
| --- | --- | --- |
| Transfer budget and wage cap | Set as before, the coach converts between them | Set by the board, locked. The coach asks |
| Sponsors | The coach chooses and negotiates | Signed by the board at once, read only |
| Facilities | The coach pays for them | A request to the board |
| Staff | Any salary | Weekly bill up to `staffCap` |
| Firing a staff member or releasing a player | Allowed | Blocked when the severance is above the treasury |
| Trust, goals, firing, coach contract | None | Yes |

- **Owner results are the same as in the old code.** Checked for one season and the rollover on `isr-10` seed 7, `isr-1` seed 42, `hun-5` seed 3 and `ita-1` seed 5: the whole career is identical apart from the three new fields.

### Coach profile and reputation
- Official matches and trophies are counted for the total and for the current stint. A win or a loss by shootout counts as a win or a loss.
- Start: `15 + (prestige - 45) x 0.75`.
- Season end: the league position against the prestige rank (1 per place, up to 4), and for a manager +2 or -2 by the league goal.
- At once: title +5, cup +3, Champions League +8, a cup or European win over a club at least 6 levels stronger +0.5. Firing -6. A contract that ends costs nothing.
- A gain is multiplied by `(prestige + 25 - reputation) / 40`, limited to 0.15-1. A loss is not reduced.

### Budgets (manager, at every season opening, after the sponsors)
- `reserve` = 4 weeks of fixed costs.
- `balance` = (main and kit sponsor bases - wages - staff - upkeep) x 38 + the gates of the home league matches + the prize for the expected place. Sponsor bonuses are not counted.
- `free` = max(0, treasury - reserve + min(0, balance)).
- Transfer budget = `free` x (0.35 + 0.4 x trust / 100) x (1 + contract bonus), at most 75% of `free`.
- Wage cap = current wages + min(25% of the wages, 25% of `free` / 38), never below the committed wages.
- Staff cap = the higher of the current staff bill and 130% of the typical cost for the prestige.
- A player sale still adds all of its price to the transfer budget.

### Goals
- "Expected place" is the rank in the league by the mean of the prestige level and the best 13 players.
- **League**: expected 1st: the final, or the title when the lead is 3 or more. Expected 2nd or 3rd: playoff. Otherwise the expected place + 1, but not last. The contract goal level moves it one step (modest easier, ambitious harder). A place goal is also met by reaching the playoff.
- **Cup**: in the Champions League, a club among the 10 strongest of the 16 gets the quarter final, and the 2 strongest the semi final. Otherwise the state cup: expected 1st: final, 2nd-4th: semi final, others: one win, and always at least one win.
- **Extra**, one of the eligible ones, picked by the seed:
  - youth appearances (at least 2 senior players up to 21): 12 for each, counting up to 4 players,
  - cash at season end: 80% of what the reserve and the budgets allow, only from 5,000,
  - wages up to 95% of the cap: only when they start at 92% or less.
- When nothing is eligible the goal is 8 youth appearances.

### Trust
- Starts at 62, range 0-100.
- After an official match: `4 x (result - expected chance)`, x1.25 in the cup, Europe and the playoff. The chance is `1 / (1 + exp(-(level gap + 1.2 at home, - 1.2 away) / 4.5))`.
- A run of 3 or more: +1 or -1 a match. A home loss by 6 or more: -1.5.
- From the 5th league match, after league matches: +0.5 at or above the goal place, -0.7 at 2 places or more below it.
- The cup goal gives +5 or -5 when it is decided. A trophy gives +10 (title), +8 (cup) or +10 (Champions League) at once.
- Season end: league goal met +10, missed -6, missed by far -12 (2 places or more, or no playoff for a title or final goal). Extra goal +4 or -4.
- In the summer trust moves a quarter of the way to 60.
- The board screen shows the 3 largest reasons of the last 5 match dates.

### Ultimatum and firing
- Below 35: one warning message a season.
- **Ultimatum**: trust below 25, at least 6 official matches this season and 3 more of mine already on the calendar. The target is 3, 4 or 6 points in the next 3 official matches, by the difficulty of the rivals.
- A win gives 3 points and a draw 1. **A shootout win gives 3 and a shootout loss 0.**
- Reaching the target, also before the third match: trust goes up to at least 40, and no new ultimatum for 6 matches. Otherwise the coach is fired (`ultimatum`).
- **Season end edge**: an ultimatum that is still open does not pass to the next season. With trust below 25 the coach is fired (`season`), otherwise it is cancelled with a message.
- At season end trust below 15 also means firing, but only after a warning in the same season.
- A coach without a club can only search for a job and advance time (section 26).

### Board requests (`boardDeals.js`)
- At least 6 weeks between any two requests, and 19 weeks between two of the same type.
- The needed trust is 8 lower when the club is above the league goal, and 8 higher when it is 2 places or more below it.
- A request that cannot be sent (cooldown, maximum level, building in progress, season over) is not sent. A refused request counts for the cooldown, and the answer gives the reason in numbers.
- `surplus` = treasury - reserve - unused transfer budget - (wage cap - committed wages) x weeks left - max(0, (wages + staff + upkeep - sponsors) x weeks left - remaining home gates).

| Request | Trust | Result |
| --- | --- | --- |
| Transfer budget | 50 | `surplus` x (0.3 + 0.5 x trust / 100), rounded down to 1,000, at least 2,000 |
| Wage cap | 50 | +min(10% of the cap, half of `surplus` / 38), at least 50 |
| Convert between the budgets | 35 | The coach picks the new cap. More transfer budget only if it stays above the reserve |
| Training facility | 55 | The normal upgrade rules. The transfer budget shrinks to what is left above the reserve |
| Youth academy | 45 | The same |

- An approved facility also reduces an undecided cash goal by its cost.

### Coach contract
- Starts with 2 seasons, normal goal, no bonus.
- In the last season, from week 20 and with trust 45 or more, the board offers an extension. In week 30 a message says when there is no offer. Below 35 an open offer is cancelled.
- The coach asks for 1-3 seasons, a goal level (modest, normal, ambitious) and a bonus of 0-30% for the next transfer budget. The hidden limit depends on trust, goal and length, with a small random part.
- A demand up to the limit is signed at once. Above it the board answers with a counter offer. After 3 rounds only the last offer can be signed.
- At season end without an extension: with an open offer the next season button waits for a decision (sign or leave). Without an offer the stint ends (`contract`). This is not a firing.

### Stops and messages
- New stops of `המשך לאירוע הבא`: `fired` and `coach`.
- There is deliberately no `ultimatum` stop. An ultimatum can open only right after my own match, where the loop has already stopped. The home screen then shows a red banner.
- Board messages use the inbox kind `board`: budgets and goal at season opening, warning, ultimatum and its result, contract offer, end of the stint.

### Screens
- New career: a mode switch with one line of explanation, and an optional name.
- Save cards have a `בעלים` or `מאמן` tag, and `ללא מועדון` after the stint ended.
- Home (manager): a trust chip with the league goal in the header, the red ultimatum banner, a button for a contract offer, and the goals in the season summary.
- Finance (manager): a 4th sub-tab `הנהלה` with trust, goals, contract, requests and the coach card. No eighth main tab. The budget tab shows the locked budgets, sponsors are read only, and facilities have `בקש מההנהלה`.
- Finance (owner): the same 3 sub-tabs, with the coach card in the budget tab.
- The staff screen shows the staff cap and why a firing is blocked.
- A coach without a club sees the job market, and the dismissed screen became the tenure summary above it (section 26).

### Saves
- `SAVE_VERSION` stays 11. A save without `mode` (version 11, or converted from 2-10) gets `owner`, `board: null` and a profile rebuilt from the history and this season's matches. The fields are filled before validation, always with the same result. Version 12 replaced this rule (section 26).
- Fixtures `save-v11.json.gz` and `save-v11-end.json.gz` were made with commit `cd533e7`.
- `saves.js` rejects: an unknown mode, a name different from `managerName`, reputation outside 1-100, totals that do not equal the stints, an open stint that is not the last one or not at my club, an ended last stint for an owner, a board for an owner or no board for a manager, trust outside 0-100, unknown goals, log keys or requests, and broken ultimatum, contract or talk data.

### Known limits
- A firing or a contract end leads to the job market (section 26).
- A profile rebuilt from an old save has no cup and playoff matches of past seasons. Only the league record was kept.
- **The smallest club often gets no transfer money.** With `isr-10` the opening transfer budget was 0 for seeds 2, 3, 4, 7 and 11, 1,400 for seed 1 and 17,100 for seed 42 (the only seed in the plan's table). The reason is an expected yearly deficit of 24,000-70,000 in the other six. **Decided by the user (2026-12-31): the formula stays, with no minimum budget.** A deficit alone does not mean 0: the budget is 0 only when the deficit is bigger than the money above the reserve.
- Clubs expected near the bottom, like `isr-10`, have little margin. Both firings of the normal coach were there.
- Trust often reaches the maximum for a coach who beats the expectations: 21 of 55 full normal seasons ended at 100, and all 12 good ones.
- My strength, the expected place and the goals are fixed at the season opening. Buying or selling later does not change them.
- The fallback youth goal of 8 appearances can be set for a squad with one young player or none. Then the coach has to promote or sign a young player to meet it.
- The trust reasons at the start of a season still show the last matches of the season before.

### Calibration (`node tests/calibrateBoard.js <club> [normal|good|weak|loser|greedy] [seed] [manager|owner]`)
43 runs, 120 seasons (108 as manager, 12 as owner), up to 4 seasons each. 17 runs were measured with the final youth goal of 12 appearances. The other 26 were measured earlier, with 8, and were not run again (all `ita-1` normal and all `good` among them). The `isr-1` owner run of the greedy table is one extra run on top of these.

**Normal coach** (a contract end is not a firing)

| Club | Seeds | Coached seasons | Fired | Seasons with an ultimatum |
| --- | --- | --- | --- | --- |
| `isr-10` | 4 | 13 | 2 (15.4%) | 2 (15.4%) |
| `isr-5` | 2 | 8 | 0 | 0 |
| `isr-1` | 1 | 4 | 0 | 0 |
| `hun-5` | 4 | 16 | 0 | 0 |
| `ita-1` | 4 | 16 | 0 | 0 |
| **Total** | 15 | 57 | **2 (3.5%)** | **2 (3.5%)** |

- The targets (firing up to 5%, ultimatum up to 15%) hold in total. **They do not hold for `isr-10`**, on both numbers. One `isr-10` run also ended by contract.
- **Good season**: trust 100 and no firing in all 12 seasons (target 75 or more). The tool does not record contract offers.
- **Loses everything**: fired after 11, 11, 12, 12, 14 and 14 official matches, always after an ultimatum. Target 10-16: met.
- **Weak squad** (12 runs): **the target "an ultimatum in most first seasons" is not met**: 5 of 12. A crisis (ultimatum or trust under 35) came in 11 of 12, 6 were fired in the first season and all 12 by the end of the second.

**Greedy coach, lowest treasury against an owner with the same seed (1)**

| Club | Manager | Owner |
| --- | --- | --- |
| `isr-10` | 2K | -135K |
| `isr-1` | 42K | -107K |
| `hun-5` | 145K | -154K |
| `ita-1` | 663K | 860K |

- The treasury stayed above the reserve after every approved request that costs money.
- **The target "not worse than the owner" is not met for `ita-1`.** The manager's treasury is lower there, but far above zero.

**Youth goal met** (decided goals only)

| Runs | 8 appearances for each | 12 appearances for each |
| --- | --- | --- |
| All runs with this goal | 9 of 12 (75%) | 7 of 13 (54%) |
| Same club, style and seed, measured both ways | 7 of 9 (78%) | 4 of 9 (44%) |

- Guards: `balanceBoard.test.js`. Rules: `manager.test.js`, `board.test.js`, `boardFlow.test.js`.

## 26. Coach Job Market, Changing Clubs and Version 12 Saves - Status and Decisions (built 2026-12-31, on `side-branch`, round B of two, closes v1.7.0 together with sections 21-25)

This section overrides the earlier ones where they differ. `SAVE_VERSION` is 12 and the version stays 1.7.0. `CHANGELOG.md` and `src/data/changelog.js` were rewritten for the whole release. All numbers and texts of the market are in `src/data/jobs.js`, the logic in `src/world/jobs.js` and `src/world/switchClub.js`.

### Data model (v12)
| Field | Content |
| --- | --- |
| `career.clubId` | `null` exactly when the last stint has ended (`isJobless`) |
| `career.jobs` | `null` for an owner. For a manager: `{ vacancies, offers, talk, hired, calls, recap }` |
| `jobs.vacancies[]` | `{ clubId, reason: 'sacked' / 'contract', since, until, answer: null / { ok, text } }`, at most 20 |
| `jobs.offers[]` | `{ clubId, kind: 'poach' / 'rescue', since, until }`. Every offer has an open vacancy that does not close before it |
| `jobs.talk` | `null` or `{ clubId, years, goal, bonus, rounds, interest }`, at most one |
| `jobs.hired` | `{ [clubId]: date }`: when the club appointed a coach |
| `jobs.calls[]` | `{ date, kind }`: the last 10 offers |
| `jobs.recap` | Whether to show the tenure summary |
| `career.archive` | `{ [clubId]: { records, legends } }`: records of clubs I left |
| `history[]` | Adds `clubId`. `partial: true` = left mid-season (no `champions` or `scorer`, empty `awards`, `position` can be `null`). `joined: true` = arrived mid-season |
| `manager.stints[]` | Adds `since` (arrival date, or `null` = from the season opening). `end` has `cost`, the reputation change |
| `END_REASONS` | Adds `resigned` and `moved` |
| Board goal | `skip: true` = `לא נמדד`, no effect on trust or reputation |
| `career.managerName` | Removed. The name is only in `manager.name` |

Without a club: `board` and `facilities` are `null`, and youth, sponsors, finance, lineup, staff market and preparation events are empty.

### Resignation
- `כספים` -> `הנהלה` -> `התפטרות`, with a confirmation window. It ends at once. Reputation: -2 only under an active ultimatum, otherwise 0 (firing -6, a move or a contract end 0).

### Vacancies (manager only, drawn from their own seed: seed, year, date)
- **In season** (up to week 30): a club that has played 6 matches and is 2 places or more below its prestige rank sacks with a weekly chance of `0.018 x (gap - 1)`, only while fewer than 6 vacancies are open. The vacancy stays open 3-5 weeks.
- **Season end**: sackings by the gap (2 or more: `0.12 x gap`, at most 70%) and expiring contracts (3%). Between 5 and 12 vacancies, at least 2 of them in the bottom third by prestige. Open until week 2-3 of the next season.
- A club whose vacancy closed does not open a new one for 19 weeks.

### Chance and answers
- Required: `startReputation(prestige)`, minus 1 for each week the vacancy has been open, at most 5.
- Score: reputation + 2 for each trophy of the last two stints (up to 6) + 2 if I coached in that league.
- Chance: `0.5 + (score - required) / 12`, limited to 3%-97%. `גבוה` from 70%, `בינוני` from 35%, otherwise `נמוך`. A personal offer is 100%.
- A club I left less than 364 days ago is barred: not in the list, not in offers and not in the safety net.
- Only a jobless coach applies. The answer is immediate and fixed for the vacancy (seed, club, opening date), so loading again does not change it.
- A rejection gives the reason in numbers and closes the vacancy for me. An acceptance opens talks. While talks are open there is no application to another club.

### Negotiation
- The same logic as the contract extension (`boardDeals.js`): 1-3 seasons, goal level and a 0-30% bonus, up to 3 rounds. Instead of trust there is interest: `60 + 3 x (score - required)`, limited to 35-90, and at least 60 for a safety net offer.
- Signing runs `switchClub` at once. Giving up (`JOB_DROP`) a vacancy that accepted me closes it for me.
- Before signing, `previewJob` runs the real move without saving it and shows treasury, transfer budget, wage cap and goals. After the season end the numbers are an estimate and there are no goals yet.

### Safety net
- A coach jobless for 21 days or more, with no offer, no talks and no unanswered high-chance vacancy, gets an offer. It is valid for 21 days.
- The club is drawn from the 2 smallest clubs of each league for which my score is enough. If there are none, from the 4 smallest clubs in the world.

### Offers to an employed coach
- Conditions: trust 65 or more, no ultimatum, no open offer or talks, not behind the league goal (or a trophy in this stint), in weeks 15-20, from week 28 or after the season end.
- Up to 2 a season, at least 42 days apart. Weekly chance 8.5%, and 30% after the season end.
- The club's prestige is 3 to 20 higher, and my score is at most 2 below the required one. First a club with an open vacancy, otherwise one that is below its prestige rank.
- Valid 2-3 weeks, after the season until week 1 of the next one. Turning it down: trust +2 (`נאמנות למועדון`).

### Time without a club
- `המשך לשבוע הבא` moves a full week. Leagues, cups, Europe, training, free agents, contract renewals, loans and the season rollover go on. There are no matches of mine, finances or board.
- `המשך לאירוע הבא` stops on a new offer (`job`), a new vacancy with a medium chance or better (`vacancy`) and the season end. Then `המשך לעונה הבאה` appears.
- Allowed actions: `JOB_APPLY`, `JOB_TALK`, `JOB_NEGOTIATE`, `JOB_DROP`, `JOBS_RECAP`, advancing time and reading the inbox.

### Changing clubs (`src/world/switchClub.js`)
`switchClub = joinClub(leaveClub(...))`, pure functions. An employed coach is first closed with `moved`. A fired coach, or one whose contract ended, leaves (`leaveClub`) at the end of that day.

**Old club**
- Preparation events that have not started are cancelled and the money returns to its treasury. Records and legends go to `archive`.
- An unfinished season with at least one official match of mine is written to the history as `partial`, with the trophies already won.
- Youth aged 16 or more with a senior contract move up when there is room (up to 19, within the foreign cap). The other youth are not kept. A short squad is completed to 17 with young local players. A captain is appointed if missing.
- Players on loan keep `player.loan` and return at the season end. Pending deals stay. The rest of the market, scouting jobs, tactics and training are reset. The shortlist and reports stay mine.
- At the rollover, players above 17 in a club I coached go to the free agents instead of being deleted.

**New club**
- Records kept in `archive` come back. The club's current staff, a new staff market, facilities by prestige, an open captain choice and an automatic lineup.
- Treasury: the real one, and at least a reserve of 4 weeks of costs.
- Youth by prestige and academy. Mid-season the youth league rounds already due are played. In the break `עד 18` has no graduates (up to age 17).
- Sponsors: in preseason they are signed automatically. Later there are `legacySponsors` contracts to the season end, with no floor and no back pay.
- Board: trust 62, no ultimatum, and the count of 6 matches starts again.

**Mid-season goals** (after an official match of the club)
- **League**: not harder than the projected place justifies (points + expectation for the remaining matches), then moved by the goal level of the contract. In the playoff: the stage after the current series, and if there is none, `לא נמדד`.
- **Cup or Champions League**: two rounds ahead of the next match, up to the final. With no match, `לא נמדד`.
- **Extra**: the youth goal is scaled by the league matches left (at least 3). If no goal fits, `לא נמדד`.
- Reputation for the final position is given by the share of league rounds I coached. A trophy counts only if the final was played after I arrived. The season's club records count only from my arrival.

**Signing in the break** (after the season end, before `NEXT_SEASON`)
- `joinClub` does not open a season: no sponsors, transfer budget or goals, only a wage cap. The terms are kept in `contract.next`, and `openSeason` sets everything once.
- The home screen shows `הצטרפת ל...`, and the history has no entry of the new club for that season.

### Screens
- **`JobMarketScreen`** replaces all management screens without a club: reputation, weeks without a club, time buttons, `סיכום הקדנציה`, back to the menu, and the vacancy list (offers first, then by chance, rejected last).
- **`JobSheet`**: club facts, budget, `יעדים` and `טבלה` tabs, apply, decline and talks (`ContractTalk` from `CoachContractSheet`). Also used for the offer on the home screen.
- **`TenureRecap`** (`DismissedScreen.jsx`): the summary of the stint.
- **Home**: a card for each job offer, and the trophy counter is the coach's. **`הנהלה`**: a `התפטרות` button.
- **History**: a `קריירה` view (`CareerView`, the default for a manager). `ארון תארים` can be filtered by club after 2 clubs in the history. `שיאים` picks a club, with `מאז שהגעת`. League records count only seasons in the same league.
- **Start**: a jobless save shows `ללא מועדון` and the last club.
- After a move or a resignation `App.jsx` resets the sub-tabs and the open report. Without a club the market always opens, also when `wpm-last` points to another screen.

### Saves
- `toV12` in `migrate.js`: fills `mode`, `manager` and `board` when missing (`withMode` is gone from `saves.js`), adds `stints[].since = null` and `end.cost` (0 for a contract end, -6 for a firing), `history[].clubId`, an empty `archive` and `jobs`, and removes `managerName`. Versions 2-11 go through the same chain.
- A manager save gets a message about the job market. A coach fired before it leaves the club in the conversion (with no summary window) and opens in the market.
- `saves.js` checks `jobs` and `archive`, and without a club requires everything that belongs to my club to be empty.
- Fixtures `save-v11-manager`, `save-v11-fired` and `save-v11-fired-end` were made with commit `108e17b`.

### Build
- `vite.config.js` splits the bundle with `build.rolldownOptions.output.codeSplitting.groups`: `vendor` (`node_modules`) and `game` (`src/world`, `engine`, `data`, `state`, `art`). The screens stay in the entry chunk `index-*.js`.
- No `React.lazy`: all three chunks load at start and are precached by the service worker, so there are no loading screens and no missing chunk offline. The chunk size warning limit is unchanged.

### Known limits
- The market exists only for a manager. An owner has no resignation, vacancies or move.
- The youth of the old club are not kept, except those who moved up to the seniors.

### Tools and tests
- `tests/jobs.test.js`: chances, answers, talks, expiry and vacancies.
- `tests/switchClub.test.js`: a move at every season stage, and conservation.
- `tests/migrateV12.test.js`: every fixture from v2 to v11 converted to v12.
- `tests/coachCareer.test.js`: the full career flow, including about 6 seasons.
- Calibration: `node tests/calibrateJobs.js <market|fired|poach> ...`.
