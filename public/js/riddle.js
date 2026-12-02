// AI note: written with help from Claude (Anthropic), as allowed for this assignment.
// riddle.js - the Captain's Riddle card on the Daily Challenge screen. The question comes
// from Open Trivia DB, but always through our server (GET /api/riddle), which keeps the
// right answer in the session. Clicking an answer sends it to be checked (POST /api/riddle/answer).
import * as api from "./api.js";
import { emit } from "./events.js";
import { sounds } from "./sound.js";

const $ = (id) => document.getElementById(id);

function say(text, mood) {
  $("riddle-result").textContent = text;
  $("riddle-result").className = "riddle-result" + (mood ? " " + mood : "");
}

function streakWords(streak) {
  return streak > 0 ? "🔥 " + streak + "-day streak" : "No streak yet";
}

function showDone(data) {
  $("riddle-meta").textContent = streakWords(data.streak);
  $("riddle-question").textContent = data.correct ? "Today's riddle is solved. Come back tomorrow for a new one." : "Not today, Captain. A new riddle comes tomorrow.";
  $("riddle-answers").replaceChildren();
  say(data.correct ? "+" + data.gold + " gold earned today." : "", data.correct ? "good" : "");
}

function showOpen(data) {
  const meta = $("riddle-meta");
  meta.replaceChildren(data.category + " · " + data.difficulty + " · " + streakWords(data.streak) + " · Reward ");
  const reward = document.createElement("b");
  reward.textContent = data.reward + " gold";
  meta.append(reward);
  $("riddle-question").textContent = data.question;            // plain text, never HTML
  say(data.source === "harbour" ? "The trivia service is resting, so here is a harbour question." : "");
  $("riddle-answers").replaceChildren(...data.answers.map((answer) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = answer;
    button.addEventListener("click", () => choose(button, answer));
    return button;
  }));
}

async function choose(button, answer) {
  const buttons = [...$("riddle-answers").querySelectorAll("button")];
  buttons.forEach((b) => { b.disabled = true; });
  try {
    const result = await api.answerRiddle(answer);
    for (const b of buttons) {
      if (b.textContent === result.answer) b.classList.add("right");
      else if (b === button) b.classList.add("wrong");
    }
    if (result.correct) {
      sounds.coin();
      say("Right! +" + result.gold + " gold · " + streakWords(result.streak) + ".", "good");
      emit("progress:changed");
    } else {
      sounds.wrong();
      say("Not quite: the answer was " + result.answer + ". Your streak starts again tomorrow.", "bad");
    }
    $("riddle-meta").textContent = streakWords(result.streak);
  } catch (error) {
    say(error.message, "bad");
    buttons.forEach((b) => { b.disabled = false; });
  }
}

export async function showRiddle(loggedIn) {
  $("riddle").hidden = !loggedIn;
  if (!loggedIn) return;
  $("riddle-question").textContent = "Loading today's riddle...";
  $("riddle-answers").replaceChildren();
  $("riddle-meta").textContent = "";
  say("");
  try {
    const data = await api.getRiddle();
    if (data.status === "done") showDone(data);
    else showOpen(data);
  } catch (error) {
    $("riddle-question").textContent = "The riddle could not be fetched: " + error.message;
  }
}
