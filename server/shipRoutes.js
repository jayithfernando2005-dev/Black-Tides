// AI note: written with help from Claude (Anthropic), as allowed for this assignment.
// shipRoutes.js - ship customisation: a name, a sail colour and a flag.
//   POST /api/profile/ship  { name, sail, flag }
//   GET  /api/unlocks       which sails and flags this captain has unlocked (rank and stars)
// Only the choices below are accepted, so nothing odd can reach other players' screens,
// and a locked sail or flag is refused here on the server, not just greyed out in the page.
const express = require("express");
const db = require("./db");
const requireLogin = require("./requireLogin");
const { unlocksFor, canUse } = require("./unlocks");
const { findUserById } = require("./users");

const SAILS = ["white", "crimson", "black", "royal", "emerald", "gold"];
const FLAGS = ["skull", "swords", "anchor", "kraken", "star", "fish"];
const NAME_RULE = /^[A-Za-z0-9 '\-]{0,24}$/;

// The public look of a captain's ship (used by the profile and captain pages).
function shipInfo(user) {
  return {
    ship: {
      name: user.ship_name || "",
      sail: SAILS.includes(user.sail_colour) ? user.sail_colour : "white",
      flag: FLAGS.includes(user.flag) ? user.flag : "skull"
    }
  };
}

const router = express.Router();

router.post("/profile/ship", requireLogin, (req, res) => {
  const name = String(req.body.name || "").replace(/\s+/g, " ").trim();
  if (!NAME_RULE.test(name)) {
    return res.status(400).json({ error: "A ship's name can be up to 24 letters, numbers, spaces, ' or -." });
  }
  if (!SAILS.includes(req.body.sail) || !FLAGS.includes(req.body.flag)) {
    return res.status(400).json({ error: "Please choose one of the sail colours and flags." });
  }
  // A captain may keep what they already fly (chosen before unlocks existed), or pick an unlocked one.
  const user = findUserById(req.session.userId);
  const sailOk = req.body.sail === user.sail_colour || canUse(user.id, "sail", req.body.sail);
  const flagOk = req.body.flag === user.flag || canUse(user.id, "flag", req.body.flag);
  if (!sailOk || !flagOk) {
    return res.status(403).json({ error: "That one is still locked. Rise in rank or earn campaign stars to unlock it." });
  }
  db.prepare("UPDATE users SET ship_name = ?, sail_colour = ?, flag = ? WHERE id = ?")
    .run(name || null, req.body.sail, req.body.flag, req.session.userId);
  res.json({ ship: { name: name, sail: req.body.sail, flag: req.body.flag } });
});

router.get("/unlocks", requireLogin, (req, res) => {
  res.json(unlocksFor(req.session.userId));
});

module.exports = { router, shipInfo, SAILS, FLAGS };
