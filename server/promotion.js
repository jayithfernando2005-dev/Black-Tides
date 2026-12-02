// AI note: written with help from Claude (Anthropic), as allowed for this assignment.
// promotion.js - spots when a captain has been promoted to a new rank.
//
// XP can grow in many places (a battle, a stage, a sonar puzzle, the daily challenge, the
// riddle). Instead of adding the same check to every route, this middleware wraps res.json
// for POST requests: after ANY route answers a logged-in captain, it compares their rank now
// with the rank they were last told about (users.rank_level). If it went up, the reply gets
// a "promotion" field, and live sea news tells every other captain.
//
// The browser's api.js sees "promotion" in any reply and emits a "rank:up" event, so the
// promotion scene appears without any route or screen knowing about it.
const db = require("./db");
const { rankOf } = require("./ranks");
const { publish } = require("./liveEvents");
const { unlocksAtLevels } = require("./unlocks");

// Returns null, or { title, level, unlocks: [{ type, key }] } when the rank went up.
function checkPromotion(userId, username) {
  const row = db.prepare("SELECT rank_level FROM users WHERE id = ?").get(userId);
  if (!row) return null;
  const rank = rankOf(userId);
  if (row.rank_level === null || rank.level < row.rank_level) {
    // first check for an older account, or XP went down (an admin reset): no ceremony
    db.prepare("UPDATE users SET rank_level = ? WHERE id = ?").run(rank.level, userId);
    return null;
  }
  if (rank.level === row.rank_level) return null;

  db.prepare("UPDATE users SET rank_level = ? WHERE id = ?").run(rank.level, userId);
  publish("rank:up", { username: username, title: rank.title, level: rank.level });
  return { title: rank.title, level: rank.level, unlocks: unlocksAtLevels(row.rank_level, rank.level) };
}

// Middleware: adds "promotion" to successful JSON replies to POST requests.
function promotionCheck(req, res, next) {
  if (req.method !== "POST") return next();
  const sendJson = res.json.bind(res);
  res.json = (body) => {
    const ok = res.statusCode < 400 && body && typeof body === "object" && !Array.isArray(body);
    if (ok && req.session && req.session.userId) {
      try {
        const promotion = checkPromotion(req.session.userId, req.session.username);
        if (promotion) body = { ...body, promotion: promotion };
      } catch (error) {
        console.error(error);              // a promotion check must never break the real reply
      }
    }
    return sendJson(body);
  };
  next();
}

module.exports = { checkPromotion, promotionCheck };
