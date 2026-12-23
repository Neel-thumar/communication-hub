import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { encryptText, generateKey, keyIdOf } from "../../lib/crypto";
import { Prompt, useReducedMotion, useStill } from "../kit";
import {
  usePayload,
  useReadings,
  useRide,
  useScramble,
  useStops,
} from "./hooks";
import { Feet, Hands, Inside, Writer } from "./desk-art";
import idea from "./idea";
import { Capsule, Clerk, KeyShape, Pi } from "./post-art";
import {
  begin,
  clerk,
  deliver,
  KEY_TIME,
  legs,
  short,
  type Key,
  type Kind,
} from "./post-state";
import "./Post.css";
import "./desk.css";

/** The drawers. Opening one puts it on the paper. */
const drawers: readonly { kind: Kind; name: string; text?: string }[] = [
  {
    kind: "link",
    name: "A link",
    text: "https://en.wikipedia.org/wiki/Pneumatic_tube",
  },
  {
    kind: "recipe",
    name: "A recipe",
    text: "Pancakes: 2 eggs, 250 ml milk, 125 g flour, a pinch of salt. Wait 20 minutes. Nobody ever does.",
  },
  {
    kind: "password",
    name: "A password",
    text: "wifi: tuesday-again-4711",
  },
  { kind: "key", name: "The key itself" },
];

const size = (text: string) => new TextEncoder().encode(text).length;
const clock = () =>
  new Date().toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
  });

/** A key id needs the browser's crypto, which only exists on https pages. */
async function makeKey(): Promise<Key> {
  const key = generateKey();
  return { key, kid: await keyIdOf(key).catch(() => "00000000") };
}

export default function Page() {
  const [key, setKey] = useState<Key | null>(null);
  useEffect(() => {
    let live = true;
    void makeKey().then((k) => live && setKey(k));
    return () => {
      live = false;
    };
  }, []);
  // The first key takes a few milliseconds to make.
  return key ? <Building firstKey={key} /> : <div className="ho-loading" />;
}

function Building({ firstKey }: { firstKey: Key }) {
  const building = useRef<HTMLDivElement>(null);
  const hand = useRef<HTMLDivElement>(null);
  const mouth = useRef<HTMLDivElement>(null);
  const middle = useRef<HTMLDivElement>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const capsule = useRef<HTMLDivElement>(null);
  const office = useRef<HTMLElement>(null);

  const reduced = useReducedMotion();
  const still = useStill(building);
  const [post, act] = useReducer(deliver, firstKey, begin);
  const [text, setText] = useState(drawers[0]!.text!);
  const [locked, setLocked] = useState(false);
  const [riding, setRiding] = useState(false);
  const at = useStops(building, {
    hand,
    mouth,
    window: middle,
    end: bottom,
  });

  const { flight, key } = post;
  useEffect(() => {
    if (still || !flight) return;
    const id = setTimeout(() => act({ type: "step" }), legs[flight.leg]);
    return () => clearTimeout(id);
  }, [flight, still]);
  useEffect(() => {
    if (still || post.string !== "moving") return;
    const id = setTimeout(() => act({ type: "landed" }), KEY_TIME);
    return () => clearTimeout(id);
  }, [post.string, still]);

  const leave = useCallback(() => setRiding(false), []);
  useRide(riding && flight !== null, capsule, leave);

  /* ---- The desk ---- */
  const kind: Kind =
    text === key.key
      ? "key"
      : (drawers.find((t) => t.text === text)?.kind ?? "own");
  const draft = usePayload(text, key, locked, post.flown);
  const current =
    draft && draft !== "failed" && draft.from === text + key.kid
      ? draft.payload
      : null;
  const shown = useScramble(current ?? "", locked, still);

  async function send(ride: boolean) {
    if (!text.trim()) return act({ type: "empty" });
    let payload = current;
    if (payload === null)
      payload = await encryptText(key.key, text).catch(() => null);
    if (payload === null) return act({ type: "failed" });
    act({
      type: "send",
      kind,
      payload,
      bytes: size(payload),
      kid: locked ? key.kid : null,
      at: clock(),
      now: reduced,
    });
    if (ride && reduced) office.current?.scrollIntoView();
    else setRiding(ride);
  }

  /* ---- The office ---- */
  const seen = useReadings(post.letters, post.clerkKeys, "payload");
  const [last, ...older] = post.letters;
  const lastSeen = last ? (seen.get(last.payload) ?? null) : null;
  const him = clerk(post, last?.kid === null ? last.payload : lastSeen);

  /* ---- The Pi ---- */
  const there = useMemo(
    () => post.letters.filter((l) => l.place === "pi"),
    [post.letters],
  );
  const piKeys = useMemo(() => (post.piKey ? [post.piKey] : []), [post.piKey]);
  const opened = useReadings(there, piKeys, "onward");
  const newest = there[0];
  const output = newest
    ? newest.kid === null
      ? newest.onward
      : (opened.get(newest.onward) ?? null)
    : undefined;
  const why = !newest
    ? ""
    : !post.piKey
      ? "Encrypted message. There’s no key on my hook."
      : post.piKey.kid !== newest.kid
        ? `Encrypted message. It needs key ${newest.kid}, and I have ${post.piKey.kid}.`
        : "Damaged on the way. I don’t show things I can’t trust.";

  /* ---- Things that fall ---- */
  const place =
    flight === null
      ? { from: at.mouth, to: at.mouth }
      : {
          down: { from: at.hand, to: at.window },
          window: { from: at.window, to: at.window },
          on: { from: at.window, to: at.end },
          back: { from: at.window, to: at.hand },
        }[flight.leg];

  return (
    <div className="ho">
      <div
        ref={building}
        className="ho-building"
        style={
          {
            "--key-up": `${at.mouth}px`,
            "--key-down": `${at.end}px`,
          } as CSSProperties
        }
      >
        <section className="ho-desk" aria-labelledby="ho-title">
          <h1 id="ho-title">The other end of the desk</h1>
          <div className="ho-room" aria-hidden="true">
            <Writer mood={flight ? "gone" : text.trim() ? "holds" : "empty"} />
            <div ref={hand} className="ho-hold">
              <Hands sealed={locked} gone={flight !== null} />
            </div>
            <div ref={mouth} className="ho-mouth" />
          </div>

          <div className="ho-write">
            <label htmlFor="ho-text">What do you want over there?</label>
            <textarea
              id="ho-text"
              value={text}
              maxLength={280}
              rows={3}
              spellCheck={false}
              onChange={(e) => setText(e.target.value)}
            />
          </div>

          <div className="ho-go">
            <div className="ho-send">
              <button type="button" onClick={() => void send(false)}>
                Let go
              </button>
              <button type="button" onClick={() => void send(true)}>
                <span>Let go and </span>ride along
              </button>
            </div>
            <p className="ho-caption" role="status">
              {post.caption}
            </p>
          </div>
          <div className="ho-table">
            <Feet />
            <div className="ho-drawers">
              {drawers.map((d) => (
                <button
                  key={d.kind}
                  type="button"
                  aria-pressed={kind === d.kind}
                  onClick={() => setText(d.text ?? key.key)}
                >
                  <Inside kind={d.kind} />
                  <span>{d.name}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="ho-pack">
            <button
              type="button"
              role="switch"
              aria-checked={locked}
              className="ho-lock"
              onClick={() => setLocked(!locked)}
            >
              <i aria-hidden="true" />
              Seal it
            </button>
            <div className="ho-keys">
              <p>
                Your key: <code>{key.key.slice(0, 6)}…</code>{" "}
                {post.string === "down" ? "(the Pi has it)" : "(up here)"}
              </p>
              <button
                type="button"
                onClick={() => act({ type: "lower", now: still })}
              >
                Let the key down
              </button>
              <button
                type="button"
                onClick={() =>
                  void makeKey().then((k) => {
                    if (kind === "key") setText(k.key);
                    act({ type: "newKey", key: k });
                  })
                }
              >
                Make a new key
              </button>
            </div>
            <p className="ho-label">
              {locked
                ? "Sealed. What leaves the laptop:"
                : "Open. What leaves the laptop:"}
            </p>
            {/* Changes with every key you press, so it isn't announced. */}
            <div className="ho-laptop">
              <p className="ho-payload" data-sealed={locked || undefined}>
                {draft === "failed" && locked
                  ? "Your browser won’t seal on this page. It needs https."
                  : shown || " "}
              </p>
            </div>
          </div>
        </section>

        <section
          ref={office}
          className="ho-office"
          aria-labelledby="ho-office-title"
        >
          <div className="ho-clerkside">
            <h2 id="ho-office-title">The sorting office</h2>
            <p className="ho-says">{him.text}</p>
            <div className="ho-frame">
              <Clerk mood={him.mood} />
              {post.sealedOnly && <b className="ho-sign">Sealed post only</b>}
            </div>
            <div className="ho-orders">
              <button
                type="button"
                onClick={() => act({ type: "improve", now: still })}
              >
                Let him improve the last one
              </button>
              <button
                type="button"
                aria-pressed={post.sealedOnly}
                onClick={() => act({ type: "sealedOnly" })}
              >
                {post.sealedOnly ? "Take the sign down" : "Sealed post only"}
              </button>
            </div>
          </div>
          <div ref={middle} className="ho-window" aria-hidden="true" />
          <div className="ho-files">
            <h3>What the hub sees</h3>
            {last ? (
              <dl key={last.id}>
                <div>
                  <dt>From</dt>
                  <dd>laptop</dd>
                </div>
                <div>
                  <dt>Channel</dt>
                  <dd>desk</dd>
                </div>
                <div>
                  <dt>When</dt>
                  <dd>{last.at}</dd>
                </div>
                <div>
                  <dt>Size</dt>
                  <dd>{last.bytes} bytes</dd>
                </div>
                <div>
                  <dt>Key number</dt>
                  <dd>{last.kid ?? "none, it was open"}</dd>
                </div>
                <div className="ho-content">
                  <dt>Contents</dt>
                  <dd data-sealed={last.kid !== null || undefined}>
                    {last.payload}
                  </dd>
                </div>
                {last.kid !== null && lastSeen !== null && (
                  <div className="ho-content">
                    <dt>Opened with the key you sent him</dt>
                    <dd>{lastSeen}</dd>
                  </div>
                )}
              </dl>
            ) : (
              <p>
                Nothing yet. Every message leaves a card here: who, where, when,
                how big. And what’s in it, if you let him.
              </p>
            )}
            {older.length > 0 && (
              <ul aria-label="Older ones">
                {older.map((l) => {
                  const plain = seen.get(l.payload) ?? null;
                  return (
                    <li key={l.id}>
                      <span>{l.bytes} bytes</span>
                      {plain === null ? "sealed" : `“${short(plain)}”`}
                    </li>
                  );
                })}
              </ul>
            )}
            {last && (
              <button type="button" onClick={() => act({ type: "clear" })}>
                Burn all files
              </button>
            )}
          </div>
        </section>

        <section className="ho-cellar" aria-labelledby="ho-cellar-title">
          <div className="ho-pi">
            <h2 id="ho-cellar-title">The Pi in the cellar</h2>
            <div className="ho-screen">
              <p>$ pull</p>
              <p data-refused={output === null || undefined}>
                {newest ? (output ?? why) : "Nothing here yet."}
              </p>
            </div>
            <Pi
              happy={typeof output === "string"}
              hasKey={post.piKey !== null}
            />
            {newest?.kid && post.string !== "down" && (
              <button
                type="button"
                className="ho-lower"
                onClick={() => act({ type: "lower", now: still })}
              >
                Let the key down
              </button>
            )}
          </div>
          <div ref={bottom} className="ho-basket" aria-hidden="true">
            {newest && !flight && <Capsule sealed={output === null} />}
          </div>
          <div className="ho-truths">
            <h3>The seal is real</h3>
            <p>
              Your browser made it with AES-256-GCM, just now, and the text
              never left this page. Send the same words twice: the scribbles are
              new every time.
            </p>
            <h3>The key stays out of the tube</h3>
            <p>
              Linkwell never gets it. You carry it to each machine yourself:
              copy it over with ssh or a USB stick, or type it in. Send it
              through the channel, and you’ve locked the door and mailed the key
              to the clerk.
            </p>
            <h3>What a seal doesn’t hide</h3>
            <p>
              Who sent it, when, where to and how big. And a lost key opens
              nothing: we can’t help you there, which is rather the point.
            </p>
          </div>
        </section>

        {/* These fall through the whole page, past every floor. */}
        <div
          ref={capsule}
          key={`c${post.flown}`}
          className="ho-capsule"
          data-leg={flight?.leg}
          hidden={!flight}
          aria-hidden="true"
          style={
            {
              "--from": `${place.from}px`,
              "--to": `${place.to}px`,
              "--time": `${flight ? legs[flight.leg] : 0}ms`,
            } as CSSProperties
          }
        >
          <Capsule sealed={flight?.letter.kid != null} />
        </div>
        <div className="ho-string" aria-hidden="true">
          <div className="ho-key" data-down={post.string !== "up" || undefined}>
            <KeyShape />
          </div>
        </div>
      </div>
      <Prompt idea={idea} title="Dig your own tube" />
    </div>
  );
}
