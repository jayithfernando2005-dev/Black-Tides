// AI note: written with help from Claude (Anthropic), as allowed for this assignment.
// githubAuth.js - "Sign in with GitHub", using the OAuth 2.0 authorization code flow.
// This is a second way to establish a captain's identity, next to username + password:
// here we never see or store a password at all - GitHub checks who the player is.
//
//   1. GET /api/auth/github           we make a random "state", keep it in the session and
//                                      send the browser to GitHub's authorize page
//   2. the player approves on GitHub   GitHub sends the browser back to step 3 with a one-time code
//   3. GET /api/auth/github/callback  we check the state (stops forged logins, CSRF), swap the
//                                      code for an access token (server to server, with our secret),
//                                      ask GitHub's API who the player is, then find or create the
//                                      captain and start the SAME kind of session as a normal login
//
// The client secret is only ever read from an environment variable (.env), never written in
// the code or sent to the browser. We ask for no scopes: only the public profile is needed.
const crypto = require("node:crypto");
const express = require("express");
const db = require("./db");
const { startSession, USERNAME_RULE } = require("./authRoutes");
const { publish } = require("./liveEvents");

const STATE_MAX_AGE = 10 * 60 * 1000;      // the player has 10 minutes to approve on GitHub
const AVATAR_MAX_BYTES = 300 * 1024;

// Addresses can be changed so the automated tests can use a pretend GitHub.
const githubSite = () => process.env.GITHUB_OAUTH_URL || "https://github.com";
const githubApi = () => process.env.GITHUB_API_URL || "https://api.github.com";
const clientId = () => process.env.GITHUB_CLIENT_ID || "";
const clientSecret = () => process.env.GITHUB_CLIENT_SECRET || "";

function enabled() {
  return Boolean(clientId() && clientSecret());
}

// Where GitHub sends the player back to: this server's own address.
function callbackUrl(req) {
  return process.env.GITHUB_CALLBACK_URL || req.protocol + "://" + req.get("host") + "/api/auth/github/callback";
}

// Back to the game's login screen with a short reason the page can show.
function fail(res, reason) {
  res.redirect("/?github=" + encodeURIComponent(reason) + "#/login");
}

// A valid Black Tides username made from a GitHub login ("sea-dog" -> "sea_dog"),
// with a number added if that name is already taken by another captain.
function freeUsername(login) {
  let base = String(login).replace(/[^A-Za-z0-9_]/g, "_").slice(0, 17);
  while (base.length < 3) base += "_";
  const taken = (name) => db.prepare("SELECT 1 FROM users WHERE username = ?").get(name);
  let name = base;
  for (let n = 2; taken(name); n++) name = base + n;
  return USERNAME_RULE.test(name) ? name : "captain_" + crypto.randomBytes(3).toString("hex");
}

// Uses the GitHub picture as the new captain's portrait (skipped quietly if it fails).
async function saveGithubPortrait(userId, avatarUrl) {
  try {
    const url = new URL(avatarUrl);
    url.searchParams.set("s", "128");                            // a small square picture
    const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
    const type = response.headers.get("content-type") || "";
    if (!response.ok || !/^image\/(png|jpeg|gif|webp)/.test(type)) return;
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.length > AVATAR_MAX_BYTES) return;
    db.prepare("UPDATE users SET avatar = 'custom', avatar_image = ?, avatar_type = ?, avatar_updated = ? WHERE id = ?")
      .run(bytes, type.split(";")[0], Date.now(), userId);
  } catch (error) {
    // no portrait is fine: one is drawn from the captain's name instead
  }
}

const router = express.Router();

// GET /api/auth/github/status - should the login page show the GitHub button?
router.get("/auth/github/status", (req, res) => {
  res.json({ enabled: enabled() });
});

// Step 1: off to GitHub.
router.get("/auth/github", (req, res) => {
  if (!enabled()) return fail(res, "off");
  const state = crypto.randomBytes(16).toString("hex");
  req.session.oauth = { state: state, started: Date.now(), remember: req.query.remember === "1" };
  const url = new URL(githubSite() + "/login/oauth/authorize");
  url.searchParams.set("client_id", clientId());
  url.searchParams.set("redirect_uri", callbackUrl(req));
  url.searchParams.set("state", state);
  url.searchParams.set("allow_signup", "true");
  res.redirect(url.toString());
});

// Step 3: GitHub sent the player back.
router.get("/auth/github/callback", async (req, res) => {
  const saved = req.session.oauth;
  delete req.session.oauth;                                      // each state can be used only once
  if (req.query.error) return fail(res, "cancelled");            // the player pressed Cancel on GitHub
  const stateOk = saved && typeof req.query.state === "string" && req.query.state.length === saved.state.length &&
    crypto.timingSafeEqual(Buffer.from(req.query.state), Buffer.from(saved.state)) &&
    Date.now() - saved.started < STATE_MAX_AGE;
  if (!stateOk || !req.query.code) return fail(res, "state");

  let profile;
  try {
    // Swap the one-time code for an access token. This call carries our secret, so it
    // happens here on the server, never in the browser.
    const tokenReply = await fetch(githubSite() + "/login/oauth/access_token", {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({ client_id: clientId(), client_secret: clientSecret(), code: String(req.query.code), redirect_uri: callbackUrl(req) }),
      signal: AbortSignal.timeout(8000)
    }).then((r) => r.json());
    if (!tokenReply.access_token) return fail(res, "token");

    // Ask GitHub who this is. The token is used once and then forgotten (never stored).
    const userReply = await fetch(githubApi() + "/user", {
      headers: { Authorization: "Bearer " + tokenReply.access_token, Accept: "application/vnd.github+json", "User-Agent": "Black-Tides-game" },
      signal: AbortSignal.timeout(8000)
    });
    if (!userReply.ok) return fail(res, "profile");
    profile = await userReply.json();
    if (!profile || !profile.id || !profile.login) return fail(res, "profile");
  } catch (error) {
    console.error("GitHub sign-in:", error.message);
    return fail(res, "unreachable");
  }

  // The GitHub id never changes (a login name can), so captains are matched by id only.
  // We never join a GitHub account to an existing captain just because the names match:
  // that would let someone take over another player's captain.
  const githubId = String(profile.id);
  let user = db.prepare("SELECT * FROM users WHERE github_id = ?").get(githubId);
  let isNew = false;
  if (!user) {
    const username = freeUsername(profile.login);
    // password_hash is empty: no password can ever match it, so this captain signs in with GitHub only.
    const result = db.prepare("INSERT INTO users (username, password_hash, salt, created_at, github_id, github_login) VALUES (?, '', '', ?, ?, ?)")
      .run(username, new Date().toISOString(), githubId, String(profile.login));
    user = db.prepare("SELECT * FROM users WHERE id = ?").get(Number(result.lastInsertRowid));
    isNew = true;
    if (profile.avatar_url) await saveGithubPortrait(user.id, profile.avatar_url);
  } else if (user.github_login !== profile.login) {
    db.prepare("UPDATE users SET github_login = ? WHERE id = ?").run(String(profile.login), user.id);
  }

  await startSession(req, user, saved.remember === true);         // the same secure session as a password login
  if (isNew) publish("captain:joined", { username: user.username });
  res.redirect("/#/menu");
});

module.exports = router;
