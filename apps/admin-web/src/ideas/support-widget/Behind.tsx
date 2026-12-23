import {
  berry,
  brass,
  cream,
  deep,
  ink,
  sea,
  Sock,
  TheKey,
  vanilla,
  wine,
} from "./kiosk-cast";
import { nameOf } from "./kiosk-lines";
import { visible, type Kiosk } from "./kiosk-state";

/** Four pictures from above that share one floor and one wire. */
const Browser = () => (
  <>
    <path d="M0 0h300v200H0z" fill="#d6a56c" />
    <path
      d="M0 40h300M0 80h300M0 120h300M0 160h300"
      stroke="#c08c55"
      strokeWidth="3"
    />
    {/* Mrs Klink, Mr Plum and Captain Greta, as the gull knows them. */}
    <circle cx="92" cy="54" r="38" fill="#e8bd77" />
    <circle
      cx="92"
      cy="54"
      r="19"
      fill="#f0cf96"
      stroke={berry}
      strokeWidth="6"
    />
    <ellipse cx="186" cy="106" rx="27" ry="17" fill="#5b8a8c" />
    <circle cx="186" cy="102" r="16" fill="#e8b79a" />
    <path
      d="M176 96q10-8 21 1M175 102q11-7 23 1"
      fill="none"
      stroke="#7d6470"
      strokeWidth="2.6"
    />
    <path
      d="M58 158q34-34 68 0-34 26-68 0z"
      fill={ink}
      stroke={cream}
      strokeWidth="4"
    />
    <path d="M112 146q24-18 34-4-10 12-30 12z" fill={sea} />
    <path
      d="M212 102h88"
      stroke={ink}
      strokeWidth="4"
      strokeDasharray="3 9"
      strokeLinecap="round"
    />
  </>
);
const Server = () => (
  <>
    <path d="M0 0h300v200H0z" fill="#d6a56c" />
    <path d="M36 0h228v200H36z" fill={vanilla} />
    <path d="M36 0v78M36 126v74" stroke={berry} strokeWidth="16" />
    <path d="M264 0v88M264 116v84" stroke={deep} strokeWidth="16" />
    <path
      d="M0 102h112M190 102h110"
      stroke={ink}
      strokeWidth="4"
      strokeDasharray="3 9"
      strokeLinecap="round"
    />
    <rect x="112" y="70" width="78" height="62" rx="4" fill={cream} />
    <path d="M151 70v62" stroke="#d9cba6" strokeWidth="4" />
    <path
      d="M122 84h20M122 98h16M122 112h20M160 84h20M160 98h18M160 112h12"
      stroke={berry}
      strokeWidth="4"
      strokeLinecap="round"
    />
    <g transform="translate(222 22) scale(.62)">
      <TheKey />
    </g>
  </>
);
const Hub = () => (
  <>
    <path d="M0 0h300v200H0z" fill={sea} />
    <path
      d="M20 26h50M230 36h44M30 172h44M216 176h60"
      stroke="#8dbcc3"
      strokeWidth="5"
      strokeLinecap="round"
    />
    <path d="M0 102h300" stroke={ink} strokeWidth="4" strokeLinecap="round" />
    <rect x="70" y="42" width="160" height="120" rx="10" fill={ink} />
    {[berry, brass, "#7fa35a"].map((color, i) => (
      <g key={color} transform={`translate(${84 + i * 47} 56)`}>
        <rect width="38" height="92" rx="4" fill="#523743" />
        <path
          d="M6 82h26M6 70h26M6 58h26M6 46h26"
          stroke={color}
          strokeWidth="7"
        />
        <path d="M6 34h26" stroke={color} strokeWidth="7" />
      </g>
    ))}
  </>
);
const You = () => (
  <>
    <path d="M0 0h300v200H0z" fill="#d6a56c" />
    <path
      d="M0 40h300M0 80h300M0 120h300M0 160h300"
      stroke="#c08c55"
      strokeWidth="3"
    />
    <path
      d="M0 102h88"
      stroke={ink}
      strokeWidth="4"
      strokeDasharray="3 9"
      strokeLinecap="round"
    />
    <rect x="70" y="50" width="190" height="104" rx="50" fill="#dfe5e1" />
    <rect x="80" y="60" width="170" height="84" rx="41" fill="#a9d0d0" />
    <circle cx="116" cy="102" r="27" fill="#e3a684" />
    <path d="M97 102a24 24 0 1 1 48 0q-24 14-48 0z" fill={berry} />
    <path
      d="M104 92q16-14 34-2"
      stroke="#d0678a"
      strokeWidth="5"
      fill="none"
      strokeLinecap="round"
    />
    <path
      d="M202 84h54M202 122h50"
      stroke="#e3a684"
      strokeWidth="17"
      strokeLinecap="round"
    />
    <path d="M236 122h22" stroke={sea} strokeWidth="19" strokeLinecap="round" />
    <rect x="160" y="60" width="18" height="84" fill="#a9743f" />
    <rect x="158" y="88" width="22" height="34" rx="4" fill={ink} />
    <rect x="162" y="93" width="14" height="24" fill={vanilla} />
  </>
);

const parts = [
  {
    title: "The bubble",
    text: "A small script on your website. It knows its visitor by a number and talks only to your server.",
    Art: Browser,
  },
  {
    title: "Your small server",
    text: "It keeps the key, notes who has which line and from where they may read, and slows down gulls.",
    Art: Server,
  },
  {
    title: "Linkwell",
    text: "Three chat channels that you make in the console. Each keeps its newest 30 messages, or as many as you say.",
    Art: Hub,
  },
  {
    title: "You",
    text: "The Linkwell chat on your phone, with an access of its own. Nothing to build here. Mind the water.",
    Art: You,
  },
];

export function Behind({ k }: { k: Kiosk }) {
  // The newest thing the chosen customer said, or somebody else if they left.
  const from = [k.lines[k.sel], ...k.lines].find((l) => l.who) ?? k.lines[0];
  const no = k.lines.indexOf(from) + 1;
  const said = JSON.stringify(
    visible(from).findLast((n) => n.from !== "you")?.text ?? "Hello?",
  );
  return (
    <section className="bk-plan" aria-labelledby="bk-plan-title">
      <h2 id="bk-plan-title">Without the roof, it’s four things and a wire</h2>
      <ol>
        {parts.map(({ title, text, Art }) => (
          <li key={title}>
            <svg viewBox="0 0 300 200" aria-hidden="true">
              <Art />
            </svg>
            <h3>{title}</h3>
            <p>{text}</p>
          </li>
        ))}
      </ol>
      <div className="bk-both">
        <div>
          <h3>One sentence, both sides of the wall</h3>
          <p>
            {from.who ? `${nameOf(from.who)} said this` : "A visitor said this"}{" "}
            up there. First you see all that leaves the browser, then what your
            server makes of it, with the key. The first address is yours to
            choose.
          </p>
          <svg viewBox="-60 -50 120 78" aria-hidden="true">
            <g transform="translate(-28 0)">
              <Sock color={wine} />
            </g>
            <path
              d="M0-46v68"
              stroke={berry}
              strokeWidth="4"
              strokeDasharray="2 9"
              strokeLinecap="round"
            />
            <g transform="translate(28 0) scale(-1 1)">
              <Sock color={wine} />
            </g>
          </svg>
        </div>
        <figure>
          <figcaption>In front: browser to your server</figcaption>
          <pre tabIndex={0} aria-label="What the browser sends">
            {`POST /support/messages
Cookie: visitor=7c21…

{ "text": ${said} }`}
          </pre>
        </figure>
        <figure>
          <figcaption>Round the back: your server to Linkwell</figcaption>
          <pre tabIndex={0} aria-label="What your server sends">
            {`POST /api/v1/channels/{support-${no}}/messages
Authorization: Bearer <the key>

{ "payload": { "text": ${said} } }`}
          </pre>
        </figure>
      </div>
    </section>
  );
}
