import type { ReactNode } from "react";
import type { Rules } from "./tree-state";

const line = {
  fill: "none",
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

/** Buried between the roots, from the grass down. */
const parts: readonly { name: string; text: ReactNode; art: ReactNode }[] = [
  {
    name: "Your chat page",
    text: "The names, the colours, the conversations, the unread counts. This is the part you design.",
    art: (
      <>
        <rect x="34" y="6" width="52" height="88" rx="9" fill="#121b26" />
        <rect x="40" y="14" width="40" height="70" rx="3" fill="#f4ead2" />
        <path d="M45 22h24v11H45zM45 54h20v11H45z" fill="#8fae66" />
        <path d="M54 38h22v11H54z" fill="#eab765" />
      </>
    ),
  },
  {
    name: "A small server of yours",
    text: "It keeps every friend’s token and does the talking. A page on another website can’t call Linkwell by itself.",
    art: (
      <>
        <path d="M16 40h88v50H16z" fill="#c4523f" />
        <path d="M16 40c0-30 88-30 88 0z" fill="#a33f30" />
        <path d="M16 40h88" stroke="#121b26" strokeWidth="5" />
        <rect x="48" y="32" width="24" height="28" rx="4" fill="#eab765" />
        <path d="M60 42v9" {...line} stroke="#121b26" strokeWidth="6" />
      </>
    ),
  },
  {
    name: "One channel for each conversation",
    text: "You make them in the console. Each keeps its newest 30 messages, or up to 1,000 if you say so.",
    art: (
      <>
        <path d="M12 46h38v44H12zM70 46h38v44H70z" fill="#8c9dab" />
        <path d="M12 58h38v18H12zM70 58h38v18H70z" fill="#5f7a4a" />
        <path
          d="M31 46C31 4 89 4 89 46"
          {...line}
          stroke="#f4ead2"
          strokeWidth="4"
        />
        <path d="M12 46h38M70 46h38" stroke="#c8d2d8" strokeWidth="6" />
      </>
    ),
  },
  {
    name: "Invitation links",
    text: "Also from the console, under “Sharing and members”. A channel can have 20 open at the same time.",
    art: (
      <>
        <path d="M34 4L26 96M86 4L94 96" stroke="#c9a878" strokeWidth="6" />
        <path
          d="M31 22h58M29 46h62M27 70h66"
          {...line}
          stroke="#eab765"
          strokeWidth="9"
        />
      </>
    ),
  },
  {
    name: "A hatch",
    text: "Remove a guest and the token stops working at once. Somebody with an account can also be blocked: no ladder will hold them again.",
    art: (
      <>
        <path d="M14 26h92v64H14z" fill="#7d5738" />
        <path d="M24 36h72v46H24z" fill="#121b26" />
        <path d="M24 36L46 8h56l-6 28z" fill="#a87b52" />
        <path
          d="M44 62c-4-5-12-4-14 1 2 7 11 8 16 4 3 4 12 3 14-4-2-5-10-6-14-1z"
          fill="#c9a878"
        />
      </>
    ),
  },
];

const request = (r: Rules) => `POST /api/v1/channels/{id}/invites
{
  "audience": "${r.audience}",
  "role": "${r.role}",
  "ttlDays": ${r.ttlDays},
  "maxUses": ${r.maxUses},
  "history": "${r.history}",
  "requireApproval": ${r.requireApproval}
}

201 { "invite": { … }, "token": "hubc_…" }

The link: /join#hubc_…`;

export function After({ rules, up }: { rules: Rules; up: number }) {
  return (
    <section className="th-after" aria-labelledby="th-after-title">
      <svg
        className="th-root"
        viewBox="0 0 1440 1200"
        preserveAspectRatio="xMidYMin slice"
        aria-hidden="true"
      >
        <path
          d="M640-20C660 120 560 160 420 220S120 300 20 420M700-20C720 160 690 260 730 420S700 760 735 890M790-20C800 120 930 170 1060 210S1330 270 1460 420M720 300C780 420 900 440 960 560M712 560C640 660 520 660 420 780"
          {...line}
          stroke="#4a382e"
          strokeWidth="34"
        />
        <path
          d="M420 220C360 300 380 380 330 470M1060 210C1130 290 1100 360 1170 430M960 560C1040 600 1060 680 1140 720M420 780C360 800 330 870 250 880"
          {...line}
          stroke="#4a382e"
          strokeWidth="16"
        />
      </svg>
      <h2 id="th-after-title">What’s under the tree</h2>
      <ol className="th-parts">
        {parts.map(({ name, text, art }) => (
          <li key={name}>
            <svg viewBox="0 0 120 100" aria-hidden="true">
              {art}
            </svg>
            <div>
              <h3>{name}</h3>
              <p>{text}</p>
            </div>
          </li>
        ))}
      </ol>
      <div className="th-wire">
        <h3>The ladder you just made</h3>
        <p>
          As a request, sent by your account. A device token can’t make one. The
          answer shows the token once; after that even you can’t look it up.
          (Accounts are by invitation too. Your guests don’t need one.)
        </p>
        <pre tabIndex={0} aria-label="Your ladder as a request">
          {request(rules)}
        </pre>
        <p>
          {up > 0
            ? `Pulling it up doesn’t throw anybody out. The ${up === 1 ? "one" : up} up there stay${up === 1 ? "s" : ""} until you open the hatch.`
            : "Pulling it up doesn’t throw anybody out. That’s what the hatch is for."}
        </p>
      </div>
    </section>
  );
}
