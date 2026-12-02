// AI note: written with help from Claude (Anthropic), as allowed for this assignment.
// githubAuth.test.js - "Sign in with GitHub" (OAuth 2.0), against a pretend GitHub.
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { startGame, Captain, github } = require("./helpers");

let game;
before(async () => { game = await startGame(); });
after(() => game.close());

// Steps 1 and 2: start the sign-in and read the state GitHub would send back.
async function startSignIn(captain, query = "") {
  const go = await captain.visit("/api/auth/github" + query);
  assert.equal(go.status, 302);
  const url = new URL(go.location);
  return url;
}

test("the sign-in starts with a random state and our client id", async () => {
  const captain = new Captain(game.base);
  const url = await startSignIn(captain);
  assert.equal(url.pathname, "/gh/login/oauth/authorize");
  assert.equal(url.searchParams.get("client_id"), "test-client");
  assert.match(url.searchParams.get("state"), /^[0-9a-f]{32}$/);
  assert.ok(url.searchParams.get("redirect_uri").endsWith("/api/auth/github/callback"));
  assert.ok(!url.toString().includes("test-secret"));            // the secret never goes to the browser
});

test("a good code creates a captain and logs them in", async () => {
  github.id = 1001;
  github.login = "sea-dog";
  const captain = new Captain(game.base);
  const state = (await startSignIn(captain)).searchParams.get("state");
  const back = await captain.visit("/api/auth/github/callback?code=good-code&state=" + state);
  assert.equal(back.status, 302);
  assert.equal(back.location, "/#/menu");
  const me = (await captain.get("/api/me")).body;
  assert.equal(me.username, "sea_dog");                         // "-" is not allowed in names
  assert.equal(me.github, "sea-dog");
  const page = (await captain.get("/api/captains/sea_dog")).body;
  assert.equal(page.avatar, "custom");                          // the GitHub picture became the portrait
});

test("signing in again finds the same captain", async () => {
  github.id = 1001;
  const captain = new Captain(game.base);
  const state = (await startSignIn(captain)).searchParams.get("state");
  await captain.visit("/api/auth/github/callback?code=good-code&state=" + state);
  assert.equal((await captain.get("/api/me")).body.username, "sea_dog");
});

test("a wrong or reused state is refused (CSRF protection)", async () => {
  const captain = new Captain(game.base);
  const state = (await startSignIn(captain)).searchParams.get("state");
  const forged = await captain.visit("/api/auth/github/callback?code=good-code&state=" + "0".repeat(32));
  assert.equal(forged.location, "/?github=state#/login");
  // the real state was thrown away by the failed try, so it cannot be used afterwards either
  const reused = await captain.visit("/api/auth/github/callback?code=good-code&state=" + state);
  assert.equal(reused.location, "/?github=state#/login");
  assert.equal((await captain.get("/api/me")).body.username, null);
});

test("a bad code is refused", async () => {
  const captain = new Captain(game.base);
  const state = (await startSignIn(captain)).searchParams.get("state");
  const back = await captain.visit("/api/auth/github/callback?code=stolen-code&state=" + state);
  assert.equal(back.location, "/?github=token#/login");
  assert.equal((await captain.get("/api/me")).body.username, null);
});

test("a GitHub login never takes over a password captain with the same name", async () => {
  const owner = new Captain(game.base);
  await owner.register("harbour_cat", "rightpassword1");
  github.id = 2002;
  github.login = "harbour-cat";
  const stranger = new Captain(game.base);
  const state = (await startSignIn(stranger)).searchParams.get("state");
  await stranger.visit("/api/auth/github/callback?code=good-code&state=" + state);
  assert.equal((await stranger.get("/api/me")).body.username, "harbour_cat2");   // a new captain of its own
});

test("a GitHub-only captain cannot be logged into with a password", async () => {
  const guess = await new Captain(game.base).post("/api/login", { username: "sea_dog", password: "" });
  assert.equal(guess.status, 401);
  const guess2 = await new Captain(game.base).post("/api/login", { username: "sea_dog", password: "anything123" });
  assert.equal(guess2.status, 401);
});

test("without keys the button is hidden and the route refuses", async () => {
  const id = process.env.GITHUB_CLIENT_ID;
  delete process.env.GITHUB_CLIENT_ID;
  const captain = new Captain(game.base);
  assert.equal((await captain.get("/api/auth/github/status")).body.enabled, false);
  assert.equal((await captain.visit("/api/auth/github")).location, "/?github=off#/login");
  process.env.GITHUB_CLIENT_ID = id;
  assert.equal((await captain.get("/api/auth/github/status")).body.enabled, true);
});
