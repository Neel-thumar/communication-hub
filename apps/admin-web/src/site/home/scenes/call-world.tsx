/* The inside of your computer, for the Call scene: one agent at the desk
   upstairs, its helpers on the bench, the work downstairs. */
import type { CSSProperties } from "react";
import type { Call, Job } from "./call-state";

const ink = "#1f1a1c";
const white = "#fbf6ea";
const plum = "#7a4a70";
const plumDark = "#5b3454";

/** Seat on the bench, place at work (x), colour. Feet are at y 300 or 575. */
const helpers: Record<Job, { seat: number; work: number; fill: string }> = {
  test: { seat: 516, work: 232, fill: "#e3ab47" },
  file: { seat: 584, work: 388, fill: "#d57a80" },
  disk: { seat: 652, work: 490, fill: "#a9c6df" },
};

/** What a helper brings back, held over its head. */
const finds: Record<Job, React.ReactNode> = {
  test: (
    <path fill={ink} d="M-7-98a9 9 0 1115 6q-3 14-15 18 6-8 4-16-4-3-4-8Z" />
  ),
  file: (
    <g fill={white} stroke={ink} strokeWidth="2">
      <path d="M-24-100-8-104-3-80-19-76ZM-12-106H4V-80H-12ZM2-104l16 4-6 24-15-4Z" />
    </g>
  ),
  disk: (
    <g>
      <rect fill={ink} x="-20" y="-102" width="40" height="25" rx="4" />
      <circle fill={white} cx="-9" cy="-90" r="5" />
      <circle fill={white} cx="9" cy="-90" r="5" />
    </g>
  ),
};

/** Feet on 0,0. */
function Helper({ job, at }: { job: Job; at: Call["jobs"][Job] }) {
  const { seat, work, fill } = helpers[job];
  const place = {
    "--seat": `${seat}px`,
    "--work": `${work}px`,
  } as CSSProperties;
  // Towards the work, or up to the desk.
  const look = at === "out" ? (job === "disk" ? 3 : -3) : -3;
  return (
    <g className="call-helper" data-at={at} style={place}>
      <g className="loop call-bob">
        <g fill="none" stroke={ink} strokeWidth="5" strokeLinecap="round">
          <path className="loop call-leg" d="M-8-18V-3h-5" />
          <path className="loop call-leg call-leg-b" d="M8-18V-3H3" />
          {at === "done" ? (
            <path d="M-20-36-16-72M20-36 16-72" />
          ) : (
            <path d="M-20-34-27-22M20-34 27-22" />
          )}
        </g>
        {job === "test" && (
          <rect fill={fill} x="-23" y="-63" width="46" height="48" rx="11" />
        )}
        {job === "file" && <circle fill={fill} cx="0" cy="-39" r="25" />}
        {job === "disk" && (
          <path fill={fill} d="M-15-66H15Q23-66 24-15H-24Q-23-66-15-66Z" />
        )}
        <circle fill={white} cx="-9" cy="-44" r="8" />
        <circle fill={white} cx="10" cy="-44" r="8" />
        <circle fill={ink} cx={-9 + look} cy="-44" r="4" />
        <circle fill={ink} cx={10 + look} cy="-44" r="4" />
        <path
          fill="none"
          stroke={ink}
          strokeWidth="3"
          strokeLinecap="round"
          d={at === "out" ? "M-4-28h9" : "M-6-30q7 7 13 0"}
        />
        {job === "test" && at !== "done" && (
          <path
            fill="none"
            stroke="#dfe3e2"
            strokeWidth="6"
            strokeLinecap="round"
            d="M27-22 33-46m-7-9a8 8 0 1014 3"
          />
        )}
        {at === "done" && <g className="call-find">{finds[job]}</g>}
      </g>
    </g>
  );
}

const handset = "M-9-36H7q7 0 7 7v8L4-17V17l10 4v8q0 7-7 7H-9Z";

/** The one on the phone. It sits behind its desk and never leaves it. */
function Desk({ call }: { call: Call }) {
  const onLine = call.phase === "talking";
  const last = call.lines.at(-1);
  const words = last && onLine ? last.text.split(" ").length : 0;
  const look = call.phase === "ringing" ? [7, 7] : onLine ? [1, 0] : [6, 3];
  return (
    <g>
      <path fill={plumDark} d="M108 300V196q0-20 20-20h124q20 0 20 20v104Z" />
      <path
        fill={plum}
        d="M176 96h34a50 50 0 0150 50v120H126V146a50 50 0 0150-50Z"
      />
      <g fill="#b8607a" opacity=".6">
        <ellipse cx="146" cy="186" rx="9" ry="6" />
        <ellipse cx="232" cy="186" rx="9" ry="6" />
      </g>
      <g fill={white}>
        <ellipse cx="168" cy="156" rx="19" ry="21" />
        <ellipse cx="213" cy="156" rx="19" ry="21" />
      </g>
      {[168, 213].map((x) => (
        <g key={x}>
          <circle fill={ink} cx={x + look[0]!} cy={156 + look[1]!} r="10" />
          <circle
            fill={white}
            cx={x + look[0]! + 3}
            cy={152 + look[1]!}
            r="3"
          />
        </g>
      ))}
      <path
        fill="none"
        stroke={ink}
        strokeWidth="5"
        strokeLinecap="round"
        d={
          call.phase === "ringing"
            ? "M152 122q12-9 26-3M203 119q14-6 26 3"
            : "M152 128q12-7 26-2M203 126q14-5 26 2"
        }
      />
      {words > 0 ? (
        <ellipse
          key={last!.id}
          className="call-mouth"
          style={{ animationIterationCount: words }}
          fill={ink}
          cx="191"
          cy="202"
          rx="11"
          ry="8"
        />
      ) : (
        <path
          fill="none"
          stroke={ink}
          strokeWidth="5"
          strokeLinecap="round"
          d="M177 199q14 12 28 0"
        />
      )}
      {/* The desk. */}
      <rect fill="#4b3329" x="62" y="262" width="278" height="13" rx="4" />
      <path fill="#39261f" d="M76 275h16v35H76zM310 275h16v35h-16z" />
      <rect fill={white} x="88" y="254" width="52" height="8" rx="2" />
      <path
        fill="none"
        stroke={plumDark}
        strokeWidth="13"
        strokeLinecap="round"
        d="M134 232 118 250h24"
      />
      {/* The telephone. */}
      <g className={call.phase === "ringing" ? "loop call-rings" : undefined}>
        <path fill="#b5443a" d="M282 262l8-28h28l8 28Z" />
        <circle fill={white} cx="304" cy="249" r="8" />
        {!onLine && (
          <path
            fill="#8f322b"
            d={handset}
            transform="translate(304 226) rotate(90) scale(.95)"
          />
        )}
      </g>
      {call.phase === "ringing" && (
        <path
          className="loop call-noise"
          fill="none"
          stroke={white}
          strokeWidth="5"
          strokeLinecap="round"
          d="M258 212l-10-10M304 194v-14M350 212l10-10"
        />
      )}
      {onLine ? (
        <>
          <path
            fill="none"
            stroke="#8f322b"
            strokeWidth="4"
            d="M274 200q12 10 2 16t8 12q14 4 6 12"
          />
          <path
            fill="#b5443a"
            d={handset}
            transform="translate(266 168) rotate(174)"
          />
          <path
            fill="none"
            stroke={plumDark}
            strokeWidth="13"
            strokeLinecap="round"
            d="M246 236q40-14 24-58"
          />
        </>
      ) : (
        <path
          fill="none"
          stroke={plumDark}
          strokeWidth="13"
          strokeLinecap="round"
          d="M244 232l14 18h-22"
        />
      )}
    </g>
  );
}

/** The same one, as the picture on your phone. */
export const Face = () => (
  <svg viewBox="0 0 120 120" aria-hidden="true">
    <circle fill="#86a29b" cx="60" cy="60" r="60" />
    <path
      fill={plum}
      d="M52 26h16a30 30 0 0130 30v50a60 60 0 01-76 0V56a30 30 0 0130-30Z"
    />
    <g fill={white}>
      <ellipse cx="45" cy="62" rx="12" ry="13" />
      <ellipse cx="75" cy="62" rx="12" ry="13" />
    </g>
    <circle fill={ink} cx="47" cy="63" r="6" />
    <circle fill={ink} cx="77" cy="63" r="6" />
    <path
      fill="none"
      stroke={ink}
      strokeWidth="4"
      strokeLinecap="round"
      d="M50 89q10 9 20 0"
    />
  </svg>
);

export function Inside({ call }: { call: Call }) {
  const { test, file, disk } = call.jobs;
  return (
    <svg viewBox="0 0 720 660" className="call-world" aria-hidden="true">
      {/* A screen with a house in it. */}
      <path fill="#2b2422" d="M290 620h140l14 40H276Z" />
      <rect fill="#2b2422" width="720" height="632" rx="30" />
      <circle fill="#7fb592" cx="360" cy="617" r="5" />
      <rect fill="#86a29b" x="18" y="18" width="684" height="292" rx="14" />
      <path
        fill="#4f6769"
        d="M18 326h684v262a14 14 0 01-14 14H32a14 14 0 01-14-14Z"
      />
      <path
        fill="#3b4d50"
        d="M18 575h684v13a14 14 0 01-14 14H32a14 14 0 01-14-14Z"
      />

      {/* Upstairs: a fan for a window, and a picture of a cloud. */}
      <circle fill="#5d7873" cx="390" cy="98" r="52" />
      <g className="loop call-fan" fill="#3e5451">
        <path d="M390 98q-26-16-12-42 26 8 12 42ZM390 98q26-16 42 8-20 18-42-8ZM390 98q0 32-28 34-6-26 28-34Z" />
      </g>
      <circle fill="#2f403e" cx="390" cy="98" r="9" />
      <rect fill="#4b3329" x="520" y="58" width="122" height="84" rx="4" />
      <rect fill="#cfdde0" x="529" y="67" width="104" height="66" />
      <path
        fill={white}
        d="M556 116a11 11 0 010-22 17 17 0 0132-5 13 13 0 0116 27Z"
      />
      <rect fill="#6b4838" x="484" y="282" width="204" height="10" rx="3" />
      <path fill="#4b3329" d="M494 292h10v18h-10zM668 292h10v18h-10z" />

      {/* The floor, a hole in it, and the quick way down. */}
      <path fill="#2b2422" d="M18 310h382v16H18zM460 310h242v16H460z" />
      <rect fill="#d8b35c" x="426" y="176" width="8" height="399" rx="4" />

      {/* Downstairs: the tests. */}
      <g>
        <path
          fill="none"
          stroke="#2f3f42"
          strokeWidth="8"
          d="M110 430v-60h-60M150 430v-104"
        />
        <rect fill="#c9bfa8" x="60" y="430" width="136" height="145" rx="10" />
        <rect fill="#2f3f42" x="76" y="514" width="104" height="44" rx="6" />
        <path fill="none" stroke="#8fa5a3" strokeWidth="5" d="M88 536h80" />
        <circle
          className={test === "done" ? undefined : "loop call-alarm"}
          fill={test === "done" ? "#4f9a6c" : "#c2473d"}
          cx="128"
          cy="472"
          r="30"
        />
        <path
          fill="none"
          stroke={white}
          strokeWidth="7"
          strokeLinecap="round"
          strokeLinejoin="round"
          d={
            test === "done"
              ? "M114 473l10 11 19-23"
              : "M118 462l20 20M138 462l-20 20"
          }
        />
      </g>

      {/* The files. */}
      <g>
        <rect fill="#8d6a4f" x="272" y="412" width="84" height="163" rx="5" />
        {[422, 473, 524].map((y, i) => {
          const open = file !== "ready" && i === 0;
          return (
            <g key={y}>
              <rect
                fill={open ? "#3a2a20" : "#a67f60"}
                x="280"
                y={y}
                width="68"
                height="43"
                rx="3"
              />
              {open && (
                <rect
                  fill="#b78e6c"
                  x="276"
                  y={y + 14}
                  width="76"
                  height="38"
                  rx="3"
                />
              )}
              <rect
                fill="#4b3329"
                x="302"
                y={y + (open ? 27 : 16)}
                width="24"
                height="7"
                rx="3"
              />
            </g>
          );
        })}
        {file === "out" && (
          <g fill={white} className="call-late">
            {[0, 1, 2].map((i) => (
              <path
                key={i}
                className="loop call-paper"
                style={{ animationDelay: `${i * -0.35}s` }}
                d="M304 420h22v28h-22z"
              />
            ))}
          </g>
        )}
        {file === "done" && (
          <path
            fill={white}
            d="M262 568l26-6 4 12h-28ZM346 570l30-9 5 14h-32ZM312 412l20-14 8 14Z"
          />
        )}
      </g>

      {/* The disk. */}
      <g>
        <rect fill="#33261f" x="548" y="384" width="128" height="191" rx="5" />
        {disk === "done" ? (
          <>
            <path fill="#8d5f4a" d="M676 384l20 14v186l-20-9Z" />
            <g className="call-spill">
              {(
                [
                  [470, 552, -4],
                  [520, 552, 3],
                  [572, 552, 0],
                  [624, 552, -3],
                  [494, 526, 6],
                  [548, 526, -5],
                  [602, 526, 4],
                  [572, 500, -2],
                  [618, 500, 9],
                  [594, 474, 3],
                ] as const
              ).map(([x, y, turn]) => (
                <g key={`${x}-${y}`} transform={`rotate(${turn} ${x} ${y})`}>
                  <rect fill={ink} x={x} y={y} width="46" height="24" rx="3" />
                  <rect
                    fill={turn > 0 ? "#d9a441" : "#c9d5d3"}
                    x={x + 6}
                    y={y + 5}
                    width="34"
                    height="6"
                  />
                  <circle fill={white} cx={x + 15} cy={y + 17} r="3" />
                  <circle fill={white} cx={x + 31} cy={y + 17} r="3" />
                </g>
              ))}
            </g>
          </>
        ) : (
          <g className={disk === "out" ? "loop call-strain" : undefined}>
            <path fill="#a8745b" d="M554 390h116v179H554q-12-90 0-179Z" />
            <path
              fill="none"
              stroke="#8d5f4a"
              strokeWidth="4"
              d="M568 404h88v66h-88zM568 486h88v68h-88z"
            />
            <circle fill="#33261f" cx="563" cy="478" r="6" />
          </g>
        )}
      </g>

      <Desk call={call} />
      {(["test", "file", "disk"] as const).map((job) => (
        <Helper key={job} job={job} at={call.jobs[job]} />
      ))}
    </svg>
  );
}
