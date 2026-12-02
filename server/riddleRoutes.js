// AI note: written with help from Claude (Anthropic), as allowed for this assignment.
// riddleRoutes.js - the Captain's Riddle: one trivia question a day for each captain, from
// Open Trivia DB (triviaApi.js). A right answer pays gold, and answering right on days in
// a row builds a streak that pays more (up to 5 days).
//   GET  /api/riddle          today's riddle (question and four answers, never which is right)
//   POST /api/riddle/answer   { answer } - checked on the server
// As with the sonar, the right answer stays in the session and never reaches the browser.
const express = require("express");
const db = require("./db");
const requireLogin = require("./requireLogin");
const { today } = require("./daily");
const { getTriviaQuestion } = require("./triviaApi");
const { loadProgress, saveProgress } = require("./progress");

const BASE_GOLD = 20;
const STREAK_GOLD = 10;          // extra gold for each day of the streak
const STREAK_CAP = 5;

const router = express.Router();

// "2026-12-02" -> "2026-12-01"
function dayBefore(day) {
  const [y, m, d] = day.split("-").map(Number);
  const date = new Date(y, m - 1, d - 1);
  const pad = (n) => String(n).padStart(2, "0");
  return date.getFullYear() + "-" + pad(date.getMonth() + 1) + "-" + pad(date.getDate());
}

// How many days in a row, ending on "day", the captain answered correctly.
function streakEnding(userId, day) {
  const solved = new Set(db.prepare("SELECT day FROM riddle_results WHERE user_id = ? AND correct = 1").all(userId).map((r) => r.day));
  let streak = 0;
  for (let d = day; solved.has(d); d = dayBefore(d)) streak += 1;
  return streak;
}

function goldFor(streak) {
  return BASE_GOLD + STREAK_GOLD * (Math.min(streak, STREAK_CAP) - 1);
}

function resultFor(userId, day) {
  return db.prepare("SELECT correct, gold FROM riddle_results WHERE user_id = ? AND day = ?").get(userId, day);
}

// GET /api/riddle
router.get("/riddle", requireLogin, async (req, res) => {
  const day = today();
  const userId = req.session.userId;
  const done = resultFor(userId, day);
  const streakSoFar = streakEnding(userId, dayBefore(day));
  if (done) {
    return res.json({
      status: "done",
      correct: done.correct === 1,
      gold: done.gold,
      streak: done.correct === 1 ? streakEnding(userId, day) : 0,
      answer: req.session.riddle && req.session.riddle.day === day ? req.session.riddle.correct : null
    });
  }

  // Keep the same question all day, so a captain cannot ask again for an easier one.
  if (!req.session.riddle || req.session.riddle.day !== day) {
    const riddle = await getTriviaQuestion();
    req.session.riddle = { day: day, ...riddle };
  }
  const riddle = req.session.riddle;
  res.json({
    status: "open",
    question: riddle.question,
    answers: riddle.answers,
    category: riddle.category,
    difficulty: riddle.difficulty,
    source: riddle.source,
    streak: streakSoFar,
    reward: goldFor(streakSoFar + 1)
  });
});

// POST /api/riddle/answer
router.post("/riddle/answer", requireLogin, (req, res) => {
  const day = today();
  const userId = req.session.userId;
  const riddle = req.session.riddle;
  if (!riddle || riddle.day !== day) {
    return res.status(400).json({ error: "Open today's riddle first." });
  }
  if (resultFor(userId, day)) {
    return res.status(409).json({ error: "You have already answered today's riddle." });
  }
  const answer = String(req.body.answer || "");
  if (!riddle.answers.includes(answer)) {
    return res.status(400).json({ error: "Please choose one of the four answers." });
  }

  const correct = answer === riddle.correct;
  const streak = correct ? streakEnding(userId, dayBefore(day)) + 1 : 0;
  const gold = correct ? goldFor(streak) : 0;
  db.prepare("INSERT INTO riddle_results (day, user_id, correct, gold) VALUES (?, ?, ?, ?)").run(day, userId, correct ? 1 : 0, gold);
  if (gold > 0) {
    const progress = loadProgress(req);
    progress.gold += gold;
    saveProgress(req, progress);
  }
  res.json({ correct: correct, answer: riddle.correct, gold: gold, streak: streak });
});

module.exports = router;
