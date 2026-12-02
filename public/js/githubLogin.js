// AI note: written with help from Claude (Anthropic), as allowed for this assignment.
// githubLogin.js - the "Sign in with GitHub" button on the login screen. The button is a
// plain link to OUR server (/api/auth/github); the server does the whole OAuth exchange.
// This file only shows the button when the server has GitHub keys, carries the "Stay logged
// in" tick along, and explains what went wrong if GitHub sign-in failed.
const $ = (id) => document.getElementById(id);

const REASONS = {
  off: "GitHub sign-in is not set up on this server.",
  cancelled: "GitHub sign-in was cancelled.",
  state: "That GitHub sign-in link had expired or did not match. Please try again.",
  token: "GitHub did not accept the sign-in. Please try again.",
  profile: "GitHub did not share your profile. Please try again.",
  unreachable: "GitHub could not be reached. Check your connection and try again."
};

const button = $("github-button");

async function checkEnabled() {
  try {
    const reply = await fetch("/api/auth/github/status");
    const data = await reply.json();
    button.hidden = !data.enabled;
  } catch (error) {
    button.hidden = true;
  }
}

// Carry the "Stay logged in on this device" choice through the trip to GitHub.
button.addEventListener("click", () => {
  button.href = "/api/auth/github" + ($("login-remember").checked ? "?remember=1" : "");
});

// The server sends a failed sign-in back as /?github=reason#/login: show the reason once.
const reason = new URLSearchParams(location.search).get("github");
if (reason) {
  const message = $("login-message");
  message.textContent = REASONS[reason] || "GitHub sign-in did not work. Please try again.";
  message.hidden = false;
  history.replaceState(null, "", location.pathname + location.hash);    // tidy the address bar
}

checkEnabled();
