import { memo, type ReactNode } from "react";
import {
  order,
  place,
  SCENE,
  type Box,
  type Crop,
  type Look,
  type Thing,
} from "./map";
import { Face, GooseHead, GranHead, ink, white } from "./faces";

const cream = "#f4e4c8";
const tomato = "#c2512f";
const mustard = "#dba43f";
const teal = "#3f7473";
const wood = "#7d5236";
const lake = "#7db0b3";
const ripple = "#a9cecb";
const grass = "#b0b56c";
const skin = ["#e2aa80", "#c98a5e", "#efc49f"] as const;

const round = {
  fill: "none",
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

/* Every figure is drawn in its own box from map.ts: 0,0 is the top left. */

function Gull() {
  return (
    <>
      <path
        fill={white}
        d="M8 30Q30 6 52 30Q66 4 104 12Q84 22 72 38Q64 50 46 46Q26 44 8 30Z"
      />
      <path fill="#8d9a9a" d="M104 12Q84 10 70 26L76 34Q86 20 104 12Z" />
      <circle cx="26" cy="29" r="2.6" fill={ink} />
      <path fill={mustard} d="M10 28L-6 34L12 36Z" />
      <path {...round} stroke="#a8492c" strokeWidth="9" d="M-4 40q8 12 22 8" />
      <path {...round} stroke="#a8492c" strokeWidth="3" d="M18 48q8 3 8 12" />
    </>
  );
}

function Monster({ look }: { look: Look }) {
  if (!look.monster)
    return (
      <g fill="none" stroke={white} strokeWidth="3">
        <circle cx="16" cy="22" r="7" />
        <circle cx="38" cy="14" r="10" />
        <circle cx="57" cy="24" r="5" />
      </g>
    );
  return (
    <>
      <path fill="#5f8a63" d="M96 116Q100 70 124 74Q148 78 150 116Z" />
      <path
        fill="#4d7553"
        d="M110 78l8 -12l8 9l9 -7l4 14ZM150 116q2 -22 16 -14l-4 14Z"
      />
      <path
        {...round}
        stroke="#5f8a63"
        strokeWidth="30"
        d="M58 116Q66 78 46 44"
      />
      <ellipse cx="42" cy="32" rx="34" ry="24" fill="#5f8a63" />
      <path fill="#7a4a5a" d="M54 10Q70 -6 76 8Q88 14 74 22Q60 24 54 10Z" />
      <Face x={38} y={26} s={0.5} mood="smug" look={[2, 2]} brow="#355239" />
      {[0, 1, 2, 3, 4].map((i) => (
        <circle
          key={i}
          cx={42 + i * 7}
          cy={66 + Math.abs(i - 2) * -2.5}
          r="4.4"
          fill={white}
        />
      ))}
      <path
        {...round}
        stroke={ripple}
        strokeWidth="5"
        d="M22 116H86M90 118H166"
      />
    </>
  );
}

function Raft() {
  const kid = (x: number, hat: ReactNode, shirt: string) => (
    <g transform={`translate(${x} 62)`}>
      <path fill={shirt} d="M-17 88V42Q-17 28 0 28T17 42V88Z" />
      <path
        {...round}
        stroke={white}
        strokeWidth="5"
        d="M-15 50H15M-15 64H15M-15 78H15"
      />
      <circle cy="12" r="20" fill={skin[2]} />
      {hat}
      <Face x={0} y={12} s={0.42} mood="glad" look={[3, 1]} />
    </g>
  );
  return (
    <>
      <path
        d="M122 4V156"
        stroke={wood}
        strokeWidth="8"
        strokeLinecap="round"
      />
      <path
        fill={white}
        d="M126 12L204 26Q220 72 210 122q-7 9 -14 0q-7 9 -14 0q-7 9 -14 0q-7 9 -14 0q-7 9 -14 0q-7 8 -14 2Z"
      />
      <path
        fill="none"
        stroke={tomato}
        strokeWidth="6"
        d="M128 30L208 43M127 100L213 104M146 17V122M196 26V122"
        opacity="0.85"
      />
      {[
        [164, 60],
        [184, 78],
        [160, 84],
      ].map(([x, y]) => (
        <g key={y}>
          <path
            {...round}
            stroke={teal}
            strokeWidth="2.4"
            d={`M${x! - 4} ${y! + 4}L${x} ${y! - 6}L${x! + 5} ${y! + 4}`}
          />
          <circle cx={x! - 4} cy={y! + 6} r="4" fill={tomato} />
          <circle cx={x! + 5} cy={y! + 6} r="4" fill={tomato} />
        </g>
      ))}
      {/* The gravy stain. */}
      <path
        fill={wood}
        opacity="0.55"
        d="M176 92q8 -7 12 0q8 6 -2 8q-12 2 -10 -8Z"
      />
      {kid(
        38,
        <path fill="#9fb0b0" d="M-21 7Q-20 -15 0 -15T21 7ZM-29 5H29V10H-29Z" />,
        teal,
      )}
      {kid(
        84,
        <path
          fill="#6b3a22"
          d="M-20 10Q-24 -12 0 -12T20 10Q12 -2 0 -2T-20 10Z"
        />,
        tomato,
      )}
      <path {...round} stroke={wood} strokeWidth="6" d="M16 84L-2 172" />
      <path fill={wood} d="M-9 166l14 3l-6 26l-10 -3Z" />
      <path
        fill="#a97245"
        d="M6 146H212a10 10 0 0 1 0 20H6a10 10 0 0 1 0 -20Z"
      />
      <path fill="#8d5c37" d="M14 162H204a9 9 0 0 1 0 18H14a9 9 0 0 1 0 -18Z" />
      <path
        {...round}
        stroke={cream}
        strokeWidth="4"
        d="M52 144V182M168 144V182"
      />
      <path
        {...round}
        stroke={ripple}
        strokeWidth="5"
        d="M-8 190H64M84 192H176M190 188H226"
      />
    </>
  );
}

function Ron({ look }: { look: Look }) {
  if (look.ronUnder)
    return (
      <>
        <path
          {...round}
          stroke={tomato}
          strokeWidth="8"
          d="M50 42V12Q50 4 42 4"
        />
        <path stroke={white} strokeWidth="8" d="M50 14v8" />
        <path
          {...round}
          stroke={ripple}
          strokeWidth="5"
          d="M10 44H72M28 50H58"
        />
      </>
    );
  return (
    <>
      <path fill={skin[0]} d="M22 100Q24 58 68 56T114 100Z" />
      <path
        {...round}
        stroke="#c98a5e"
        strokeWidth="4"
        d="M50 76q8 6 16 0M72 76q8 6 16 0"
      />
      {/* Arms go where they are needed most. */}
      <path
        {...round}
        stroke={skin[0]}
        strokeWidth="17"
        d="M26 82Q14 96 30 102M110 82Q122 96 106 102"
      />
      <circle cx="68" cy="31" r="26" fill={skin[0]} />
      <path
        fill="#6b3a22"
        d="M42 34q-6 -10 2 -16q2 8 2 16ZM94 34q6 -10 -2 -16q-2 8 -2 16Z"
      />
      <path {...round} stroke={teal} strokeWidth="4" d="M43 18Q68 6 93 18" />
      <rect
        x="50"
        y="4"
        width="36"
        height="15"
        rx="7"
        fill={ripple}
        stroke={teal}
        strokeWidth="4"
      />
      <Face x={68} y={30} s={0.48} mood="worried" look={[5, 1]} />
      <path
        fill="#6b3a22"
        d="M52 44Q60 36 68 42Q76 36 84 44Q76 49 68 46Q60 49 52 44Z"
      />
      <path fill={lake} d="M8 94H128V110H8Z" />
      <path
        {...round}
        stroke={ripple}
        strokeWidth="5"
        d="M10 96H44M56 100H84M96 95H126"
      />
    </>
  );
}

function Duck() {
  return (
    <>
      <path
        fill={cream}
        d="M8 40Q-4 26 4 22Q22 34 40 32Q56 30 66 38Q74 60 40 60Q12 60 8 40Z"
      />
      <path fill={tomato} d="M4 34Q22 34 34 32L36 60Q12 60 8 44Z" />
      <g fill={white}>
        <circle cx="15" cy="42" r="3" />
        <circle cx="26" cy="38" r="3" />
        <circle cx="23" cy="51" r="3" />
        <circle cx="32" cy="48" r="3" />
      </g>
      <path {...round} stroke={white} strokeWidth="2.5" d="M34 34q6 6 2 12" />
      <circle cx="58" cy="20" r="16" fill="#4f7a5c" />
      <path fill={mustard} d="M70 16Q84 18 80 26Q72 28 68 24Z" />
      <circle cx="61" cy="16" r="4.6" fill={white} />
      <circle cx="62.4" cy="16.4" r="2.5" fill={ink} />
      <path {...round} stroke={ink} strokeWidth="2.6" d="M56 9l10 1" />
      <path {...round} stroke={ripple} strokeWidth="5" d="M2 62H34M46 63H76" />
    </>
  );
}

function Car({ look }: { look: Look }) {
  const at = [
    "translate(8 34) rotate(-9 110 60)",
    "translate(-14 62) rotate(-15 110 60)",
  ][look.car];
  if (look.car === 2)
    return (
      <>
        <path fill="#c98f2e" d="M30 62Q42 32 60 30H160Q178 32 190 62Z" />
        <path
          fill="#dcebe6"
          d="M48 62Q56 42 66 42H104V62ZM112 42H154Q168 44 174 62H112Z"
        />
        <path fill={wood} d="M62 24H162V30H62Z" />
        <rect x="104" y="4" width="46" height="21" rx="4" fill={tomato} />
        {/* The new tenant. */}
        <ellipse cx="80" cy="18" rx="15" ry="10" fill="#6f9a4d" />
        <circle cx="73" cy="7" r="6" fill="#6f9a4d" />
        <circle cx="87" cy="7" r="6" fill="#6f9a4d" />
        <path fill={ink} d="M66 5h13v5q-6 5 -13 0ZM81 5h13v5q-7 5 -13 0Z" />
        <path fill={lake} d="M0 58H210V74H0Z" />
        <path
          {...round}
          stroke={ripple}
          strokeWidth="5"
          d="M8 60H84M100 64H150M164 59H206"
        />
      </>
    );
  return (
    <>
      <g transform={at}>
        <rect x="70" y="-24" width="50" height="22" rx="4" fill={tomato} />
        <rect x="124" y="-18" width="36" height="16" rx="4" fill={teal} />
        <path
          {...round}
          stroke={cream}
          strokeWidth="3"
          d="M84 -24V-2M106 -24V-2"
        />
        <path stroke={wood} strokeWidth="6" d="M58 0H172" />
        <path
          fill={mustard}
          d="M6 40Q8 32 40 30L62 6Q66 2 74 2H176Q186 2 190 12L202 40V66H6Z"
        />
        <path fill="#dcebe6" d="M56 30L72 11H108V30ZM116 11H172L182 30H116Z" />
        <path fill="#c98f2e" d="M6 46H202V54H6Z" />
        <circle cx="14" cy="42" r="6" fill={white} />
        {[50, 158].map((x) => (
          <g key={x}>
            <circle cx={x} cy="66" r="19" fill={ink} />
            <circle cx={x} cy="66" r="9" fill={cream} />
          </g>
        ))}
        <path {...round} stroke={ink} strokeWidth="3" d="M126 40h12" />
      </g>
      <path
        fill={lake}
        d={
          look.car === 0
            ? "M-26 118V92Q30 84 70 100Q84 108 92 116Q40 128 -26 118Z"
            : "M-40 118V76Q50 66 110 92Q130 102 132 112Q60 130 -40 118Z"
        }
      />
      <path
        {...round}
        stroke={ripple}
        strokeWidth="5"
        d={look.car === 0 ? "M-8 94Q34 90 66 102" : "M-8 78Q60 74 108 94"}
      />
    </>
  );
}

function Jumper() {
  return (
    <>
      <path d="M8 0V100" stroke={wood} strokeWidth="7" strokeLinecap="round" />
      <circle cx="8" cy="0" r="6" fill={mustard} />
      <path
        fill="#9a5a72"
        d="M12 12L34 6Q44 16 56 8L80 16L96 60L80 66L70 42L72 84L16 90L18 46Z"
      />
      <path
        {...round}
        stroke={cream}
        strokeWidth="5"
        d="M19 56l9 -7l9 7l9 -7l9 7l9 -7l6 5"
      />
      <path {...round} stroke={mustard} strokeWidth="5" d="M18 72L70 67" />
      <path
        {...round}
        stroke="#7a4256"
        strokeWidth="4"
        d="M34 7Q45 18 56 9M17 88L72 82M81 65L95 59"
      />
      {/* One sleeve is longer than the other. It always is. */}
      <path fill="#9a5a72" d="M12 14L-6 58L8 62L20 40Z" />
    </>
  );
}

function Arthur({ look }: { look: Look }) {
  const scoops = look.ice === 0 ? 3 : look.ice === 1 ? 5 : 0;
  const flavours = ["#e8b7a6", cream, "#8a5a3c", "#b9cf9f", "#e8b7a6"];
  return (
    <>
      <path fill={teal} d="M12 96Q14 78 44 78T76 100V160H12Z" />
      <path fill={cream} d="M36 80L44 92L52 80Z" />
      <path fill="#a58a62" d="M14 156H74V178H50V166H40V178H14Z" />
      <path
        {...round}
        stroke={skin[1]}
        strokeWidth="11"
        d="M26 178V190M62 178V190"
      />
      <path {...round} stroke={wood} strokeWidth="8" d="M18 196h13M57 196h13" />
      <circle cx="45" cy="50" r="28" fill={skin[1]} />
      <path fill={white} d="M18 56Q22 82 45 82T72 56Q66 66 45 66T18 56Z" />
      <Face
        x={45}
        y={48}
        s={0.5}
        mood={look.ice === 3 ? "worried" : "sly"}
        look={look.ice === 3 ? [5, 5] : [-5, 0]}
      />
      <path fill="#d9bd7a" d="M6 32Q45 18 84 32Q80 40 45 38T6 32Z" />
      <path fill="#d9bd7a" d="M24 30Q24 8 45 8T66 30Z" />
      <path fill={tomato} d="M24 30Q24 24 25 21H65Q66 24 66 30Q45 26 24 30Z" />
      {look.ice === 2 && (
        <>
          <path
            fill="#e8b7a6"
            d="M26 14Q28 -4 45 -4T64 14Q68 24 60 24Q58 16 52 18Q48 30 42 18Q34 16 32 22Q22 24 26 14Z"
          />
          <circle cx="50" cy="-8" r="10" fill={cream} />
        </>
      )}
      {look.ice === 3 ? (
        <>
          <g fill="#6f9a4d">
            <circle cx="66" cy="102" r="9" />
            <circle cx="78" cy="98" r="10" />
            <circle cx="88" cy="103" r="8" />
          </g>
          <circle cx="72" cy="96" r="4" fill={tomato} />
          <path fill={cream} d="M54 104H98Q96 122 76 122T54 104Z" />
        </>
      ) : (
        <>
          <path fill="#c99655" d="M70 96H92L81 124Z" />
          <path
            stroke="#a8763c"
            strokeWidth="2"
            d="M74 102l12 8M88 101l-11 9"
          />
          {flavours.slice(0, scoops).map((fill, i) => (
            <circle
              key={i}
              cx={81 + (i % 2 ? 2 : -1)}
              cy={90 - i * 15}
              r="12"
              fill={fill}
            />
          ))}
        </>
      )}
      <path
        {...round}
        stroke={teal}
        strokeWidth="13"
        d="M66 104Q72 128 78 120"
      />
      <circle cx="80" cy="116" r="8" fill={skin[1]} />
    </>
  );
}

function Caravan() {
  return (
    <>
      <path {...round} stroke="#7b7d70" strokeWidth="7" d="M4 158H-24V174" />
      <path fill={cream} d="M6 62Q8 14 60 12H244Q290 14 294 70V160H6Z" />
      <path fill={teal} d="M6 92H294V116H6Z" />
      <path fill="#dfcaa5" d="M6 146H294V160H6Z" />
      <rect x="30" y="34" width="118" height="50" rx="10" fill="#6d4a35" />
      {/* Drawn curtains, not quite. */}
      <path
        fill={mustard}
        d="M34 38H88Q84 60 90 80H34ZM144 38H98Q102 60 96 80H144Z"
      />
      <path
        {...round}
        stroke="#b9842c"
        strokeWidth="3"
        d="M48 40V78M64 40V78M112 40V78M128 40V78"
      />
      <circle cx="93" cy="57" r="3.4" fill={white} />
      <circle cx="93" cy="58" r="1.8" fill={ink} />
      <rect x="192" y="40" width="58" height="112" rx="10" fill="#dfcaa5" />
      <rect x="202" y="50" width="38" height="32" rx="6" fill="#8fb9b8" />
      <circle cx="201" cy="104" r="4" fill={wood} />
      <path fill={wood} d="M188 160H254V170H188Z" />
      <circle cx="96" cy="160" r="26" fill={ink} />
      <circle cx="96" cy="160" r="12" fill={cream} />
      <path
        fill="#7b7d70"
        d="M60 150Q64 128 96 128T132 150H124Q120 136 96 136T68 150Z"
      />
      <path {...round} stroke={tomato} strokeWidth="5" d="M20 24Q34 14 60 13" />
      {/* A flowerpot, for appearances. */}
      <path fill="#a9563a" d="M150 164H178L174 188H154Z" />
      <path
        {...round}
        stroke="#5f7f55"
        strokeWidth="4"
        d="M164 164V142M164 156q-10 -2 -12 -12M164 156q10 -2 12 -12"
      />
      <circle cx="164" cy="138" r="7" fill={tomato} />
    </>
  );
}

function Dad({ look, live }: { look: Look; live: boolean }) {
  const { fire } = look;
  return (
    <>
      {fire > 0 && (
        <g className={live ? "pf-smoke" : undefined} fill="#8d9089">
          <circle cx="152" cy="52" r={12 + fire * 3} opacity="0.75" />
          <circle cx="168" cy="26" r={14 + fire * 5} opacity="0.6" />
          <circle cx="148" cy="-6" r={12 + fire * 7} opacity="0.45" />
        </g>
      )}
      <path fill={tomato} d="M16 92Q20 74 50 74T84 92L88 156H14Z" />
      <path fill={cream} d="M28 88H70L76 160H24Z" />
      <path
        {...round}
        stroke={cream}
        strokeWidth="5"
        d="M32 90Q34 76 38 74M66 90Q64 76 60 74"
      />
      <path
        fill={tomato}
        d="M50 128q-15 -11 -12 -19q6 -8 12 1q6 -9 12 -1q3 8 -12 19Z"
      />
      <path
        {...round}
        stroke="#4f5f6b"
        strokeWidth="15"
        d="M34 160V184M66 160V184"
      />
      <path {...round} stroke={ink} strokeWidth="8" d="M26 191h14M60 191h14" />
      <circle cx="50" cy="45" r="30" fill={fire === 3 ? "#a9826b" : skin[0]} />
      <path fill="#6b3a22" d="M20 40Q18 12 50 12T80 40Q72 26 50 28T20 40Z" />
      {fire === 3 && (
        <path
          fill={ink}
          opacity="0.55"
          d="M28 58q8 -5 12 3q-7 8 -12 -3ZM62 28q9 -3 9 5q-8 3 -9 -5Z"
        />
      )}
      <Face
        x={50}
        y={44}
        s={0.52}
        mood={fire === 3 ? "stunned" : fire === 2 ? "worried" : "glad"}
        look={[4, 4]}
        brow={fire === 3 ? "none" : ink}
      />
      {fire > 1 && (
        <g className={live ? "pf-flame" : undefined}>
          <path
            fill={tomato}
            d={
              fire === 3
                ? "M112 104Q92 58 124 52Q120 22 150 6Q148 34 172 42Q190 24 188 62Q204 84 194 104Z"
                : "M118 104Q108 80 128 74Q130 56 150 46Q150 66 168 70Q182 72 188 104Z"
            }
          />
          <path
            fill={mustard}
            d={
              fire === 3
                ? "M128 104Q116 76 142 62Q144 44 154 34Q156 58 170 66Q184 80 176 104Z"
                : "M132 104Q128 88 144 82Q150 74 154 68Q156 82 168 86Q174 92 174 104Z"
            }
          />
        </g>
      )}
      <path
        {...round}
        stroke="#5d6163"
        strokeWidth="6"
        d="M122 128L108 188M180 128L194 188M151 136V188"
      />
      <path fill="#454a4c" d="M104 104H198Q194 142 151 142T104 104Z" />
      <path stroke="#9aa0a0" strokeWidth="5" d="M104 104H198" />
      {[116, 138, 160].map((x) => (
        <path
          key={x}
          {...round}
          stroke={fire > 1 ? "#3b241a" : "#a8492c"}
          strokeWidth="9"
          d={`M${x} 98q8 -4 15 0`}
        />
      ))}
      <path {...round} stroke={skin[0]} strokeWidth="11" d="M82 96L104 108" />
      <path
        {...round}
        stroke="#9aa0a0"
        strokeWidth="4"
        d="M104 106L128 88M104 110L132 94"
      />
      <path {...round} stroke={tomato} strokeWidth="14" d="M78 92L88 100" />
      <path
        {...round}
        stroke={skin[0]}
        strokeWidth="11"
        d="M18 94Q4 112 20 126"
      />
    </>
  );
}

function Tent({ look }: { look: Look }) {
  const phone = (x: number, y: number) => (
    <>
      <rect x={x - 9} y={y - 32} width="19" height="32" rx="4" fill={ink} />
      <rect
        x={x - 6}
        y={y - 28}
        width="13"
        height="22"
        rx="1.5"
        fill={ripple}
      />
    </>
  );
  if (look.tentUp)
    return (
      <>
        <path
          {...round}
          stroke={cream}
          strokeWidth="3"
          d="M108 6L-4 164M108 6L254 160"
        />
        <path fill="#d07a3c" d="M108 8L20 160H214Z" />
        <path fill="#b9632c" d="M108 8L214 160H160Z" />
        <path fill="#6d3a1c" d="M108 40L70 160H142Z" />
        <circle cx="106" cy="104" r="22" fill={skin[2]} />
        <path
          fill="#a8492c"
          d="M83 106Q78 76 106 78T130 106Q124 92 106 92T83 106Z"
        />
        <Face x={106} y={106} s={0.42} mood="glad" look={[2, -2]} />
        <path fill={mustard} d="M84 160Q84 126 106 126T130 160Z" />
        <path
          {...round}
          stroke={skin[2]}
          strokeWidth="9"
          d="M126 134L148 120"
        />
        {phone(154, 120)}
      </>
    );
  return (
    <>
      <path
        {...round}
        stroke={skin[2]}
        strokeWidth="13"
        d="M40 88L10 78M44 98L6 98"
      />
      <path
        {...round}
        stroke={white}
        strokeWidth="14"
        d="M24 83L10 78M22 98L6 98"
      />
      <path stroke={tomato} strokeWidth="4" d="M19 75l-3 13M14 91v14" />
      <path
        fill="#d07a3c"
        d="M30 108Q26 72 66 58Q82 26 112 40Q132 12 158 40Q188 38 200 70Q232 80 236 108Z"
      />
      <path
        fill="#b9632c"
        d="M112 40Q132 12 158 40Q142 60 146 108H112Q124 70 112 40ZM200 70Q184 84 186 108H236Q232 80 200 70Z"
      />
      <path
        {...round}
        stroke={cream}
        strokeWidth="4"
        d="M146 26L160 -2M60 60L44 36"
      />
      <path
        {...round}
        stroke={skin[2]}
        strokeWidth="11"
        d="M218 86Q240 74 236 46"
      />
      {phone(237, 42)}
    </>
  );
}

function Table({ look }: { look: Look }) {
  const { cake } = look;
  return (
    <>
      {/* The dog. */}
      <ellipse cx="232" cy="118" rx={30 + cake * 4} ry="38" fill="#9b6a3f" />
      <ellipse cx="226" cy="124" rx={16 + cake * 3} ry="25" fill={cream} />
      <path
        {...round}
        stroke="#9b6a3f"
        strokeWidth="12"
        d="M262 140Q290 134 284 108"
      />
      <ellipse cx="220" cy="52" rx="34" ry="31" fill="#9b6a3f" />
      <path
        fill="#6d4526"
        d="M194 34Q176 30 178 62Q184 78 196 62ZM246 34Q266 30 264 62Q256 78 244 62Z"
      />
      <ellipse cx="212" cy="66" rx="19" ry="14" fill={cream} />
      <Face
        x={215}
        y={46}
        s={0.52}
        mood={cake === 3 ? "asleep" : "glad"}
        look={cake === 0 ? [-6, 5] : [-3, 3]}
        mouth={false}
      />
      <ellipse cx="207" cy="60" rx="7" ry="5" fill={ink} />
      <path {...round} stroke={ink} strokeWidth="3" d="M200 71q7 5 14 0" />
      {cake > 0 && (
        <path
          fill={white}
          d="M194 62q-6 8 2 12q4 8 12 5q10 4 14 -4q8 -4 3 -10q-4 8 -12 6q-14 4 -19 -9Z"
        />
      )}
      <path
        fill={tomato}
        d="M196 80Q220 92 246 78L244 90Q220 100 198 90ZM206 90l16 0l-9 16Z"
      />
      {/* Table */}
      <path
        {...round}
        stroke={wood}
        strokeWidth="10"
        d="M46 100L28 152M164 100L182 152"
      />
      <path fill="#a97245" d="M8 88H202a6 6 0 0 1 0 14H8a6 6 0 0 1 0 -14Z" />
      <path {...round} stroke="#9b6a3f" strokeWidth="13" d="M206 84h-14" />
      {/* Cake */}
      <path fill="#dcebe6" d="M52 80H156Q150 90 104 90T52 80Z" />
      {cake < 3 ? (
        <g>
          <path
            fill="#8a5a3c"
            d={
              cake === 0
                ? "M66 42H144V82H66Z"
                : cake === 1
                  ? "M66 42H122L116 82H66Z"
                  : "M66 42H92L88 82H66Z"
            }
          />
          <path
            fill="#e8b7a6"
            d={
              cake === 0
                ? "M62 34H148V50q-6 9 -11 0q-6 9 -12 0q-6 9 -12 0q-6 9 -12 0q-6 9 -12 0q-6 9 -13 0q-6 9 -14 0Z"
                : cake === 1
                  ? "M62 34H124L121 50q-5 9 -10 0q-6 9 -12 0q-6 9 -12 0q-6 9 -12 0q-6 9 -13 0Z"
                  : "M62 34H94L91 50q-7 9 -14 0q-7 9 -15 0Z"
            }
          />
          {[72, 88, 106, 124, 140]
            .slice(0, cake === 0 ? 5 : cake === 1 ? 3 : 1)
            .map((x) => (
              <g key={x}>
                <path stroke={teal} strokeWidth="4" d={`M${x} 34V20`} />
                <circle cx={x} cy="16" r="3.4" fill={mustard} />
              </g>
            ))}
        </g>
      ) : (
        <path fill="#8a5a3c" d="M74 80l6 -5l7 5ZM112 81l5 -4l6 4Z" />
      )}
      <path fill={cream} d="M16 70H36V88H16Z" />
      <path {...round} stroke={cream} strokeWidth="4" d="M36 74q9 4 0 10" />
      {/* Ants, with their share. */}
      {[0, 1, 2, 3].map((i) => (
        <g key={i} transform={`translate(${62 + i * 22} ${148 - (i % 2) * 3})`}>
          <path
            stroke={ink}
            strokeWidth="1.6"
            d="M-4 4l2 -4M0 4v-4M4 4l-2 -4"
          />
          <ellipse rx="5.5" ry="2.8" fill={ink} />
          <path fill="#8a5a3c" d="M-4 -3l3 -5l5 5Z" />
        </g>
      ))}
    </>
  );
}

function Ben({ look }: { look: Look }) {
  const on = look.benOn;
  return (
    <>
      <path
        stroke={wood}
        strokeWidth="16"
        strokeLinecap="round"
        d="M12 14V160M318 14V160"
      />
      <path
        fill="#5f7f55"
        d="M-24 22Q-28 -8 4 -12Q18 -34 38 -10Q58 0 44 22ZM290 22Q284 -6 310 -10Q328 -30 344 -6Q362 6 352 22Z"
      />
      <path
        {...round}
        stroke={cream}
        strokeWidth="4"
        d="M14 40L56 74M316 40L274 74"
      />
      {/* Legs, over the far edge. */}
      <path {...round} stroke="#4f6b78" strokeWidth="19" d="M176 88L246 72" />
      <path
        {...round}
        stroke={skin[1]}
        strokeWidth="13"
        d="M246 72L280 54M240 80L284 68"
      />
      <path
        fill={cream}
        d="M276 44l12 -4l7 18l-12 5ZM281 62l13 -1l2 17l-13 2Z"
      />
      <path fill={mustard} d="M84 66Q110 48 160 60L186 100Q130 120 84 100Z" />
      {/* The other hand has the phone, when it's on. */}
      {on ? (
        <>
          <path
            {...round}
            stroke={skin[1]}
            strokeWidth="12"
            d="M150 70Q176 62 168 38"
          />
          <rect
            x="156"
            y="6"
            width="24"
            height="36"
            rx="5"
            fill={ink}
            transform="rotate(-10 168 24)"
          />
          <rect
            x="160"
            y="10"
            width="16"
            height="25"
            rx="2"
            fill="#dcebe6"
            transform="rotate(-10 168 24)"
          />
        </>
      ) : (
        <>
          <path
            {...round}
            stroke={skin[1]}
            strokeWidth="12"
            d="M150 72Q170 84 150 92"
          />
          <rect x="196" y="140" width="34" height="14" rx="4" fill={ink} />
        </>
      )}
      <circle cx="77" cy="54" r="28" fill={skin[1]} />
      <path
        fill={ink}
        d="M48 60Q38 20 74 22Q108 18 106 48Q96 36 80 38Q60 40 58 52Q54 66 48 60Z"
      />
      <Face
        x={82}
        y={54}
        s={0.46}
        mood={on ? "smug" : "asleep"}
        look={[5, -3]}
      />
      <path fill="#cf7c4a" d="M50 74Q160 128 280 74Q250 140 164 140T50 74Z" />
      <path
        {...round}
        stroke={cream}
        strokeWidth="6"
        d="M74 96Q160 134 256 94M98 116Q164 142 232 114"
      />
      {/* Upper arm, hanging out: the canvas for the tattoo. */}
      <path {...round} stroke={skin[1]} strokeWidth="32" d="M124 78H150" />
      <path
        {...round}
        stroke={skin[1]}
        strokeWidth="15"
        d="M160 84Q184 112 178 136"
      />
      <path
        fill={tomato}
        d="M137 95q-20 -11 -16 -22q8 -9 16 1q8 -10 16 -1q4 11 -16 22Z"
      />
      <path fill={cream} d="M116 74H158V85H116Z" />
      <path
        {...round}
        stroke={ink}
        strokeWidth="1.7"
        d="M127 77.500q-5 -2 -5.5 2.200q.5 4 5.5 2v-2h-2.200M131 83v-6h3q3 1.7 0 3.200h-3l4 2.800M139 83l2.6 -6l2.6 6m-4.2 -2h3.200M148 83v-6l4.5 6v-6"
      />
    </>
  );
}

function Goose({ look }: { look: Look }) {
  const angry = look.goose;
  // At 3 it has left for your lens; its feet are all that stays in place.
  return (
    <>
      <path
        {...round}
        stroke="#d9853b"
        strokeWidth="6"
        d="M50 104V124M74 104V124M42 126h12M68 126h14"
      />
      <g transform={angry === 2 ? "translate(-8 -12) scale(1.14)" : undefined}>
        {angry > 1 && (
          <path
            fill="#e6ddcd"
            d="M34 70Q-6 60 -4 22Q14 40 44 52ZM88 70Q128 60 126 22Q108 40 78 52Z"
          />
        )}
        <path
          fill={white}
          d="M22 82Q22 58 48 58L50 26Q62 18 74 26L76 58Q104 58 102 86Q96 112 62 112T22 82Z"
        />
        <path
          {...round}
          stroke="#d9cfbf"
          strokeWidth="5"
          d="M34 84q8 12 20 8M90 84q-8 12 -20 8"
        />
        <g transform="translate(62 24)">
          <GooseHead cross={angry > 0} />
        </g>
      </g>
    </>
  );
}

function Gran() {
  return (
    <>
      <path
        {...round}
        stroke="#8a6a52"
        strokeWidth="13"
        d="M78 150V166M108 150V166"
      />
      <path {...round} stroke={ink} strokeWidth="9" d="M68 172h15M102 172h15" />
      <path fill="#7a4a5a" d="M52 92Q58 62 94 62T136 92L144 154H44Z" />
      <path {...round} stroke="#5f3645" strokeWidth="3" d="M94 72V152" />
      <g fill={mustard}>
        <circle cx="101" cy="90" r="4" />
        <circle cx="101" cy="110" r="4" />
        <circle cx="101" cy="130" r="4" />
      </g>
      <g transform="translate(61 4) scale(.44)">
        <GranHead mood="smug" look={[0, 0]} />
      </g>
      {/* The goose has met its match. */}
      <path
        fill={white}
        d="M-2 112Q4 90 40 92Q66 94 62 114Q52 134 24 132Q0 130 -2 112Z"
      />
      <path
        {...round}
        stroke={white}
        strokeWidth="15"
        d="M10 108Q-2 86 10 70"
      />
      <g transform="translate(12 58) scale(.72)">
        <GooseHead cross={false} />
      </g>
      <path
        {...round}
        stroke="#7a4a5a"
        strokeWidth="19"
        d="M58 90Q34 104 52 120"
      />
      <circle cx="54" cy="122" r="9" fill={skin[2]} />
      <path
        {...round}
        stroke="#7a4a5a"
        strokeWidth="19"
        d="M130 90Q146 106 146 120"
      />
      <circle cx="147" cy="126" r="9" fill={skin[2]} />
      <path
        {...round}
        stroke={wood}
        strokeWidth="5"
        d="M136 140Q147 114 158 140"
      />
      <rect x="126" y="138" width="44" height="30" rx="7" fill={wood} />
      <circle cx="148" cy="146" r="4" fill={mustard} />
    </>
  );
}

export function Gnome({ look }: { look: Look }) {
  return (
    <>
      <path fill={teal} d="M4 50Q4 28 17 28T30 50Z" />
      <circle cx="17" cy="25" r="8.5" fill={skin[2]} />
      <path fill={white} d="M8 25Q9 43 17 43T26 25Q22 31 17 30T8 25Z" />
      <path fill={tomato} d="M6 23Q12 -4 21 0Q24 8 28 23Q17 18 6 23Z" />
      {look.gnome === 0 ? (
        <path fill={ink} d="M12 22.500h3v2.500h-3ZM19 22.500h3v2.500h-3Z" />
      ) : (
        <path fill={ink} d="M9 21h16v3q-3.5 4 -7 0h-2q-3.5 4 -7 0Z" />
      )}
      {look.gnome === 2 && (
        <>
          <path fill={mustard} d="M27 32H35L33 43H29Z" />
          <path stroke={tomato} strokeWidth="1.6" d="M32 32l3 -8" />
        </>
      )}
      <path fill={ink} d="M5 49h10v3H5ZM19 49h10v3H19Z" />
    </>
  );
}

const figures: Record<Thing, (p: { look: Look; live: boolean }) => ReactNode> =
  {
    gull: Gull,
    monster: Monster,
    raft: Raft,
    ron: Ron,
    duck: Duck,
    car: Car,
    jumper: Jumper,
    arthur: Arthur,
    caravan: Caravan,
    gnome: Gnome,
    dad: Dad,
    tent: Tent,
    ben: Ben,
    table: Table,
    goose: Goose,
    gran: Gran,
  };

const Pine = ({
  x,
  y,
  s = 1,
  fill = "#4f705d",
}: {
  x: number;
  y: number;
  s?: number;
  fill?: string;
}) => (
  <path
    fill={fill}
    transform={`translate(${x} ${y}) scale(${s})`}
    d="M0 -96L30 -46H18L40 -8H6V8H-6V-8H-40L-18 -46H-30Z"
  />
);

/* Sky and hills, water, grass, and the things nobody points out. */
function Far() {
  return (
    <>
      <path fill="#cfe0dc" d="M0 0H1100V400H0Z" />
      <circle cx="926" cy="118" r="46" fill="#efc977" />
      {/* A cloud that is not a goose. */}
      <path
        fill="#eef2ea"
        d="M700 92Q696 66 716 62Q724 40 744 52Q752 58 748 72L752 84Q790 74 812 92Q838 92 834 108H716Q698 106 700 92ZM716 58L700 64L716 68Z"
      />
      <path
        fill="#eef2ea"
        d="M150 128Q156 98 190 106Q206 78 240 94Q270 88 276 116Q300 116 298 132H156Z"
      />
      <path
        fill="#9fb8ab"
        d="M0 300L150 168L250 262L380 130L540 300L650 212L780 300L930 180L1100 300V360H0Z"
      />
      <path
        fill="#eef2ea"
        d="M380 130L330 180L352 176L370 194L388 176L410 190L428 180ZM930 180L896 208L914 206L930 220L948 204L966 210Z"
      />
      {/* Someone else's holiday. */}
      <path fill={wood} d="M236 250H260V264H236ZM232 252L248 240L264 252Z" />
      <path
        fill="#7f9f8c"
        d="M0 330Q140 262 300 306T620 296T900 300T1100 280V372H0Z"
      />
      {[-4, 58, 112, 166, 330, 384, 446, 700, 758, 960, 1082].map((x, i) => (
        <Pine
          key={x}
          x={x}
          y={346 + (i % 3) * 4}
          s={0.72 + (i % 4) * 0.1}
          fill={i % 2 ? "#4f705d" : "#5f826c"}
        />
      ))}
      {/* A bear with a napkin. */}
      <g transform="translate(484 316)">
        <path fill="#6d4526" d="M-26 44Q-28 8 0 6T26 44Z" />
        <circle cx="-15" cy="-10" r="7" fill="#6d4526" />
        <circle cx="15" cy="-10" r="7" fill="#6d4526" />
        <circle cy="2" r="19" fill="#6d4526" />
        <ellipse cy="9" rx="9" ry="7" fill="#c39a6b" />
        <ellipse cy="5" rx="4" ry="3" fill={ink} />
        <circle cx="-7" cy="-2" r="2.4" fill={ink} />
        <circle cx="7" cy="-2" r="2.4" fill={ink} />
        <path fill={white} d="M-12 19H12L0 38Z" />
        <path
          {...round}
          stroke="#9aa0a0"
          strokeWidth="2.6"
          d="M28 40V14M24 8v7q4 4 8 0v-7"
        />
      </g>
      {[520, 566, 612, 836, 880, 1010].map((x, i) => (
        <Pine
          key={x}
          x={x}
          y={352 - (i % 2) * 6}
          s={0.8 + (i % 3) * 0.12}
          fill={i % 2 ? "#5f826c" : "#4f705d"}
        />
      ))}
    </>
  );
}
function Water() {
  return (
    <>
      <path fill={lake} d="M0 346Q300 332 560 344T1100 336V640H0Z" />
      <path
        fill="#94c0bf"
        d="M0 346Q300 332 560 344T1100 336V352Q820 356 560 360T0 366Z"
      />
      <path
        {...round}
        stroke={ripple}
        strokeWidth="4"
        d="M330 392h46M346 402h22M40 420h30M560 540h52M580 550h20M690 500h60M360 540h40M960 400h64M986 410h26M620 380h36M16 470h36M300 470h30"
      />
      {/* A periscope, a fish with an opinion, a letter from 1974. */}
      <path
        {...round}
        stroke="#5d6163"
        strokeWidth="9"
        d="M1052 440V414H1040"
      />
      <circle cx="1037" cy="414" r="5" fill={cream} />
      <path {...round} stroke={ripple} strokeWidth="4" d="M1036 442h34" />
      <g transform="translate(330 506)">
        <path fill="#d9853b" d="M0 0Q14 -14 32 -2L42 -10V10L32 4Q14 16 0 0Z" />
        <circle cx="9" cy="-2" r="2.2" fill={ink} />
        <path {...round} stroke={tomato} strokeWidth="3" d="M2 4Q-6 4 -5 -14" />
      </g>
      <g transform="translate(626 526) rotate(-18)">
        <path fill="#8fb48d" d="M0 0H24L30 4H38V10H30L24 14H0Z" />
        <path fill={cream} d="M5 3H20V11H5Z" />
      </g>
    </>
  );
}
function Land() {
  return (
    <>
      <path
        fill="#d9c48d"
        d="M0 526Q120 552 300 556T600 552T820 600Q900 612 970 578T1100 470V640H0Z"
      />
      <path
        fill={grass}
        d="M0 546Q120 572 300 574T600 572T816 620Q910 634 990 594T1100 494V1000H0Z"
      />
      <path
        fill="#a2a95f"
        d="M0 800Q200 776 420 812T760 790T1100 812V1000H0Z"
      />
      <path fill="#97a058" d="M0 962Q260 936 520 968T1100 948V1000H0Z" />
      {/* Reeds */}
      <path
        {...round}
        stroke="#6d8450"
        strokeWidth="4"
        d="M676 596V548M688 600V536M664 594V560M752 606V566M764 610V552"
      />
      <path
        {...round}
        stroke={wood}
        strokeWidth="8"
        d="M688 550V538M764 566V554M676 560V550"
      />
      {/* The sign. The goose can't read, or won't. */}
      <g transform="translate(236 92)">
        <path stroke={wood} strokeWidth="8" d="M446 812V766" />
        <path fill={cream} d="M404 716H488V770H404Z" />
        <text x="446" y="739" className="pf-sign">
          NO
        </text>
        <text x="446" y="762" className="pf-sign">
          GEESE
        </text>
      </g>
      {/* Goose prints, straight past it. */}
      <path
        transform="translate(152 122)"
        {...round}
        stroke="#7f8a48"
        strokeWidth="3"
        d="M470 822l4 -7l4 7M474 815v8M490 806l4 -7l4 7M494 799v8M508 826l4 -7l4 7M512 819v8"
      />
      {/* A snail, camping. */}
      <g transform="translate(420 930)">
        <path
          fill="#c39a6b"
          d="M-4 14H42Q50 12 48 2L42 -4L40 6H4Q-2 8 -4 14Z"
        />
        <path fill="#d07a3c" d="M20 -18L36 8H4Z" />
        <path fill="#6d3a1c" d="M20 -6L26 8H14Z" />
        <path stroke="#c39a6b" strokeWidth="2" d="M44 -2l1 -9M47 0l5 -7" />
      </g>
      {/* A mole who booked this pitch first. */}
      <g transform="translate(700 926)">
        <path fill="#6d4a35" d="M-34 26Q-24 4 0 4T34 26Z" />
        <path fill="#4b4248" d="M-15 14Q-15 -16 0 -16T15 14Z" />
        <circle cx="0" cy="-4" r="4" fill="#d98f8a" />
        <circle
          cx="-7"
          cy="-7"
          r="4"
          fill="none"
          stroke={mustard}
          strokeWidth="1.8"
        />
        <circle
          cx="7"
          cy="-7"
          r="4"
          fill="none"
          stroke={mustard}
          strokeWidth="1.8"
        />
        <path fill={white} d="M10 6L30 0L33 12L13 18Z" />
        <path stroke={ink} strokeWidth="1.5" d="M15 9l12 -4M16 13l12 -4" />
      </g>
      {/* It was in the cool box when they opened it. */}
      <g transform="translate(648 684)">
        <path fill={ink} d="M-20 26V-6Q-20 -30 0 -30T20 -6V26Z" />
        <path fill={white} d="M-12 26V-4Q-14 -20 0 -14Q14 -20 12 -4V26Z" />
        <circle cx="-6" cy="-10" r="2.4" fill={ink} />
        <circle cx="6" cy="-10" r="2.4" fill={ink} />
        <path fill={mustard} d="M-5 -5H5L0 3Z" />
        <path {...round} stroke={ink} strokeWidth="7" d="M21 0l12 -12" />
        <path fill="#5f8d96" d="M-32 20H32V56H-32Z" />
        <path fill={cream} d="M-32 20H32V28H-32Z" />
        <path fill={cream} d="M-40 50L-34 14L-28 16L-33 52Z" />
      </g>
      {/* A football, and what it hit. */}
      <circle cx="1040" cy="700" r="14" fill={white} />
      <path fill={ink} d="M1040 692l7 5l-3 8h-8l-3 -8ZM1027 695l4 3M1053 695" />
      <path
        {...round}
        stroke={ink}
        strokeWidth="2"
        d="M1047 697l6 -3M1044 705l4 6M1036 705l-4 6M1033 697l-6 -2M1040 692v-6"
      />
      <path fill="#dcebe6" d="M1004 762l8 -20l8 6l4 -14l8 28Z" />
      <path
        {...round}
        stroke="#8fa35a"
        strokeWidth="4"
        d="M40 850l-4 -12M46 850l2 -15M52 850l6 -11M612 880l-4 -12M618 880l2 -15M624 880l6 -11M1036 640l-4 -12M1042 640l2 -15M396 612l-4 -10M402 612l2 -13M14 940l-3 -11M20 940l2 -13M1080 780l-4 -10M1086 780l3 -12"
      />
      {[
        [70, 588, tomato],
        [360, 846, white],
        [438, 866, mustard],
        [644, 740, white],
        [590, 760, tomato],
        [1062, 612, mustard],
        [30, 980, white],
        [580, 984, tomato],
        [980, 980, mustard],
      ].map(([x, y, fill]) => (
        <g key={`${x}`} transform={`translate(${x} ${y})`}>
          <path stroke="#7f8a48" strokeWidth="3" d="M0 0V14" />
          <circle r="6" fill={fill as string} />
          <circle r="2.2" fill={fill === mustard ? wood : mustard} />
        </g>
      ))}
    </>
  );
}
/** Each with the part of the height it covers. */
const layers = [
  { top: 0, bottom: 400, art: <Far key="far" /> },
  { top: 330, bottom: 640, art: <Water key="water" /> },
  { top: 494, bottom: 1000, art: <Land key="land" /> },
];

/** Drawings may stick out of their box by this much. */
const SPILL = 60;
const touches = ([x, y, w, h]: Box, crop: Crop) =>
  x - SPILL < crop.x + crop.w &&
  x + w + SPILL > crop.x &&
  y - SPILL < crop.y + crop.w * 0.75 &&
  y + h + SPILL > crop.y;

/**
 * The campsite. Without `crop` it is the live scene; with one it is a photo:
 * the same drawing seen through a smaller viewBox, minus what it can't show.
 */
export const Campsite = memo(function Campsite({
  look,
  crop,
  pokes,
}: {
  look: Look;
  crop?: Crop;
  /** Live only: how often each thing was poked. A new number makes it hop. */
  pokes?: Readonly<Partial<Record<Thing, number>>>;
}) {
  const view = crop
    ? `${crop.x} ${crop.y} ${crop.w} ${crop.w * 0.75}`
    : `0 0 ${SCENE.w} ${SCENE.h}`;
  return (
    <svg viewBox={view} className="pf-scene" aria-hidden="true">
      {layers.map(({ top, bottom, art }) =>
        !crop || (crop.y < bottom && crop.y + crop.w * 0.75 > top) ? art : null,
      )}
      {order.map((thing) => {
        const { box } = place(thing, look);
        if (!box || (crop && !touches(box, crop))) return null;
        const Figure = figures[thing];
        const n = pokes?.[thing] ?? 0;
        return (
          <g key={thing} transform={`translate(${box[0]} ${box[1]})`}>
            <g
              key={n}
              data-thing={thing}
              className={crop ? undefined : n > 0 ? "pf-hop" : "pf-idle"}
            >
              <Figure look={look} live={!crop} />
            </g>
          </g>
        );
      })}
    </svg>
  );
});
