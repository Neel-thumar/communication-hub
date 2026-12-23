import type { Idea } from "../types";

const idea: Idea = {
  id: "fleet-telemetry",
  order: 14,
  tier: "ambitious",
  title: "Ten boats and a fog bank",
  pitch:
    "Everything you own that moves, on one map. You see who went quiet, and you can call them home.",
  uses: [
    "json channels",
    "one channel per device",
    "timestamps",
    "calls that wait",
  ],
  colors: { bg: "#a9c7c9", ink: "#243b53", accent: "#8a2656" },
  task: `Build a live map for things I own that move: a small script on each one that sends its position, and a map that shows where they all are, which ones have gone quiet, and a button to call one home. Start with a simulator of 10 boats, so that everything can be tested at my desk.

What I made in the console: ten json channels named "boat-01" to "boat-10", and eleven devices. Each boat has its own token and is assigned only to its own channel. The device "chart" is assigned to all ten. All tokens have channel:read and channel:publish. A token can't create channels or devices, so if one is missing, tell me which.

1. The boat (one script, configured by environment variables):
- Every 10 seconds publish {"type":"position","lat":..,"lon":..,"battery":..,"at":"<ISO time by the boat's own clock>"} with POST /channels/{id}/messages.
- No connection: write the position to a small log file, at most 500 lines, oldest dropped first. When the connection is back, post the log first, oldest first, at most 5 a second, with "late":true, and then go on. Keep each line until its post was answered with 201. A retry can send the same line twice, so the map must cope with that.
- Hold one request open with GET /devices/me/changes?after=<cursor>&wait=25. When the channel is listed, read GET /channels/{id}/messages?after=<cursor>&peek=true, handling each page from its last entry to its first, until no more come. The boat's own positions come back here too: skip them. Save the cursor in a file.
- Obey {"type":"command","command":"return_home"} and "resume", nothing else, and only when senderDeviceId is the chart's id from the CHART_DEVICE_ID variable. If several commands were waiting, only the newest counts. Answer with {"type":"ack","command":..} and replyTo set to the command's id.

2. The chart (a small server and one web page):
- The server holds the chart's token and reads all ten channels with one changes request held open. The page talks only to this server, because a browser page on another site can't call Linkwell and must never see the token. Send updates to the page with server-sent events. Keep the server on localhost unless I add a login.
- Keep the newest position of each boat by "at", not by arrival, so late positions fill the trail and never move the boat backwards. Drop doubles by boat and "at". Draw late dots as rings.
- Quiet is the chart's own decision: no position received for more than 60 seconds (configurable), by the server's clock and the message's createdAt. Then draw the boat hollow at its last place with a running clock. Don't call it lost or offline: we only know that no message came.
- "Call home" posts the command into that boat's channel. Show three states: sent (201), heard (the ack came), home (its position is within 50 metres of home).
- A channel keeps only its newest messages, 30 by default. Save every position in SQLite on the server, so that a restart still has the trails. Commands share that channel, so tell me in the README to set the ten channels to keep 500.

3. The simulator: runs the ten boats on loops around an invented bay, with the same boat code. Keys to cut and restore the connection of one boat, so that I can see it go hollow, come back and fill its gap.

Map tiles: use a plain drawn background first, no outside service. Leave one place in the code to add a tile server.

On 429 wait for Retry-After. On 401 stop and say so. On 404 say that the channel is missing or that this device has no access; the hub doesn't tell which. On network errors wait longer each time.

Tests: a boat that is away for 10 minutes and returns with its log; a command sent while it was away; "resume" and "return_home" both waiting; a command from another device; a clock that is an hour wrong. Write a README. Track only things I own, and people only if they know and agreed.`,
};

export default idea;
