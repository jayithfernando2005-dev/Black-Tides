// AI note: written with help from Claude (Anthropic), as allowed for this assignment.
// helpers.js - shared set-up for the automated tests (run them with: npm test).
// Each test file starts the real game server on a spare port, with:
//   - a throwaway database in memory (the real blacktides.db is never touched),
//   - a pretend Fish API, weather service and trivia service, so no internet is needed
//     and the tests always know the right answers.
const http = require("node:http");

// The answers the pretend Fish API gives. Tests can change them.
const fish = { count: 7, chests: 2, calls: 0 };
const weather = { code: 95, wind: 41, temperature: 28, calls: 0 };
// The pretend Open Trivia DB: always the same question, text encoded like the real one (url3986).
const trivia = { calls: 0, code: 0 };
const enc = (text) => encodeURIComponent(text);
// The pretend GitHub: the code "good-code" is accepted and belongs to this GitHub user.
const github = { id: 4242, login: "sea-dog", lastBody: null };

function listen(server) {
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(server.address().port)));
}

// Starts the pretend services and the game. Returns { base, close }.
async function startGame() {
  const pretend = http.createServer((req, res) => {
    res.setHeader("Content-Type", "application/json");
    if (req.url.startsWith("/gh/login/oauth/access_token")) {
      let body = "";
      req.on("data", (chunk) => { body += chunk; });
      req.on("end", () => {
        github.lastBody = JSON.parse(body);
        const ok = github.lastBody.code === "good-code" && github.lastBody.client_secret === "test-secret";
        res.end(JSON.stringify(ok ? { access_token: "pretend-token", token_type: "bearer" } : { error: "bad_verification_code" }));
      });
      return;
    }
    if (req.url.startsWith("/ghapi/user")) {
      const ok = req.headers.authorization === "Bearer pretend-token";
      res.statusCode = ok ? 200 : 401;
      res.end(JSON.stringify(ok ? { id: github.id, login: github.login, avatar_url: "http://127.0.0.1:" + req.socket.localPort + "/gh-avatar.png?v=4" } : { message: "Bad credentials" }));
      return;
    }
    if (req.url.startsWith("/gh-avatar.png")) {
      res.setHeader("Content-Type", "image/png");
      res.end(Buffer.from("89504e470d0a1a0a", "hex"));
      return;
    }
    if (req.url.startsWith("/trivia/api_token.php")) {
      res.end(JSON.stringify({ response_code: 0, token: "pretend-token" }));
    } else if (req.url.startsWith("/trivia/api.php")) {
      trivia.calls += 1;
      const item = { category: enc("Geography"), difficulty: enc("easy"), question: enc("Which \"sea\" is the saltiest?"),
        correct_answer: enc("Dead Sea"), incorrect_answers: [enc("Red Sea"), enc("Black Sea"), enc("North Sea")] };
      res.end(JSON.stringify({ response_code: trivia.code, results: trivia.code === 0 ? Array(10).fill(item) : [] }));
    } else if (req.url.startsWith("/fish")) {
      fish.calls += 1;
      res.end(JSON.stringify({ question: "https://example.com/puzzle" + fish.calls + ".png", fish: String(fish.count), chest: String(fish.chests) }));
    } else {
      weather.calls += 1;
      res.end(JSON.stringify({ current: { temperature_2m: weather.temperature, weather_code: weather.code, wind_speed_10m: weather.wind, is_day: 1 } }));
    }
  });
  const pretendPort = await listen(pretend);

  // These must be set before the game's files are loaded.
  process.env.BLACKTIDES_DB = ":memory:";
  process.env.LOG_REQUESTS = "0";                 // keep the test output clean
  process.env.FISH_API_URL = "http://127.0.0.1:" + pretendPort + "/fish";
  process.env.WEATHER_API_URL = "http://127.0.0.1:" + pretendPort + "/weather";
  process.env.TRIVIA_API_URL = "http://127.0.0.1:" + pretendPort + "/trivia/api.php";
  process.env.TRIVIA_GAP_MS = "0";
  process.env.GITHUB_OAUTH_URL = "http://127.0.0.1:" + pretendPort + "/gh";
  process.env.GITHUB_API_URL = "http://127.0.0.1:" + pretendPort + "/ghapi";
  process.env.GITHUB_CLIENT_ID = "test-client";
  process.env.GITHUB_CLIENT_SECRET = "test-secret";                // no 5-second wait between pretend calls

  const app = require("../server/app");
  const server = http.createServer(app);
  const port = await listen(server);
  return {
    base: "http://127.0.0.1:" + port,
    close() {
      server.closeAllConnections();
      server.close();
      pretend.close();
    }
  };
}

// A pretend browser for one captain: it remembers the login cookie between requests.
class Captain {
  constructor(base) {
    this.base = base;
    this.cookie = "";
  }

  async request(method, path, body) {
    const response = await fetch(this.base + path, {
      method: method,
      headers: { "Content-Type": "application/json", Cookie: this.cookie },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    const setCookie = response.headers.get("set-cookie");
    if (setCookie) this.cookie = setCookie.split(";")[0];
    let data = null;
    try { data = await response.json(); } catch (error) { data = null; }
    return { status: response.status, body: data };
  }

  get(path) { return this.request("GET", path); }

  // A GET that does not follow redirects: { status, location } (for the GitHub sign-in steps).
  async visit(path) {
    const response = await fetch(this.base + path, { headers: { Cookie: this.cookie }, redirect: "manual" });
    const setCookie = response.headers.get("set-cookie");
    if (setCookie) this.cookie = setCookie.split(";")[0];
    return { status: response.status, location: response.headers.get("location") || "" };
  }
  post(path, body = {}) { return this.request("POST", path, body); }

  async register(username, password = "seacaptain1") {
    return this.post("/api/register", { username: username, password: password });
  }
}

let counter = 0;
// A fresh, unique captain name for each test.
function newName(prefix = "cap") {
  counter += 1;
  return (prefix + counter + "_" + Math.floor(Math.random() * 1000)).slice(0, 20);
}

module.exports = { startGame, Captain, newName, fish, weather, trivia, github };
