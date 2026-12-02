// AI note: written with help from Claude (Anthropic), as allowed for this assignment.
// gamification.test.js - rank promotions, unlocks, stage stars and the Captain's Riddle.
const { test, before, after, mock } = require("node:test");
const assert = require("node:assert/strict");
const { startGame, Captain, newName, fish, trivia } = require("./helpers");

let game;
let db;
before(async () => {
  game = await startGame();
  db = require("../server/db");
});
after(() => game.close());

async function newCaptain() {
  const captain = new Captain(game.base);
  const name = newName();
  await captain.register(name);
  const id = db.prepare("SELECT id FROM users WHERE username = ?").get(name).id;
  return { captain, name, id };
}

// Puts a battle straight into the database (score / 20 = XP).
function addScore(id, score) {
  db.prepare("INSERT INTO scores (user_id, score, wave, played_at) VALUES (?, ?, 1, ?)").run(id, score, new Date().toISOString());
}

test("a new captain has only the starter sails and flags", async () => {
  const { captain } = await newCaptain();
  const unlocks = (await captain.get("/api/unlocks")).body;
  assert.equal(unlocks.rank, "Deckhand");
  const open = unlocks.items.filter((i) => i.unlocked).map((i) => i.key).sort();
  assert.deepEqual(open, ["crimson", "skull", "swords", "white"]);
  const gold = unlocks.items.find((i) => i.key === "gold");
  assert.equal(gold.need, "Rank: Admiral");
  // the server refuses a locked sail, whatever the page shows
  assert.equal((await captain.post("/api/profile/ship", { name: "", sail: "gold", flag: "skull" })).status, 403);
});

test("rising in rank adds a promotion to the next reply, once", async () => {
  const { captain, id } = await newCaptain();
  addScore(id, 6000);                                         // 300 XP = Powder Monkey
  const first = await captain.post("/api/remember", { remember: false });
  assert.equal(first.status, 200);
  assert.equal(first.body.promotion.title, "Powder Monkey");
  assert.deepEqual(first.body.promotion.unlocks, [{ type: "flag", key: "anchor" }]);
  const second = await captain.post("/api/remember", { remember: false });
  assert.equal(second.body.promotion, undefined);             // the ceremony happens only once
  assert.equal((await captain.post("/api/profile/ship", { name: "", sail: "white", flag: "anchor" })).status, 200);
});

test("stars: a clean win with a perfect sonar earns all three", async () => {
  const { captain } = await newCaptain();
  await captain.post("/api/campaign/start", { stage: 1 });
  await captain.get("/api/puzzle");
  await captain.post("/api/puzzle/answer", { fish: fish.count });
  // pretend the stage took a minute, so the speed check passes
  const now = Date.now();
  const clock = mock.method(Date, "now", () => now + 60000);
  const win = await captain.post("/api/campaign/complete", { stage: 1, hullRatio: 0.8 });
  clock.mock.restore();
  assert.equal(win.status, 200);
  assert.deepEqual(win.body.stars.earned, [true, true, true]);
  assert.equal(win.body.stars.best, 3);
  const map = (await captain.get("/api/campaign")).body;
  assert.equal(map.stars[1], 3);
  assert.equal(map.totalStars, 3);
});

test("stars: a wrong sonar count or a battered hull loses a star, and the best is kept", async () => {
  const { captain } = await newCaptain();
  const now = Date.now();
  // first run: three stars
  await captain.post("/api/campaign/start", { stage: 1 });
  await captain.get("/api/puzzle");
  await captain.post("/api/puzzle/answer", { fish: fish.count });
  let clock = mock.method(Date, "now", () => now + 60000);
  await captain.post("/api/campaign/complete", { stage: 1, hullRatio: 1 });
  clock.mock.restore();
  // second run: one wrong count, low hull
  await captain.post("/api/campaign/start", { stage: 1 });
  await captain.get("/api/puzzle");
  await captain.post("/api/puzzle/answer", { fish: fish.count + 1 });
  await captain.post("/api/puzzle/answer", { fish: fish.count });
  clock = mock.method(Date, "now", () => now + 120000);
  const win = await captain.post("/api/campaign/complete", { stage: 1, hullRatio: 0.2 });
  clock.mock.restore();
  assert.deepEqual(win.body.stars.earned, [true, false, false]);
  assert.equal(win.body.stars.best, 3);                       // the better result stays
});

test("the riddle comes from the trivia service, decoded, without the answer", async () => {
  const { captain } = await newCaptain();
  const riddle = (await captain.get("/api/riddle")).body;
  assert.equal(riddle.status, "open");
  assert.equal(riddle.question, 'Which "sea" is the saltiest?');
  assert.equal(riddle.answers.length, 4);
  assert.ok(riddle.answers.includes("Dead Sea"));
  assert.equal(riddle.correct, undefined);                    // the answer stays on the server
  assert.equal(riddle.source, "opentdb");
  // asking again gives the same question, not a new one
  assert.equal((await captain.get("/api/riddle")).body.question, riddle.question);
});

test("a right riddle answer pays gold once a day", async () => {
  const { captain } = await newCaptain();
  await captain.get("/api/riddle");
  const right = await captain.post("/api/riddle/answer", { answer: "Dead Sea" });
  assert.equal(right.body.correct, true);
  assert.equal(right.body.gold, 20);
  assert.equal(right.body.streak, 1);
  assert.equal((await captain.post("/api/riddle/answer", { answer: "Dead Sea" })).status, 409);
  const done = (await captain.get("/api/riddle")).body;
  assert.equal(done.status, "done");
  assert.equal(done.correct, true);
});

test("a riddle streak pays more on days in a row", async () => {
  const { captain, id } = await newCaptain();
  const { today } = require("../server/daily");
  // yesterday and the day before were answered correctly
  const day = (offset) => {
    const d = new Date();
    d.setDate(d.getDate() - offset);
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  };
  assert.equal(day(0), today());
  db.prepare("INSERT INTO riddle_results (day, user_id, correct, gold) VALUES (?, ?, 1, 20), (?, ?, 1, 30)").run(day(2), id, day(1), id);
  const riddle = (await captain.get("/api/riddle")).body;
  assert.equal(riddle.streak, 2);
  assert.equal(riddle.reward, 40);
  const reply = await captain.post("/api/riddle/answer", { answer: "Red Sea" });
  assert.equal(reply.body.correct, false);
  assert.equal(reply.body.answer, "Dead Sea");
  assert.equal(reply.body.gold, 0);
});

test("if the trivia service fails, a built-in question is used", async () => {
  const { resetTrivia } = require("../server/triviaApi");
  resetTrivia();
  trivia.code = 5;                                            // the service says "rate limited"
  const { captain } = await newCaptain();
  const riddle = (await captain.get("/api/riddle")).body;
  trivia.code = 0;
  assert.equal(riddle.status, "open");
  assert.equal(riddle.source, "harbour");
  assert.equal(riddle.answers.length, 4);
});

test("only captains can take the riddle", async () => {
  assert.equal((await new Captain(game.base).get("/api/riddle")).status, 401);
});
