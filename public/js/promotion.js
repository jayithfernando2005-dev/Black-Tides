// AI note: written with help from Claude (Anthropic), as allowed for this assignment.
// promotion.js - the promotion ceremony. It listens for two events:
//   rank:up    - api.js emits it when ANY server reply carries a "promotion" (server/promotion.js)
//   unlock:new - screens.js emits it when campaign stars unlock something
// No route and no screen calls this file directly: that is the event bus at work.
// During a battle the ceremony waits until the battle is over, so it never blocks the fight.
import { on, emit } from "./events.js";
import { sounds } from "./sound.js";
import { SAILS, FLAGS, drawFlag } from "./shipLook.js";

const $ = (id) => document.getElementById(id);
const queue = [];
let showing = false;

function inBattle() {
  return document.body.dataset.screen === "game" && $("over-panel").hidden;
}

// One unlocked item: a sail swatch or a little flag.
function itemView(item) {
  const li = document.createElement("li");
  if (item.type === "sail" && SAILS[item.key]) {
    const swatch = document.createElement("span");
    swatch.className = "unlock-swatch";
    swatch.style.setProperty("--sail", SAILS[item.key].colour);
    li.append(swatch, SAILS[item.key].label + " sails");
  } else if (item.type === "flag" && FLAGS[item.key]) {
    const canvas = document.createElement("canvas");
    canvas.width = 56;
    canvas.height = 44;
    drawFlag(canvas.getContext("2d"), item.key, 8, 6, 40, 0.3);
    li.append(canvas, FLAGS[item.key] + " flag");
  }
  return li;
}

function show(entry) {
  showing = true;
  $("promo-title").textContent = entry.heading;
  $("promo-rank").textContent = entry.title;
  $("promo-level").textContent = entry.subtitle;
  $("promo-level").hidden = !entry.subtitle;
  // insignia: one gold star for each rank reached, dim ones for the ranks still to come
  const stars = [];
  for (let i = 1; i <= 8; i++) {
    const star = document.createElement("i");
    if (!entry.level || i > entry.level) star.className = "dim";
    star.style.animationDelay = (0.25 + i * 0.07) + "s";
    stars.push(star);
  }
  $("promo-insignia").replaceChildren(...(entry.level ? stars : []));
  $("promo-unlocks").replaceChildren(...entry.unlocks.map(itemView));
  $("promo-unlocks-box").hidden = entry.unlocks.length === 0;
  $("promo").hidden = false;
  sounds.powerup();
  setTimeout(() => sounds.coin(), 350);
  $("promo-ok").focus();
}

function next() {
  if (showing || queue.length === 0 || inBattle()) return;
  show(queue.shift());
}

function close() {
  $("promo").hidden = true;
  showing = false;
  next();
}

// Event: the server says the captain rose in rank.
on("rank:up", (promotion) => {
  queue.push({
    heading: "Promoted!",
    title: promotion.title,
    subtitle: "Rank " + promotion.level + " of 8",
    level: promotion.level,
    unlocks: promotion.unlocks || []
  });
  next();
});

// Event: campaign stars unlocked something.
on("unlock:new", (detail) => {
  if (!detail.unlocks || detail.unlocks.length === 0) return;
  queue.push({ heading: "New colours!", title: detail.reason, subtitle: "", level: 0, unlocks: detail.unlocks });
  next();
});

// A promotion earned mid-battle waits for the end panel, then appears.
on("battle:over", () => setTimeout(next, 1400));

$("promo-ok").addEventListener("click", close);
$("promo-yard").addEventListener("click", () => {
  close();
  emit("nav:to", "shipyard");
  const panel = $("ship-custom");
  if (panel) panel.open = true;
});
window.addEventListener("keydown", (event) => {
  if (!$("promo").hidden && event.key === "Escape") close();
});
