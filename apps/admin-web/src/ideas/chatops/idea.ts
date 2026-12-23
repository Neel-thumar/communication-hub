import type { Idea } from "../types";

export default {
  id: "chatops",
  order: 15,
  tier: "weekend",
  title: "Curtain up",
  pitch:
    "Tests report to a channel, two people say go from their phones, and only then does it go live.",
  uses: ["json channel", "two devices", "read-only members", "long-poll"],
  task: `Build a deploy that waits for two people. Everything goes through one json channel called "stage".
1. The CI step: after each check it posts {kind:"build", name, status:"passed"|"failed", commit, url}. It never fails the build because the hub is slow: on 429 wait for Retry-After and try again, at most three times.
2. The deploy script: "deploy <commit>" refuses if a check for this commit failed or is missing, unless it is called with --force, and then says so in the request. It makes a random id, posts {kind:"deploy-request", id, commit, forced, checks} and waits up to 10 minutes. Remember the cursor of the request and read only newer messages, with GET /devices/me/changes and wait=25.
3. The rule for go: a message {kind:"go", id} counts only if the id is this request's and its senderDeviceId is on the list of allowed devices in the script's config. Never trust a name inside the payload. Count different devices, not messages: one person saying go twice is still one. Two are needed. The list and the count live in the script, because Linkwell has no approvals of its own.
4. {kind:"stop", id} from an allowed device, or no two go's in time, cancels it. Silence is always a no. Check the clock on the script's side.
5. At the end, deploy exactly the commit in the request, never "latest", and post {kind:"deploy-result", id, commit, status, by:[device ids]}.
6. The go button: a small page on my own server, one per person, each with that person's own token kept on the server and a login in front of it. It shows what is in the request, including failed checks, before the button.
People who should only watch join the channel as read-only members: they see every message, and Linkwell answers 403 if they send one.
Write tests for: the same device twice, a go for an older id, a device that is not on the list, a go after the time is up, and a forced deploy.`,
  colors: { bg: "#1c0f10", ink: "#f4e8cf", accent: "#d9ae58" },
} satisfies Idea;
