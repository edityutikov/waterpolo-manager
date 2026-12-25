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

&#x20; - Attack tactic: רגיל, מסירות לסנטר, זריקות מרחוק, מתפרצות.

&#x20; - Defense tactic: אישית לוחצת, אזורית M, שמירה כפולה על הסנטר, חזרה מהירה.

&#x20; - Intensity: רגוע (שומר כושר), מאוזן, אגרסיבי (יותר חטיפות אך סיכון גבוה להרחקות).

&#x20; - Live Substitutions (swap pool player with bench player on next stoppage or on the fly).

&#x20; - Timeouts (2 per match: brief pause, small stamina/morale boost, choose next set play / 6v5 focus).



\## 4. Core Management Loop (Between Matches)

\- Dashboard (בית): Next opponent preview, league position, club finances, inbox news/messages.

\- Squad \& Tactics (סגל וטקטיקה): 7 starters + 6 bench visual pool layout, player cards with stats, condition, and form.

\- Competitions (ליגות וטבלאות): Switch between all 8 leagues to view standings, fixtures, results, and top scorers.

\- Training (אימונים): Weekly team focus (שחייה וכושר, קליעות, הגנה, מצבי 6 על 5, טקטיקה) improving player attributes over the season.

\- Transfers \& Youth (העברות ונוער): Search/filter players across all 8 leagues, submit transfer offers, sell players, and promote youth players once a season.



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
