const express = require("express");
const session = require("express-session");
const authRoutes = require("./authRoutes");
const puzzleRoutes = require("./puzzleRoutes");
const progressRoutes = require("./progressRoutes");
const scoreRoutes = require("./scoreRoutes");
const campaignRoutes = require("./campaignRoutes");
const avatarRoutes = require("./avatarRoutes").router;
const dailyRoutes = require("./dailyRoutes");
const liveRoutes = require("./liveEvents").router;
const weatherRoutes = require("./weatherRoutes");
const captainRoutes = require("./captainRoutes").router;
const adminRoutes = require("./adminRoutes");
const saveRoutes = require("./saveRoutes");
const questRoutes = require("./questRoutes");
const shipRoutes = require("./shipRoutes").router;
const statsRoutes = require("./statsRoutes");

const requestLog = require("./requestLog");

const app = express();

app.use(express.json());

// Give each player a session, remembered with a cookie.
// The secret signs the cookie so it cannot be faked. It can be set from outside
// the code with the SESSION_SECRET environment variable.
app.use(session({
  secret: process.env.SESSION_SECRET || "black-tides-development-secret",
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,                    // page scripts cannot read the cookie
    sameSite: "lax"                    // other websites cannot send it for us
  }
}));

// Print one line in the terminal for every API request (switch off with LOG_REQUESTS=0).
// It comes after the session, so it can show which captain made the request.
if (process.env.LOG_REQUESTS !== "0") {
  app.use(requestLog);
}

app.use(express.static("public"));

app.use("/api", authRoutes);
app.use("/api", puzzleRoutes);
app.use("/api", progressRoutes);
app.use("/api", scoreRoutes);
app.use("/api", campaignRoutes);
app.use("/api", avatarRoutes);
app.use("/api", dailyRoutes);
app.use("/api", liveRoutes);
app.use("/api", weatherRoutes);
app.use("/api", captainRoutes);
app.use("/api", adminRoutes);
app.use("/api", saveRoutes);
app.use("/api", questRoutes);
app.use("/api", shipRoutes);
app.use("/api", statsRoutes);

module.exports = app;
