# Black Tides

A 2D naval shooter for **CIS045-3 Distributed Service Architectures (Assignment 1)**.
You command a ship against raider fleets across nine campaign stages. When your cannons run
out, you pull the sonar lever: the game fetches a live puzzle from the **Fish Game API**, and
counting the fish correctly reloads your guns.

Around that core there is a full progression system: ranks, unlocks, stage stars, daily
quests, a Daily Challenge, a daily trivia riddle, a weekly tournament, rivals and live news.

- References, credits: [REFERENCES.md](REFERENCES.md)

---

## 1. How to run

1. Install **Node.js 22.13 or newer** (LTS from https://nodejs.org).
2. Open this folder in VS Code and open a terminal (**Terminal → New Terminal**).
3. Install the packages (only once):

       npm install

4. Optional, for **Sign in with GitHub**: copy `.env.example` to `.env` and fill it in
   (see [section 7](#7-setting-up-sign-in-with-github)). Without it, everything else works
   and the GitHub button is simply hidden.
5. Start the server:

       npm start

6. Open http://localhost:3000 in Chrome.

Good to know:
- The warning "SQLite is an experimental feature" is normal: Node's built-in SQLite is still new.
- `blacktides.db` (the database) is created by itself the first time the server runs.
- The terminal prints one line for each request the game makes (time, address, status,
  milliseconds, captain). To turn it off: `$env:LOG_REQUESTS="0"; npm start` (PowerShell).
- To make a captain an admin: `npm run make-admin -- <username>` (add `remove` to undo).

## 2. How to play

| Action | Keys |
|---|---|
| Steer | W A S D or the arrow keys |
| Aim and fire | Move the mouse, click |
| Sonar reload | R (or pull the lever) |
| Special shots | 1–4, or Q to cycle |
| Pause | P or Esc |
| Full screen | F |

On phones and tablets, a joystick steers and a finger on the sea aims and fires.

**The sonar.** Count the fish in the picture to reload. Counting the treasure chests right
too pays gold and loads a broadside. A wrong count jams the sonar for a moment.

**Ways to play:**
- **Naval Campaign:** nine stages, each with a goal and a twist (fog, storms, flagships, the
  kraken). Winning unlocks the next stage. Each win earns 1–3 stars.
- **Endless voyage:** waves until you sink, in the real weather of a chosen city.
- **Daily Challenge:** the same sonar picture for every captain, timed on the server.
- **Captain's Riddle:** one trivia question a day, with a streak bonus.

## 3. How it works

```
Browser (public/)                Our server (server/)                  Outside services
-----------------                --------------------                  ----------------
screens, canvas game,   JSON     Express routes, one file      HTTP    Fish Game API
event bus (events.js)  <----->   per feature; sessions;       <----->  Open-Meteo
api.js = every request  HTTP     anti-cheat; adapters                   Open Trivia DB
EventSource <- live news (SSE)   SQLite database (db.js)                GitHub OAuth + API
```

- **The browser shows, the server decides.** Puzzle answers, gold, XP, stars, unlocks,
  stage locks and roles are all checked on the server, so editing the page cannot cheat.
- **The browser never calls outside services.** Our server calls them through adapter files
  (`fishApi.js`, `weather.js`, `triviaApi.js`, `githubAuth.js`), so answers and secrets stay
  on the server.
- **Every request from the browser** goes through `public/js/api.js` as JSON over HTTP.

### Example: one sonar reload
1. The player presses R. `api.js` sends `GET /api/puzzle`.
2. `puzzleRoutes.js` calls `getFishPuzzle()` in `fishApi.js`, which asks the Fish API.
3. The server keeps the fish and chest counts **in the session** and sends only the picture.
4. The player answers: `POST /api/puzzle/answer`. The server checks it, updates the
   `progress` table, and replies.
5. The client's event bus fires and the cannons reload.

## 4. Project structure

```
server.js                 starts the server (and fetches the first trivia questions)
server/
  app.js                  builds the Express app: JSON, sessions, request log, files, routes
  db.js                   the SQLite database: tables, and columns added to older databases

  Accounts and identity
  authRoutes.js           register, log in, log out, "who am I", stay logged in
  githubAuth.js           Sign in with GitHub (OAuth 2.0)
  passwords.js            scrypt password hashing with a random salt
  users.js                finding and creating captains
  requireLogin.js         gatekeeper: 401 if not logged in
  requireAdmin.js         gatekeeper: 403 if not an admin (role read from the database)
  avatarRoutes.js         captain portraits
  shipRoutes.js           ship name, sail colour and flag (locked items refused)
  saveRoutes.js           export and import a signed save file (HMAC-SHA256)
  adminRoutes.js          the admin (harbour master) page

  Outside services (adapters)
  fishApi.js              the only file that talks to the Fish Game API
  weather.js              Open-Meteo, with a 10-minute cache
  triviaApi.js            Open Trivia DB, with a cache, token and backup questions

  Game rules
  puzzleRoutes.js         sonar puzzles (answers stay in the session)
  progress.js, progressRoutes.js   gold and Shipyard upgrades
  campaign.js, campaignRoutes.js   the nine stages, unlock rules, speed check
  stars.js                1–3 stars per stage
  scores.js, scoreRoutes.js        battles, profile, leaderboard
  ranks.js                XP and the eight ranks
  unlocks.js              which sails and flags each rank or star total unlocks
  promotion.js            middleware: spots a rank-up after any POST
  achievements.js         badges
  daily.js, dailyRoutes.js         the Daily Challenge
  riddleRoutes.js         the Captain's Riddle
  quests.js, questRoutes.js        daily quests
  weekly.js               the weekly tournament
  captainRoutes.js        public captain pages, search and rivals
  statsRoutes.js          statistics for the charts

  Events and logging
  liveEvents.js           live sea news: EventEmitter + Server-Sent Events (/api/live)
  requestLog.js           one terminal line per API request

public/
  index.html              every screen
  style.css               the look
  js/main.js              loads every module
  js/events.js            the client event bus (emit / on)
  js/screens.js           screens and navigation (hashchange)
  js/api.js               every request to our server; turns promotions into rank:up events
  js/game.js              the battle: game loop, waves, bosses, storms, pause
  js/renderer.js, battleArt.js, krakenArt.js   drawing the battle on the canvas
  js/input.js, touch.js   keyboard, mouse and touch
  js/sonar.js             the sonar reload panel
  js/enemies.js, shots.js, hazards.js, seaEvents.js, powerups.js, effects.js, difficulty.js
  js/campaign.js          the Campaign Map, with stars
  js/promotion.js         the promotion ceremony (listens for rank:up)
  js/riddle.js            the Captain's Riddle card
  js/githubLogin.js       the Sign in with GitHub button
  js/liveFeed.js          live news pop-ups (EventSource)
  js/shipyard.js, shipCustomise.js, shipLook.js   upgrades and ship colours (with locks)
  js/daily.js, quests.js, captainPage.js, adminPage.js, stats.js, story.js, shareCard.js
  js/battleBg.js, mapScene.js, menuScene.js, liveScene.js, splash.js   living backgrounds
  js/sound.js, stageSounds.js, music.js, uiSounds.js   sound and music
  js/settings.js, accessibility.js, fullscreen.js, saveFile.js, guestKeeper.js
scripts/make-admin.js     gives or removes the admin role
tests/                    67 automated tests (see section 8)
```

## 5. The four themes

### Software design (low coupling, high cohesion)
- One router file per feature; `app.js` only connects them.
- Adapters are the only files that know each outside service's address and format.
- Data files (`users.js`, `scores.js`, ...) are the only places that write SQL for their tables.
- `promotion.js` keeps the rank-up check in one middleware instead of five routes.
- `app.js` builds the app and `server.js` starts it, so the tests can start the same app.

### Event-driven programming
- **Browser events:** keys, mouse, touch, clicks, `hashchange`, `fullscreenchange`.
- **The game loop:** `requestAnimationFrame` reads the input state every frame.
- **Our own event bus** (`events.js`): over 40 events, such as `battle:start`,
  `screen:shown`, `battle:over` and `rank:up`. Modules react without importing each other.
- **Server events:** routes `publish()` news through Node's `EventEmitter`;
  `liveEvents.js` pushes it to every open game with Server-Sent Events.

### Interoperability
- The browser and our server talk JSON over HTTP.
- Our server talks to four outside services: Fish Game API, Open-Meteo, Open Trivia DB
  and GitHub. Each is handled in one adapter, with timeouts, error handling and, where
  needed, caching and backup data.

### Virtual identity
- Passwords: scrypt with a random salt, compared with `timingSafeEqual`.
- Sessions: signed, `httpOnly`, `SameSite=lax` cookie; a new session id after login;
  "stay logged in" for 30 days.
- Roles: read from the database on every request (401 not logged in, 403 not admin).
- Sign in with GitHub: OAuth 2.0 with a `state` check; captains matched by GitHub id.
- Signed save files (HMAC-SHA256); guests can play and keep their progress.

## 6. Features in detail

### Campaign and stars
- `GET /api/campaign` lists the stages, how far the captain has got, and their stars.
- `POST /api/campaign/start` refuses locked stages and remembers in the session which stage
  started, when, and the sonar answers given during it.
- `POST /api/campaign/complete` refuses a stage that was not started or was won impossibly
  fast (4 seconds per wave minimum), unlocks the next stage, pays the reward and works out
  the stars:
  - ★ win the stage
  - ★ finish with at least half your hull
  - ★ a perfect sonar: at least one reload and no wrong count (counted on the server)
- The best result per stage is kept in `stage_stars`.

### Ranks, unlocks and promotions
- XP comes only from saved records (`server/ranks.js`): 1 per 20 points, 5 per ship,
  50 per boss, 10 per sonar puzzle, 150 per stage, 50 per Daily Challenge, 15 per riddle,
  20 per star. Eight ranks, from Deckhand to Admiral.
- Each rank unlocks a sail colour or flag; the Kraken flag needs 18 stars
  (`server/unlocks.js`, `GET /api/unlocks`). The server refuses a locked choice (403).
- After any POST, `promotion.js` compares the captain's rank with `users.rank_level`. On a
  rank-up, the reply carries a `promotion` and live news announces it. The browser shows
  the ceremony, after the battle if one is running.

### Daily Challenge, Captain's Riddle and quests
- **Daily Challenge:** one Fish API picture a day for everyone, stored in `daily_puzzles`.
  The clock runs on the server. A wrong count adds 10 s; the right chest count takes 5 s off.
- **Captain's Riddle:** one Open Trivia DB question a day per captain (`GET /api/riddle`,
  `POST /api/riddle/answer`). The right answer stays in the session. 20 gold, plus 10 for
  each day of a streak, up to 70.
- **Daily quests:** three a day from a list of 12, claimed for gold.

### Live sea news
- `GET /api/live` is a Server-Sent Events stream. News: a new captain, a stage conquered,
  a top-10 score, a flagship sunk, a Daily Challenge solved, a rival overtaken, a promotion.
- Pop-ups can be turned off in Settings.

### Real weather
- The Endless voyage sails in the real weather of a chosen city (Colombo, Kandy, Galle,
  Jaffna, Trincomalee, Luton, London). Thunderstorm means storms every wave, rain or wind
  means storms often, fog means fog.

### Captains and the community
- Public captain pages, search, and up to 5 rivals.
- Leaderboard with an all-time view and a weekly tournament (winners are stored).
- Portraits (12 ready-made, an upload, or the GitHub picture), share cards, statistics charts.

### Admin, saves and guests
- Admins can rename, reset or remove captains. Admin accounts cannot be changed from the page.
- Save files: Settings → Save file. Signed, so edited files are refused.
- Guests can play; their progress is kept in the browser and carried into a new account.

### Look, sound and accessibility
- Living backgrounds drawn on canvas over the paintings (sea, rain, lightning, lamp light).
- Story panels before Stage 1 and after the final stage.
- Music and sounds made with the Web Audio API.
- Difficulty (Easy, Normal, Hard), colour-blind colours, bigger text, reduced motion,
  high contrast, full screen, touch controls.

## 7. Setting up Sign in with GitHub

1. On GitHub: **Settings → Developer settings → OAuth Apps → New OAuth App**.
   - Homepage URL: `http://localhost:3000`
   - Authorization callback URL: `http://localhost:3000/api/auth/github/callback`
   - Leave wildcard matching and Device Flow unticked.
2. Copy the Client ID, and generate a client secret.
3. Copy `.env.example` to `.env` and fill in `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`
   and `SESSION_SECRET` (any long random text).
4. `npm start` reads `.env` by itself (`node --env-file-if-exists=.env`).

**`.env` holds secrets and must never be committed.** It is listed in `.gitignore`.

How the sign-in works (`server/githubAuth.js`):
1. `GET /api/auth/github` makes a random `state`, keeps it in the session, and redirects
   to GitHub. No permissions are asked for.
2. GitHub sends the player back to `/api/auth/github/callback` with a one-time `code`.
3. The server checks the `state` (one use, 10 minutes), swaps the code for a token using
   the secret, asks GitHub who the player is, and forgets the token.
4. Captains are matched by GitHub's numeric id, never by name. A new one gets a username
   made from the GitHub login and the GitHub picture as portrait.
5. The session starts with the same `startSession()` as a password login.

## 8. Automated tests

```
npm test
```

67 tests with Node's built-in test runner, in `tests/`. Each test file starts the real
server on a spare port with a throwaway in-memory database and pretend versions of the
Fish API, Open-Meteo, Open Trivia DB and GitHub, so the tests need no internet and never
touch `blacktides.db`. They cover:

- accounts, password hashing, sessions, guests and admin rules
- that puzzle and riddle answers never reach the browser
- campaign anti-cheat, stars, ranks, unlocks and promotions
- the Daily Challenge, quests, the weekly tournament and statistics
- live news (SSE), weather rules and save-file signatures
- GitHub sign-in, including forged `state`, bad codes and name clashes

Environment variables the tests use: `BLACKTIDES_DB`, `FISH_API_URL`, `WEATHER_API_URL`,
`TRIVIA_API_URL`, `TRIVIA_GAP_MS`, `GITHUB_OAUTH_URL`, `GITHUB_API_URL`,
`GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `LOG_REQUESTS`.

## 9. Known limitations and future work

- Sessions are kept in memory, so restarting the server logs everyone out. A session store,
  HTTPS and `secure` cookies would be needed in production.
- No limit yet on repeated login attempts.
- GitHub sign-in: PKCE (recommended by GitHub) and linking GitHub to an existing password
  account are not done yet.
- The hull star trusts the hull value sent by the browser; the other checks are on the server.
- Possible next features: daily voyage streaks and revenge bounties on rivals.

## 10. References 

See [REFERENCES.md](REFERENCES.md) for the web services, libraries, documentation, music,
fonts and pictures used, and for how AI was used in building this project.
