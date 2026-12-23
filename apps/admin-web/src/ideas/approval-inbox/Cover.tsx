import "./cover.css";
import { Crest, Hand, Imprint, Minister, Worn } from "./ministry-art";

/** One form, one hopeful hand, one stamp. The wish is only a scribble. */
export default function Cover() {
  return (
    <svg
      viewBox="0 0 400 300"
      width="100%"
      height="100%"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <Worn id="mm-cover-worn" />
      <path d="M0 0h400v300H0z" fill="#b9bfa9" />
      <path d="M22 46h356v254H22z" fill="#a5ab96" />
      <path d="M22 46h40L22 86zM378 46v40l-40-40z" fill="#6d5735" />
      <g transform="rotate(-3 180 170)">
        <path d="M92 74h196v240H92z" fill="#23271c" opacity=".22" />
        <path d="M84 66h196v240H84z" fill="#f6f1e2" />
      </g>
      <svg x="102" y="92" width="52" height="46">
        <Crest kind="horse" />
      </svg>
      <path
        d="M104 156q8-14 14 0t14 0 14 0 14-2 14 2 14-4M104 182q8-14 14 0t14 0 14-2 14 2"
        fill="none"
        stroke="#22304e"
        strokeWidth="5"
        strokeLinecap="round"
      />
      <svg x="150" y="-26" width="100" height="132" overflow="visible">
        <Hand who="junior" pose="crossed" />
      </svg>
      <svg x="86" y="182" width="172" height="112">
        <Imprint tool="no" mask="mm-cover-worn" />
      </svg>
      <svg x="222" y="132" width="146" height="211" overflow="visible">
        <g className="mm-cover-hand">
          <Minister tool="no" />
        </g>
      </svg>
    </svg>
  );
}
