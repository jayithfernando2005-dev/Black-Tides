// AI note: written with help from Claude (Anthropic), as allowed for this assignment.
// triviaApi.js - the only file that talks to Open Trivia DB (https://opentdb.com), the free
// question service behind the Captain's Riddle. Like fishApi.js it is an adapter: the rest
// of the game only ever sees { question, answers, correct, category, difficulty }.
//
// Things this service needs us to handle:
//   - Rate limit: one request every 5 seconds per IP. Too fast, and it answers
//     response_code 5 inside normal JSON (not an HTTP error). So we never fetch while a
//     player waits if we can help it: we keep a small cache of questions and refill it
//     in the background, never faster than one call every GAP_MS.
//   - Session token: with a token the service never repeats a question. Code 3 = token
//     unknown (get a new one), code 4 = every question used (reset the token).
//   - Encoding: we ask for "url3986" text and decode it here, so no HTML entities such as
//     &quot; ever reach the page (and nothing is inserted as HTML).
//   - Failure: if the service is down or slow, built-in sea questions are used instead.

// Addresses can be changed for the automated tests (a pretend trivia service).
function apiUrl() {
  return process.env.TRIVIA_API_URL || "https://opentdb.com/api.php";
}
function tokenUrl() {
  return apiUrl().replace(/api\.php$/, "api_token.php");
}
function gapMs() {
  return process.env.TRIVIA_GAP_MS !== undefined ? Number(process.env.TRIVIA_GAP_MS) : 5500;
}

const CATEGORIES = [22, 23, 9];     // Geography, History, General Knowledge
const BATCH = 10;                   // questions per call
const REFILL_BELOW = 3;             // refill in the background when fewer are left
const WAIT_MS = 4000;               // the longest a player waits before a built-in question

// Built-in questions for when the service cannot be reached.
const HARBOUR_QUESTIONS = [
  { question: "Which ocean is the largest on Earth?", correct: "Pacific Ocean", wrong: ["Atlantic Ocean", "Indian Ocean", "Arctic Ocean"] },
  { question: "What is the front of a ship called?", correct: "Bow", wrong: ["Stern", "Keel", "Mast"] },
  { question: "What is the left side of a ship called?", correct: "Port", wrong: ["Starboard", "Aft", "Bow"] },
  { question: "Which instrument shows a ship's direction?", correct: "Compass", wrong: ["Barometer", "Sextant", "Anchor"] },
  { question: "What is a group of fish swimming together called?", correct: "A school", wrong: ["A pod", "A flock", "A herd"] },
  { question: "Sri Lanka lies in which ocean?", correct: "Indian Ocean", wrong: ["Pacific Ocean", "Atlantic Ocean", "Southern Ocean"] },
  { question: "How many knots is one nautical mile per hour?", correct: "1", wrong: ["10", "60", "100"] },
  { question: "What do sailors call the kitchen on a ship?", correct: "Galley", wrong: ["Brig", "Hold", "Quarterdeck"] },
  { question: "Which is the saltiest large body of water named a sea?", correct: "Dead Sea", wrong: ["Red Sea", "Black Sea", "North Sea"] },
  { question: "What is the back of a ship called?", correct: "Stern", wrong: ["Bow", "Hull", "Deck"] },
  { question: "Which gas do fish take from the water to breathe?", correct: "Oxygen", wrong: ["Nitrogen", "Carbon dioxide", "Hydrogen"] },
  { question: "What is the deepest known point in the ocean?", correct: "Challenger Deep", wrong: ["Java Trench", "Puerto Rico Trench", "Tonga Trench"] }
].map((q) => ({ ...q, category: "Seamanship", difficulty: "easy", source: "harbour" }));

let cache = [];
let token = null;
let lastCall = 0;
let refilling = null;
let nextCategory = 0;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// One HTTP GET, never sooner than gapMs() after the previous one.
async function politeGet(url) {
  const wait = lastCall + gapMs() - Date.now();
  if (wait > 0) await sleep(wait);
  lastCall = Date.now();
  const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error("Open Trivia DB answered with status " + response.status);
  return response.json();
}

async function requestToken() {
  const data = await politeGet(tokenUrl() + "?command=request");
  return data.response_code === 0 ? data.token : null;
}

// Turns one question from the service into our own shape.
function fromService(item) {
  const text = (value) => decodeURIComponent(String(value));
  return {
    question: text(item.question),
    correct: text(item.correct_answer),
    wrong: item.incorrect_answers.map(text),
    category: text(item.category),
    difficulty: text(item.difficulty),
    source: "opentdb"
  };
}

// Fetches one batch of questions into the cache. The very first batch is fetched before
// asking for a token, so the first riddle is ready about 5 seconds sooner after a restart.
async function fetchBatch() {
  const category = CATEGORIES[nextCategory++ % CATEGORIES.length];
  const url = apiUrl() + "?amount=" + BATCH + "&type=multiple&encode=url3986&category=" + category +
    (token ? "&token=" + encodeURIComponent(token) : "");
  const data = await politeGet(url);
  switch (data.response_code) {
    case 0: cache.push(...data.results.map(fromService)); break;
    case 3: token = null; break;                                      // token unknown: a new one next time
    case 4: await politeGet(tokenUrl() + "?command=reset&token=" + encodeURIComponent(token)); break;
    case 5: break;                                                    // rate limited: try again later
    default: break;                                                   // 1 or 2: nothing usable
  }
  if (!token) token = await requestToken();                           // used from the next batch on
}

// Starts one background refill (never two at once). Errors are logged, not thrown.
function refill() {
  if (!refilling) {
    refilling = fetchBatch()
      .catch((error) => console.error("Open Trivia DB:", error.message))
      .finally(() => { refilling = null; });
  }
  return refilling;
}

function shuffle(list) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// One riddle: { question, answers (shuffled), correct, category, difficulty, source }.
async function getTriviaQuestion() {
  if (cache.length === 0) {
    await Promise.race([refill(), sleep(WAIT_MS)]);
  }
  const item = cache.shift() || HARBOUR_QUESTIONS[Math.floor(Math.random() * HARBOUR_QUESTIONS.length)];
  if (cache.length < REFILL_BELOW) refill();          // get ready for the next captain
  return {
    question: item.question,
    answers: shuffle([item.correct, ...item.wrong]),
    correct: item.correct,
    category: item.category,
    difficulty: item.difficulty,
    source: item.source
  };
}

// For the tests: forget the cache and token.
function resetTrivia() {
  cache = [];
  token = null;
  lastCall = 0;
}

module.exports = { getTriviaQuestion, refill, resetTrivia, HARBOUR_QUESTIONS };
