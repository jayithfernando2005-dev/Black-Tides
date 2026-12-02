// AI note: written with help from Claude (Anthropic), as allowed for this assignment.
// unlocks.js - what a captain has earned the right to fly. Sail colours and flags are
// unlocked by rank (from XP) or by campaign stars. Rewards are only for looks, never for
// power, so the leaderboard stays fair. Everything is worked out here, on the server.
const { RANKS, rankOf } = require("./ranks");
const { totalStarsFor } = require("./stars");

// rank = the rank level (1 = Deckhand ... 8 = Admiral); stars = campaign stars needed.
const UNLOCKS = [
  { type: "sail", key: "white", rank: 1 },
  { type: "sail", key: "crimson", rank: 1 },
  { type: "flag", key: "skull", rank: 1 },
  { type: "flag", key: "swords", rank: 1 },
  { type: "flag", key: "anchor", rank: 2 },
  { type: "sail", key: "black", rank: 3 },
  { type: "flag", key: "fish", rank: 4 },
  { type: "sail", key: "royal", rank: 5 },
  { type: "flag", key: "star", rank: 6 },
  { type: "sail", key: "emerald", rank: 7 },
  { type: "sail", key: "gold", rank: 8 },
  { type: "flag", key: "kraken", stars: 18 }
];

// The words for what an item needs, e.g. "Rank: Gunner" or "18 campaign stars".
function needText(item) {
  return item.stars ? item.stars + " campaign stars" : "Rank: " + RANKS[item.rank - 1].title;
}

function isOpen(item, level, stars) {
  return item.stars ? stars >= item.stars : level >= item.rank;
}

// Every item with unlocked true/false, for the Shipyard.
function unlocksFor(userId) {
  const rank = rankOf(userId);
  const stars = totalStarsFor(userId);
  return {
    rank: rank.title,
    level: rank.level,
    stars: stars,
    items: UNLOCKS.map((item) => ({ type: item.type, key: item.key, unlocked: isOpen(item, rank.level, stars), need: needText(item) }))
  };
}

function canUse(userId, type, key) {
  const item = UNLOCKS.find((u) => u.type === type && u.key === key);
  if (!item) return false;
  return isOpen(item, rankOf(userId).level, totalStarsFor(userId));
}

// The items that open exactly at these rank levels (used by the promotion message).
function unlocksAtLevels(fromLevel, toLevel) {
  return UNLOCKS.filter((item) => item.rank && item.rank > fromLevel && item.rank <= toLevel)
    .map((item) => ({ type: item.type, key: item.key }));
}

// The items that open when the star total goes from "before" to "after".
function unlocksAtStars(before, after) {
  return UNLOCKS.filter((item) => item.stars && before < item.stars && after >= item.stars)
    .map((item) => ({ type: item.type, key: item.key }));
}

module.exports = { UNLOCKS, unlocksFor, canUse, unlocksAtLevels, unlocksAtStars };
