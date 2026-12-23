import { GooseHead, GranHead } from "./faces";
import "./cover.css";

/** Grandma has received a picture. */
export default function Cover() {
  const leaf = "M0 -34Q38 0 0 34Q-38 0 0 -34Z";
  return (
    <svg
      viewBox="0 0 400 300"
      width="100%"
      height="100%"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <path fill="#c8874d" d="M0 0H400V300H0Z" />
      {[0, 1, 2, 3, 4].flatMap((x) =>
        [0, 1, 2, 3].map((y) => (
          <path
            key={`${x}${y}`}
            fill="#bb7a41"
            transform={`translate(${x * 96 + (y % 2) * 48} ${y * 84 + 18})`}
            d={leaf}
          />
        )),
      )}
      <g className="pf-cover-frame">
        <path fill="#5a3320" d="M118 32H352V212H118Z" />
        <path fill="#a2a95f" d="M136 50H334V194H136Z" />
        <path fill="#7db0b3" d="M136 50H334V92Q230 108 136 88Z" />
        <path
          fill="#fbf4e6"
          d="M182 194Q186 160 200 144H270Q286 164 290 194Z"
        />
        <g transform="translate(236 118) scale(2.5)">
          <GooseHead cross />
        </g>
      </g>
      <path
        fill="#2f5a5a"
        d="M36 300V214Q40 166 84 162H150Q194 168 196 214V300Z"
      />
      <path fill="#dba43f" d="M58 300Q64 268 116 266T176 300Z" />
      <g transform="translate(44 142)">
        <GranHead mood="shocked" look={[6, -5]} />
      </g>
    </svg>
  );
}
