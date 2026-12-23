import type { ReactNode } from "react";
import type { Deed } from "./ward-state";
import { wears } from "./Montague";

const ink = "#17332c";
const art = (children: ReactNode) => (
  <svg viewBox="0 0 60 60" aria-hidden="true">
    {children}
  </svg>
);

/** What lies on the trolley. */
export const tools: readonly { deed: Deed; art: ReactNode }[] = [
  {
    deed: "feed",
    art: art(
      <>
        <path d="M10 30h40q-2 24-20 24T10 30z" fill={wears.disk} />
        <path
          d="M15 8l18 2-3 20H12zM34 6l14 5-6 19H31z"
          fill="#fff"
          stroke={ink}
          strokeWidth="2.500"
          strokeLinejoin="round"
        />
        <path
          d="M18 15l10 1M17 21l10 1M38 14l6 2M37 20l5 2"
          stroke="#7d8f88"
          strokeWidth="2.500"
        />
        <path d="M7 30h46" stroke={ink} strokeWidth="5" strokeLinecap="round" />
      </>,
    ),
  },
  {
    deed: "run",
    art: art(
      <>
        <path
          d="M6 44q0-18 14-16l24 8q10 2 10 10v4H8q-2 0-2-6z"
          fill={wears.load}
        />
        <path d="M6 47h48v5H8z" fill={ink} />
        <path
          d="M20 28q2 12 20 7"
          fill="none"
          stroke="#e9c48c"
          strokeWidth="5"
        />
        <path
          d="M22 18h22M14 10h20"
          stroke={ink}
          strokeWidth="3"
          strokeLinecap="round"
        />
      </>,
    ),
  },
  {
    deed: "tell",
    art: art(
      <>
        <path d="M8 12h44v38H8z" fill="#fff" stroke={ink} strokeWidth="3" />
        <path d="M13 17h34v22H13z" fill={wears.mem} />
        <path d="M13 39l12-13 8 8 5-5 9 10z" fill="#c993bd" />
        <circle cx="39" cy="23" r="3.500" fill="#f4e3a8" />
        <path d="M20 45h20" stroke={ink} strokeWidth="2.500" />
      </>,
    ),
  },
  {
    deed: "clock",
    art: art(
      <>
        <path
          d="M18 48l-5 7M42 48l5 7"
          stroke={ink}
          strokeWidth="4"
          strokeLinecap="round"
        />
        <circle cx="19" cy="14" r="7" fill="#b08d4f" />
        <circle cx="41" cy="14" r="7" fill="#b08d4f" />
        <circle cx="30" cy="33" r="20" fill="#c9564a" />
        <circle cx="30" cy="33" r="14" fill="#fff" />
        <path
          d="M30 24v9l6 4"
          stroke={ink}
          strokeWidth="3"
          fill="none"
          strokeLinecap="round"
        />
      </>,
    ),
  },
  {
    deed: "rotate",
    art: art(
      <>
        <rect x="18" y="18" width="24" height="26" rx="4" fill="#dccfad" />
        <circle cx="30" cy="31" r="7" fill={ink} />
        <path
          d="M8 38A24 24 0 0 1 46 12M52 22a24 24 0 0 1-38 26"
          fill="none"
          stroke={ink}
          strokeWidth="4"
          strokeLinecap="round"
        />
        <path d="M48 5v11H37zM12 55V44h11z" fill={ink} />
      </>,
    ),
  },
  {
    deed: "nose",
    art: art(
      <>
        <circle cx="30" cy="30" r="23" fill="#4f9a76" />
        <circle cx="30" cy="30" r="17" fill="#ece2c6" />
        <path
          d="M24 25a9 9 0 1 0 12 0M30 19v11"
          fill="none"
          stroke={ink}
          strokeWidth="4"
          strokeLinecap="round"
        />
      </>,
    ),
  },
];
