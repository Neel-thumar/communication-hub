import type { Idea } from "../types";

const idea: Idea = {
  id: "photo-frame",
  order: 10,
  tier: "weekend",
  title: "Grandma’s wall",
  pitch:
    "An old tablet on her wall. The family sends pictures from anywhere, and the hub keeps none of them.",
  uses: ["shared files", "encryption", "replies"],
  colors: { bg: "#c8874d", ink: "#2a160c", accent: "#5a3320" },
  task: `Build a private photo frame in two parts: a command that sends a picture, and a full-screen viewer for an old tablet or a Raspberry Pi with a screen.

Set-up, by me, in the console: one json channel called "wall" with encryption switched on, and one device with its own token (channel:read and channel:publish) for every machine that takes part. All machines share one 32-byte key in the environment variable WALL_KEY (base64url). I carry it over by hand: never send it through Linkwell and never log it.

First call GET /api/v1/capabilities. Go on only if "blobs" is in features. Read limits.blobMaxBytes and limits.blobTtlDays from there; don't hard-code them.

Sending, "wall send photo.jpg 'optional caption'":
1. Turn the photo upright, shrink it to 2048 px on the long side, save it as JPEG and remove all metadata, the location first of all.
2. Encrypt it with AES-256-GCM, a fresh random key and a fresh IV for every photo. Stop with a clear message if the result is larger than blobMaxBytes.
3. Follow "Shared files" in llms.txt: POST /channels/{id}/blobs with the exact size, PUT the bytes with exactly the headers you were given, then POST /blobs/{blobId}/complete.
4. Publish one message, encrypted with WALL_KEY in the enc1 format for json channels: {kind: "photo", blobId, key, sha256, mime, size, caption}. The sha256 is that of the encrypted bytes.
On 403, say that too many files are waiting and that somebody has to collect theirs first.

The viewer:
- A browser page can't call the hub directly. Write one small local program that holds the token, talks to the hub and serves a full-screen page on 127.0.0.1 only.
- Wait for news with GET /devices/me/changes?after=&wait=25, then read the channel with after=. Save the cursor in a file, after the messages are handled.
- For each photo: GET /blobs/{blobId}, download, check the sha256, decrypt, write the picture to disk, and only then POST /blobs/{blobId}/ack. Never confirm a picture that isn't saved. 409 means the upload is still running: try again. 410 means it is gone: show "Please send it again" with the sender's name.
- Every other active device in the channel is counted as a recipient. The hub deletes the file when all of them have confirmed, or after blobTtlDays. So the copies on the frame's own disk are the album: keep the newest 500, and never delete one because the hub no longer has it.
- Change the picture every 30 seconds, show a new one at once, and dim the screen from 22:00 to 07:00.
- Two large buttons, a heart and "Ring me". Each publishes an encrypted {kind: "heart"} or {kind: "ring"} with replyTo set to the photo's message id. "wall inbox" prints those answers. If the original message is no longer in the channel, print "an older picture".

Start by itself after a power cut, survive being offline, and wait Retry-After on 429. Test with two devices: normal delivery, the frame switched off while a photo is sent, a damaged download, and a file that is already gone. Finish with a README that a patient relative can follow.`,
};

export default idea;
