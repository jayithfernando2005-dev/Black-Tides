// AI note: written with help from Claude (Anthropic), as allowed for this assignment.
// stars.js - stage stars. Each won campaign stage earns 1 to 3 stars:
//   star 1 - win the stage
//   star 2 - finish with at least half of your hull left
//   star 3 - a perfect sonar: at least one reload, and no wrong fish count during the stage
// The sonar star is counted on the server (puzzleRoutes.js writes into the stage run in the
// session), so the browser cannot claim it. Only the best result per stage is kept.
const db = require("./db");

const HULL_FOR_STAR = 0.5;
const STAR_RULES = ["Win the stage", "Finish with at least half your hull", "Perfect sonar: reload at least once with no wrong count"];

// Which of the three stars this win earned: [true, true/false, true/false].
function starsEarned(run, hullRatio) {
  return [
    true,
    hullRatio >= HULL_FOR_STAR,
    (run.sonarSolved || 0) >= 1 && (run.sonarWrong || 0) === 0
  ];
}

// { 1: 3, 2: 1, ... } - the best stars on each stage, for a captain or a guest.
function starsMap(req) {
  if (!req.session.userId) {
    return { ...(req.session.guestStars || {}) };
  }
  const map = {};
  for (const row of db.prepare("SELECT stage, stars FROM stage_stars WHERE user_id = ?").all(req.session.userId)) {
    map[row.stage] = row.stars;
  }
  return map;
}

function totalOf(map) {
  return Object.values(map).reduce((sum, value) => sum + value, 0);
}

function totalStarsFor(userId) {
  return db.prepare("SELECT COALESCE(SUM(stars), 0) AS total FROM stage_stars WHERE user_id = ?").get(userId).total;
}

// Keeps the better of the old and the new result. Returns the best stars for that stage.
function recordStars(req, stage, stars) {
  if (!req.session.userId) {
    const guest = req.session.guestStars || {};
    guest[stage] = Math.max(guest[stage] || 0, stars);
    req.session.guestStars = guest;
    return guest[stage];
  }
  db.prepare(`
    INSERT INTO stage_stars (user_id, stage, stars) VALUES (?, ?, ?)
    ON CONFLICT (user_id, stage) DO UPDATE SET stars = MAX(stars, excluded.stars)
  `).run(req.session.userId, stage, stars);
  return db.prepare("SELECT stars FROM stage_stars WHERE user_id = ? AND stage = ?").get(req.session.userId, stage).stars;
}

module.exports = { STAR_RULES, HULL_FOR_STAR, starsEarned, starsMap, totalOf, totalStarsFor, recordStars };
