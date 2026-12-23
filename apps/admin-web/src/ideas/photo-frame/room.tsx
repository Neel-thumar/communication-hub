import { GooseHead, GranHead, ink, white } from "./faces";
import { Campsite } from "./scene";
import { hasThumb, type Key, type Mood, type Photo } from "./replies";

const teal = "#3f7473";
const deep = "#2f5a5a";
const plum = "#9a5a72";
const cream = "#f4e4c8";
const mustard = "#dba43f";
const tomato = "#b8452a";
const round = {
  fill: "none",
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

/** What is on the lens instead of in front of it. */
export function OnLens({ thumb, goose }: { thumb: boolean; goose: boolean }) {
  if (!thumb && !goose) return null;
  return (
    <svg viewBox="0 0 400 300" className="pf-lens-extra" aria-hidden="true">
      {thumb && (
        <>
          <path
            fill="#c98a5e"
            d="M288 320Q296 236 340 214Q384 204 430 236V320Z"
          />
          <path
            fill="#efc9a6"
            d="M306 262Q312 230 340 226Q356 226 352 246Q340 262 318 280Q302 282 306 262Z"
          />
        </>
      )}
      {goose && (
        <>
          <path
            fill={white}
            d="M96 320Q110 250 140 220L262 214Q300 250 312 320Z"
          />
          <g transform="translate(200 158) scale(6.2)">
            <GooseHead cross />
          </g>
        </>
      )}
    </svg>
  );
}

/** Exactly the crop that was in the viewfinder, thumb included. */
export function Picture({ photo }: { photo: Photo }) {
  return (
    <span className="pf-picture">
      <Campsite look={photo.look} crop={photo.crop} />
      <OnLens thumb={hasThumb(photo.crop)} goose={photo.goose} />
    </span>
  );
}

const heart = "M0 11Q-15 1 -12 -7Q-6 -15 0 -6Q6 -15 12 -7Q15 1 0 11Z";
const handset =
  "M-13 -6Q0 -16 13 -6L11 2L5 1L4 -4Q0 -6 -4 -4L-5 1L-11 2ZM-8 5H8L11 13H-11Z";

/** The two keys, as a sticker on your camera. */
export function Answer({ k }: { k: Key }) {
  return (
    <svg viewBox="-24 -24 48 48" className="pf-answer" aria-hidden="true">
      <circle r="23" fill={cream} />
      <path
        fill={k === "heart" ? tomato : ink}
        transform="scale(1.15)"
        d={k === "heart" ? heart : handset}
      />
    </svg>
  );
}

export function Envelope() {
  return (
    <svg viewBox="0 0 64 44" aria-hidden="true">
      <rect width="64" height="44" rx="4" fill={cream} />
      <path {...round} stroke="#b08f62" strokeWidth="2.5" d="M3 3L32 26L61 3" />
      <circle cx="32" cy="26" r="9" fill={tomato} />
      <path
        fill={cream}
        d="M28 25h8v6h-8ZM29.5 25v-2q2.5 -4 5 0v2h-1.500v-2h-2v2Z"
      />
    </svg>
  );
}

export function Grandma({
  mood,
  pressed,
  weeks,
  gone,
  dark,
}: {
  mood: Mood;
  pressed: { n: number; key: Key } | null;
  weeks: number;
  gone: boolean;
  /** Nothing to look at on the wall. */
  dark: boolean;
}) {
  // It grows by a row of pattern a week, until it reaches the carpet.
  const rows = Math.min(weeks, 4);
  const knitting = (x: number, y: number) => (
    <g transform={`translate(${x} ${y})`}>
      <path fill={plum} d={`M-34 0H34V${26 + rows * 14}H-34Z`} />
      {Array.from({ length: rows + 1 }, (_, i) => (
        <path
          key={i}
          {...round}
          stroke={i % 2 ? mustard : cream}
          strokeWidth="4"
          d={`M-30 ${15 + i * 14}l7.5 -6l7.5 6l7.5 -6l7.5 6l7.5 -6l7.5 6l7.5 -6l7.5 6`}
        />
      ))}
      <path
        {...round}
        stroke="#c9a46a"
        strokeWidth="5"
        d="M-52 -14L40 4M52 -14L-40 4"
      />
      <circle cx="-52" cy="-14" r="5" fill={tomato} />
      <circle cx="52" cy="-14" r="5" fill={tomato} />
    </g>
  );
  return (
    <svg viewBox="0 0 300 330" className="pf-gran" aria-hidden="true">
      <path
        stroke="#4a2816"
        strokeWidth="13"
        strokeLinecap="round"
        d="M62 300L54 322M238 300L246 322"
      />
      <path
        fill={deep}
        d="M34 128Q24 34 84 26H216Q276 34 266 128L256 300H44Z"
      />
      <path
        fill={teal}
        d="M52 128Q44 48 92 44H208Q256 48 248 128L240 290H60Z"
      />
      {/* Crocheted, so that nobody's hair touches the chair. */}
      <path
        fill={cream}
        d="M96 44H204V84q-9 11 -18 0q-9 11 -18 0q-9 11 -18 0q-9 11 -18 0q-9 11 -18 0q-9 11 -18 0Z"
      />
      {gone ? (
        <>
          <path fill="#4c8584" d="M58 214H242V262H58Z" />
          {knitting(150, 216)}
        </>
      ) : (
        <>
          <path
            {...round}
            stroke="#efc49f"
            strokeWidth="17"
            d="M116 282V306M184 282V306"
          />
          <path
            {...round}
            stroke={tomato}
            strokeWidth="15"
            d="M106 318h16M178 318h16"
          />
          <path fill="#6d5a86" d="M74 236H226L218 296H82Z" />
          <path fill={mustard} d="M78 250Q72 160 150 156T222 250Z" />
          <path fill={cream} d="M126 160L150 190L174 160Z" />
          <g className="pf-gran-head" data-mood={mood}>
            <g transform="translate(75 26)">
              <GranHead mood={mood} look={dark ? [0, 6] : [5, -5]} />
            </g>
          </g>
          {knitting(146, 236)}
          <path
            {...round}
            stroke="#c48e30"
            strokeWidth="23"
            d="M88 196Q78 226 104 232"
          />
          <circle cx="110" cy="230" r="12" fill="#efc49f" />
        </>
      )}
      <path
        fill={deep}
        d="M22 196a20 20 0 0 1 40 0V300H28ZM238 196a20 20 0 0 1 40 0L272 300H238Z"
      />
      {/* Two keys on the armrest: the whole interface. */}
      <path fill="#4a2816" d="M214 176H292V198H214Z" />
      {(["heart", "ring"] as const).map((key, i) => (
        <g
          key={key}
          transform={`translate(${234 + i * 38} ${pressed?.key === key ? 168 : 163})`}
        >
          <path
            fill={key === "heart" ? tomato : cream}
            d="M-16 10V-6a8 8 0 0 1 8 -8H8a8 8 0 0 1 8 8V10Z"
          />
          <path
            fill={key === "heart" ? cream : ink}
            transform="translate(0 -1) scale(.72)"
            d={key === "heart" ? heart : handset}
          />
        </g>
      ))}
      {!gone && (
        <g key={pressed?.n ?? 0} className={pressed ? "pf-slap" : undefined}>
          <path
            {...round}
            stroke="#c48e30"
            strokeWidth="23"
            d="M212 196Q222 226 196 232"
          />
          <circle cx="190" cy="230" r="12" fill="#efc49f" />
        </g>
      )}
    </svg>
  );
}

/** 1200 watts of character. */
export function Hoover({ on }: { on: boolean }) {
  return (
    <svg
      viewBox="0 0 130 130"
      className="pf-hoover"
      data-on={on || undefined}
      aria-hidden="true"
    >
      <path
        {...round}
        stroke={ink}
        strokeWidth="9"
        d="M88 62Q112 54 108 24Q102 6 84 14"
      />
      <path {...round} stroke="#8d9a9a" strokeWidth="7" d="M84 14L30 112" />
      <path fill={ink} d="M4 112H46V122H4Z" />
      <path fill={tomato} d="M34 78Q36 50 74 50T114 82V112H34Z" />
      <path fill={cream} d="M34 94H114V101H34Z" />
      <circle cx="50" cy="116" r="10" fill={ink} />
      <circle cx="100" cy="116" r="10" fill={ink} />
      {on ? (
        <>
          {[64, 88].map((x) => (
            <g key={x}>
              <ellipse cx={x} cy="72" rx="8" ry="9.5" fill={white} />
              <circle cx={x - 2} cy="74" r="4.6" fill={ink} />
              <circle cx={x - 0.6} cy="72.4" r="1.5" fill={white} />
            </g>
          ))}
          <path
            {...round}
            stroke={ink}
            strokeWidth="3.4"
            d="M56 58l12 4M96 58l-12 4"
          />
          <path fill={ink} d="M66 85H86a10 6 0 0 1 -20 0Z" />
        </>
      ) : (
        <path
          {...round}
          stroke={ink}
          strokeWidth="3.4"
          d="M57 73q7 6 14 0M81 73q7 6 14 0M71 86q5 4 10 0"
        />
      )}
    </svg>
  );
}

/** Seventies wallpaper. One tile, drawn once. */
export function Wallpaper() {
  return (
    <svg className="pf-paper" aria-hidden="true">
      <defs>
        <pattern
          id="pf-paper"
          width="96"
          height="112"
          patternUnits="userSpaceOnUse"
        >
          <path
            fill="#bf7e45"
            d="M48 2Q86 34 48 66Q10 34 48 2ZM0 58Q38 90 0 122Q-38 90 0 58ZM96 58Q134 90 96 122Q58 90 96 58ZM0 -54Q38 -22 0 10Q-38 -22 0 -54ZM96 -54Q134 -22 96 10Q58 -22 96 -54Z"
          />
          <path
            fill="#d0935a"
            d="M48 16Q70 36 48 56Q26 36 48 16ZM0 72Q22 92 0 112Q-22 92 0 72ZM96 72Q118 92 96 112Q74 92 96 72Z"
          />
          <circle cx="48" cy="38" r="6" fill="#bf7e45" />
          <circle cx="0" cy="94" r="6" fill="#bf7e45" />
          <circle cx="96" cy="94" r="6" fill="#bf7e45" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#pf-paper)" />
    </svg>
  );
}
