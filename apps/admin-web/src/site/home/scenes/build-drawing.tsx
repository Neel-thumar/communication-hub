import { useId, type ReactNode } from "react";

/* ---- The drawing: four parts of one connector, cut open ---- */

/** A numbered circle on a line, as on an assembly drawing. */
function Balloon({
  n,
  at: [x, y],
  to: [tx, ty],
  r,
}: {
  n: number;
  at: [number, number];
  to: [number, number];
  r: number;
}) {
  return (
    <g className="build-balloon">
      <path d={`M${x} ${y}L${tx} ${ty}`} />
      <circle className="build-dot" cx={tx} cy={ty} r={r / 5} />
      <circle cx={x} cy={y} r={r} />
      <text x={x} y={y} dy="0.36em" fontSize={r * 1.15}>
        {n}
      </text>
    </g>
  );
}

/** One part, drawn twice: along the page (wide) and down it (tall). */
function Art({
  tall = false,
  w,
  h,
  children,
}: {
  tall?: boolean;
  w: number;
  h: number;
  /** Gets the fill for cut material. */
  children: (cut: string) => ReactNode;
}) {
  // Each svg has its own pattern: one inside a hidden svg would not paint.
  const id = `build-cut${useId().replace(/\W/g, "")}`;
  const gap = tall ? 7 : 11;
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      className={tall ? "build-tall" : "build-wide"}
      style={{
        width: `calc(${w} * var(--u))`,
        height: `calc(${h} * var(--u))`,
      }}
    >
      <pattern
        id={id}
        width={gap}
        height={gap}
        patternUnits="userSpaceOnUse"
        patternTransform="rotate(45)"
      >
        <path className="build-hatch" d={`M0 0V${gap}`} />
      </pattern>
      {children(`url(#${id})`)}
    </svg>
  );
}

/**
 * An assembly drawing: device (1), channel (2), access (3) and token (4) as
 * parts of one connector. Build.css places them and joins them on scroll.
 */
export function Drawing({ message }: { message: string }) {
  return (
    <div className="build-rig" aria-hidden="true">
      <i className="build-axis" />

      <div className="build-part build-device">
        <Art w={372} h={250}>
          {() => (
            <>
              <path
                className="build-solid"
                d="M28 0H300V62H372V88H300V162H372V188H300V250H28A28 28 0 0 1 0 222V28A28 28 0 0 1 28 0Z"
              />
              <Balloon n={1} at={[150, 293]} to={[150, 226]} r={22} />
            </>
          )}
        </Art>
        <Art tall w={236} h={130}>
          {() => (
            <>
              <path
                className="build-solid"
                d="M18 0H218A18 18 0 0 1 236 18V92H154V130H138V92H98V130H82V92H0V18A18 18 0 0 1 18 0Z"
              />
              <Balloon n={1} at={[-66, 46]} to={[10, 46]} r={14} />
            </>
          )}
        </Art>
        <b>
          backup-
          <wbr />
          agent
        </b>
        <span className="build-lamp">
          <i />
        </span>
      </div>

      <div className="build-part build-channel">
        <div className="build-bore">
          <span className="msg build-msg">{message}</span>
          <i />
          <i />
          <i />
          <i />
        </div>
        <Art w={1500} h={230}>
          {(cut) => (
            <>
              <path
                className="build-cut"
                fill={cut}
                d="M0 0H36V25H1540V57H0ZM0 230H36V205H1540V173H0Z"
              />
              <Balloon n={2} at={[330, -48]} to={[330, 41]} r={22} />
              <path
                className="build-dim"
                d="M2 246V296M2 284H1540M22 275L3 284L22 293"
              />
            </>
          )}
        </Art>
        <Art tall w={324} h={290}>
          {(cut) => (
            <>
              <path
                className="build-cut"
                fill={cut}
                d="M0 0H152V22H22V284L13 274L4 282V22H0ZM324 0H172V22H302V274L311 284L320 276V22H324Z"
              />
              <Balloon n={2} at={[-22, 118]} to={[13, 118]} r={14} />
            </>
          )}
        </Art>
        <span className="build-keeps">
          Keeps the newest 30 messages, or up to 1,000
        </span>
      </div>

      <div className="build-part build-access">
        <Art w={160} h={200}>
          {(cut) => (
            <>
              <path
                className="build-cut"
                fill={cut}
                fillRule="evenodd"
                d="M0 0H28V37H0ZM56 0H160V84H56ZM56 37H74V63H56ZM0 63H28V84H0ZM0 116H160V200H0ZM0 137H74V163H0Z"
              />
              <Balloon n={3} at={[80, 268]} to={[80, 182]} r={22} />
            </>
          )}
        </Art>
        <Art tall w={140} h={84}>
          {(cut) => (
            <>
              <path
                className="build-cut"
                fill={cut}
                fillRule="evenodd"
                d="M0 0H60V84H0ZM30 0H50V38H30ZM80 0H140V17H80ZM90 0H110V17H90ZM80 35H140V84H80Z"
              />
              <Balloon n={3} at={[-114, 58]} to={[14, 58]} r={14} />
            </>
          )}
        </Art>
        <div className="build-token">
          <Art w={84} h={200}>
            {() => (
              <>
                <path
                  className="build-key"
                  fillRule="evenodd"
                  d="M42 0A42 42 0 0 1 54 82V200H44L30 188V172H22V158H30V146H22V132H30V82A42 42 0 0 1 42 0ZM42 24A17 17 0 1 0 42 58A17 17 0 1 0 42 24Z"
                />
                <Balloon n={4} at={[142, 41]} to={[74, 41]} r={22} />
              </>
            )}
          </Art>
          <Art tall w={144} h={54}>
            {() => (
              <>
                <path
                  className="build-key"
                  fillRule="evenodd"
                  d="M0 27L8 20H92A27 27 0 1 1 92 34H48V40H40V34H32V40H24V34H0ZM117 16A11 11 0 1 0 117 38A11 11 0 1 0 117 16Z"
                />
                <Balloon n={4} at={[147, -27]} to={[127, 9]} r={14} />
              </>
            )}
          </Art>
          <code>hubt_&hellip;</code>
        </div>
      </div>
    </div>
  );
}
