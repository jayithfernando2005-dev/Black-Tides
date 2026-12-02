**Module:** CIS045-3 Distributed Service Architectures (AY 26/27)  
**University:** University of Bedfordshire  
**Student Name:** Mihindukulasuriya Jayith Fernando (2622970)

# References

Everything in Black Tides that came from outside this project: web services, libraries,
documentation, music, fonts and pictures.

**How the work was done.** I designed the game and decided every feature. For each change, I
described i drafted most of the code for those with my logics. I reviewed it, installed it, tested it on my own machine, and fixed when
something was wrong.

**Conceptual Learning & Logic Enhancement:**  "In addtion to my lecture notes and official documentation, I also used AI tools as a simple study aid to understand the concepts in better and explore ideas to improve my game Black Tides."

**What I did:**
- the game concept, the story, and the plan for the four themes
- choosing the external web services and the gamification features
- testing every feature in the browser, and reporting bugs with screenshots
- choosing and preparing the pictures and music
- setting up git and GitHub, the GitHub OAuth app, and the `.env` secrets
- studying the code so that I can explain every part of it in the viva
- 67 automated tests (`npm test`), including tests for security rules such as hidden answers,
  locked stages, admin-only routes and forged GitHub sign-ins
- manual testing of every screen in Chrome
- reading each file and asking for explanations of anything I did not understand

## Web services (APIs)

| Service | Used for | Where in the code | Link |
|---|---|---|---|
| Fish Game API (University of Bedfordshire) | The sonar puzzle for every cannon reload, and the Daily Challenge | `server/fishApi.js` | https://marcconrad.com/uob/fish/api.php |
| Open-Meteo Forecast API | Real weather for the Endless voyage | `server/weather.js` | https://open-meteo.com |
| Open Trivia Database | The daily Captain's Riddle | `server/triviaApi.js` | https://opentdb.com/api_config.php |
| GitHub OAuth and REST API | Sign in with GitHub | `server/githubAuth.js` | https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps |

## Libraries and platform

| Library | Used for | Link |
|---|---|---|
| Node.js (22.13 or newer) | Runs the server; built-in `node:sqlite`, `node:crypto` (scrypt, HMAC), `node:test` and `fetch` | https://nodejs.org |
| Express 5 | The web server and routes | https://expressjs.com |
| express-session | Login sessions with a signed cookie | https://github.com/expressjs/session |

## Documentation the code is based on

- MDN Web Docs: Canvas API, Fullscreen API, Server-Sent Events (`EventSource`), `EventTarget`,
  Web Audio API, cookies and `SameSite`: https://developer.mozilla.org
- Node.js documentation: `node:sqlite`, `crypto.scrypt`, `crypto.timingSafeEqual`, `node:test`:
  https://nodejs.org/docs
- GitHub, "Authorizing OAuth apps": https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps
- Open Trivia DB, API documentation (session tokens, encodings, response codes):
  https://opentdb.com/api_config.php
- Open-Meteo, weather codes (WMO): https://open-meteo.com/en/docs
- OWASP Password Storage Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html

## Music

- "The Buccaneer's Haul" by Shane Ivers, https://www.silvermansound.com, licensed under
  CC BY 4.0. Used on the menus and the map (`public/audio/the-buccaneers-haul.mp3`).
- "Pirates!" by Eric Matyas, https://soundimage.org, licensed under CC BY 4.0. Used in battle
  (`public/audio/pirates.mp3`).

All other sounds (cannons, waves, gulls, thunder, the kraken) are made in code with the
Web Audio API (`public/js/sound.js`, `public/js/stageSounds.js`).

## Fonts

From Google Fonts (SIL Open Font License): Cinzel, Barlow, Staatliches, Share Tech Mono,
IM Fell English and Lilita One. https://fonts.google.com

## Pictures

The paintings and icons are in `public/img/` (backgrounds, story pages, ships, map icons,
Shipyard and achievement art).


The battle animations, waves, rain, lightning and effects on top of the pictures are drawn
in code on the canvas (`public/js/battleBg.js`, `mapScene.js`, `liveScene.js`, `renderer.js`).
