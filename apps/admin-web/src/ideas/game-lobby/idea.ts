import type { Idea } from "../types";

const idea: Idea = {
  id: "game-lobby",
  order: 5,
  tier: "weekend",
  title: "Flip the table",
  pitch:
    "A board game for two, wherever you both are. Every move is a message, so the board can always be put back.",
  uses: ["json channel", "retention count", "senderDeviceId", "cursors"],
  colors: { bg: "#55643a", ink: "#f8eed8", accent: "#cf5a44" },
  task: `Build four in a row for two people in different places. Every move is one message in a json channel, and the board is never stored anywhere: it is always the result of replaying those messages.

What I made in the console: one json channel "four-in-a-row" that keeps 50 messages (the longest game has 42 moves), and two devices, one per player, both assigned to it. Each player's token has channel:read and channel:publish. You cannot create any of this with a token.

Parts:
1. A small web server that each player runs on their own machine with their own HUB_TOKEN. It serves the page and passes moves on. The browser cannot call Linkwell directly (no CORS) and must never see the token. Listen on localhost only.
2. A page with the board, whose turn it is, a "New game" button and a list of the messages.

Messages: {"v":1,"game":"<random id>","move":1,"col":0} with col 0 to 6 and move counting from 1. Whoever sends move 1 with a new game id starts a new game. If two games start at once, the one with the higher cursor counts.

Rules: write one pure function replay(messages, gameId) that returns {board, turn, winner, ignored, complete}. Read messages in cursor order. Tell players apart by senderDeviceId only, never by anything in the payload. The hub stores any valid JSON from a member, so ignore and count moves that are out of turn, in a full column, after the end, from a third device, malformed, or with the wrong move number. Check your own move with the same function before you send it, and draw it only when it comes back from the channel.

When the beginning is missing: if the oldest message left of a game is not move 1, set complete to false and say "The beginning of this game is gone". Do not draw a board that may be wrong. Keep the moves you have already seen in a local file, by cursor, so a running game survives this. At the start, read retentionCount from GET /devices/me/channels and warn me if it is below 50.

Live updates: hold GET /devices/me/changes?after=<cursor>&wait=25 open, and when the channel is listed read GET /channels/{id}/messages?after=<cursor>&peek=true. On 429 wait for Retry-After. On 401 stop and tell me.

And a "Flip the table" button: throw all discs off the board on my screen only, then rebuild it from the messages, one move at a time.

Tests for replay: a win in each of the four directions, a draw, a move out of turn, a full column, two games in one channel, a missing beginning. Add a README with how both players start it.`,
};

export default idea;
