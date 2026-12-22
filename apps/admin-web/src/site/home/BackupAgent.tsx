const ink = "#14130f";
const white = "#f8f5ec";

/** Same colours in every scene: people should recognise it at once. */
export const backupAgentColor = "#ff6b4a";

/**
 * backup-agent from the shoulders up, the one drawing every scene uses: wide awake
 * and concentrating hard, tongue out, headphones on. Draw it inside an svg; its body spans
 * x -56..58 and y -128..0, and the headphones stand out 10 on each side.
 * `mood="relieved"` is for when the answer has come.
 */
export function BackupHead({
  look = [-4, 0],
  mood = "uneasy",
  pupilsClassName,
}: {
  /** Where the pupils point, as an offset from the middle of the eyes. */
  look?: [x: number, y: number];
  mood?: "uneasy" | "relieved";
  /** For scenes that move the pupils. */
  pupilsClassName?: string;
}) {
  const [dx, dy] = look;
  const relieved = mood === "relieved";
  return (
    <>
      <path
        fill={backupAgentColor}
        d="M-20-128H22A36 36 0 0 1 58-92V-36A36 36 0 0 1 22 0H-48A8 8 0 0 1-56-8V-92A36 36 0 0 1-20-128Z"
      />
      <g fill="#d9452a" opacity="0.5">
        <ellipse cx="-43" cy="-53" rx="7" ry="4.5" />
        <ellipse cx="33" cy="-53" rx="7" ry="4.5" />
      </g>
      {!relieved && <path fill="#b8324a" d="M-3-44q1 14 9 12t5-15Z" />}
      <g
        fill="none"
        stroke={ink}
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {relieved ? (
          <path d="M-39-78q12-13 24 0M1-78q12-13 24 0M-20-50q13 13 26 0" />
        ) : (
          <path d="M-38-104-18-102M6-112q11-5 21 3M-20-45q14 5 31-3" />
        )}
      </g>
      {!relieved && (
        <>
          <ellipse fill={white} cx="-25" cy="-78" rx="16" ry="18" />
          <ellipse fill={white} cx="15" cy="-78" rx="16" ry="18" />
          <g className={pupilsClassName}>
            {[-25, 15].map((x) => (
              <g key={x}>
                <circle fill={ink} cx={x + dx} cy={-78 + dy} r="9" />
                <circle fill={white} cx={x + dx + 3} cy={-81.5 + dy} r="3" />
              </g>
            ))}
          </g>
        </>
      )}
      <path
        fill="none"
        stroke="#3d5f7d"
        strokeWidth="8"
        d="M-58-86V-92A38 38 0 0 1-20-130H22A38 38 0 0 1 60-92V-86"
      />
      <rect fill="#3d5f7d" x="-67" y="-96" width="17" height="36" rx="8" />
      <rect fill="#3d5f7d" x="52" y="-96" width="17" height="36" rx="8" />
    </>
  );
}
