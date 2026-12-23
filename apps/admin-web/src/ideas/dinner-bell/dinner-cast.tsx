import type { Dish, Who } from "./dinner-state";

/*
 * Everybody is drawn around their own feet: (0,0) is the floor between the
 * shoes, up is negative, and a grown-up is 150 high. The furniture uses the
 * same origin, so a person fits the armchair in both plans.
 */
const ink = "#2c1712";
const cream = "#fbeeda";

export type Mood = "calm" | "talk" | "happy" | "cross" | "smug" | "asleep";

const skin: Record<Who, string> = {
  gran: "#dba57e",
  mia: "#c98a63",
  mum: "#c98a63",
  dad: "#d69a72",
  leo: "#c98a63",
};

function Face({ mood, look = 0 }: { mood: Mood; look?: number }) {
  const closed = mood === "asleep" || mood === "happy";
  return (
    <g strokeLinecap="round" fill="none" stroke={ink} strokeWidth="3">
      {closed ? (
        <path
          d={
            mood === "happy"
              ? "M-16-113q5-7 10 0M6-113q5-7 10 0"
              : "M-16-114q5 5 10 0M6-114q5 5 10 0"
          }
        />
      ) : (
        <g className="db-eyes" stroke="none">
          <ellipse cx="-10" cy="-114" rx="6.5" ry="7.5" fill="#fff" />
          <ellipse cx="10" cy="-114" rx="6.5" ry="7.5" fill="#fff" />
          <circle cx={-10 + look} cy="-113" r="3.6" fill={ink} />
          <circle cx={10 + look} cy="-113" r="3.6" fill={ink} />
          <circle cx={-9 + look} cy="-114.5" r="1.2" fill="#fff" />
          <circle cx={11 + look} cy="-114.5" r="1.2" fill="#fff" />
        </g>
      )}
      {mood === "cross" && <path d="M-17-125l11 3M17-125l-11 3" />}
      {mood === "smug" && <path d="M-16-124h10M6-127q6-3 11 1" />}
      {mood === "talk" && <path d="M-16-126q5-3 10-1M6-127q5-2 10 1" />}
      {mood === "talk" ? (
        <ellipse cy="-98" rx="6" ry="5.5" fill={ink} stroke="none" />
      ) : mood === "happy" ? (
        <path d="M-9-101q9 11 18 0z" fill={ink} />
      ) : (
        <path
          d={
            {
              calm: "M-6-99q6 5 12 0",
              cross: "M-6-97q6-4 12 0",
              smug: "M-4-98q7 3 11-4",
              asleep: "M-4-98q4 3 8 0",
            }[mood]
          }
        />
      )}
    </g>
  );
}

const legs: Record<Who, [cloth: string, shoe: string]> = {
  gran: ["#5b3a4c", "#f0c26a"],
  mia: ["#d8923e", "#7a3526"],
  // Above the desk a jacket, below it pyjamas.
  mum: ["#e7a99a", "#fbeeda"],
  dad: ["#d69a72", "#6f8f8a"],
  leo: ["#5c5a57", "#fbeeda"],
};

function Leg({ who, side }: { who: Who; side: "l" | "r" }) {
  const [cloth, shoe] = legs[who];
  const x = side === "l" ? -11 : 11;
  return (
    <g className={`db-leg db-leg-${side}`}>
      <rect x={x - 8} y="-48" width="16" height="44" rx="6" fill={cloth} />
      {who === "mum" && (
        <g fill="#a9543f">
          <circle cx={x - 3} cy="-30" r="2.5" />
          <circle cx={x + 3} cy="-20" r="2.5" />
          <circle cx={x - 2} cy="-11" r="2.5" />
        </g>
      )}
      <path d={`M${x - 10} 0v-5q0-6 10-6t10 6v5z`} fill={shoe} />
    </g>
  );
}

function Body({ who }: { who: Who }) {
  const s = skin[who];
  switch (who) {
    case "gran":
      return (
        <>
          <path d="M-30-40q-2-48 30-48t30 48z" fill="#7c4a5c" />
          <path d="M-6-88 0-74 6-88z" fill={cream} />
          <path d="M0-74v34" stroke="#5b3a4c" strokeWidth="3" />
        </>
      );
    case "mia":
      return (
        <>
          <path d="M-26-42q-2-46 26-46t26 46z" fill="#b7c0a4" />
          <path d="M-18-40v-32h36v32z" fill="#d8923e" />
          <path d="M-15-70l-4-14M15-70l4-14" stroke="#d8923e" strokeWidth="6" />
        </>
      );
    case "mum":
      return (
        <>
          <path d="M-29-40q-3-48 29-48t29 48z" fill="#3f5a4a" />
          <path d="M-10-87 0-62 10-87z" fill={cream} />
          <path d="M-10-87 0-60l-14-10zM10-87 0-60l14-10z" fill="#2f4639" />
        </>
      );
    case "dad":
      return (
        <>
          <path d="M-32-40q-3-48 32-48t32 48z" fill={s} />
          <path
            d="M-8-68q3 3 6 0M2-68q3 3 6 0M-3-61q3 3 6 0"
            fill="none"
            stroke={ink}
            strokeWidth="2"
          />
          <path d="M-33-56h66l-3 34h-60z" fill={cream} />
          <path d="M-33-50h66M-30-28h60" stroke="#c9b79c" strokeWidth="4" />
        </>
      );
    case "leo":
      return (
        <>
          <path d="M-30-38q-3-50 30-50t30 50z" fill="#4b5b74" />
          <path d="M-16-42v-12q16-8 32 0v12z" fill="#3b485d" />
          <path d="M-7-84v16M7-84v16" stroke={cream} strokeWidth="2.5" />
        </>
      );
  }
}

const sleeve: Record<Who, string> = {
  gran: "#6a3d4d",
  mia: "#9fab8b",
  mum: "#2f4639",
  dad: "#c98a63",
  leo: "#3b485d",
};
/** Where each phone is held. Gran has no phone; she has a lamp. */
const phones: Record<Exclude<Who, "gran">, readonly [number, number]> = {
  leo: [46, -72],
  mia: [-46, -66],
  mum: [44, -84],
  dad: [-50, -88],
};

function Arms({ who, holds }: { who: Who; holds: boolean }) {
  const phone = holds && who !== "gran" ? phones[who] : null;
  return (
    <g fill="none" strokeWidth="12" strokeLinecap="round">
      {[-1, 1].map((side) => {
        const held = phone && Math.sign(phone[0]) === side ? phone : null;
        const [x, y] = held ? [held[0], held[1] + 10] : [side * 31, -48];
        return (
          <g key={side}>
            <path
              d={`M${side * 23}-76Q${side * 34}-58 ${x} ${y}`}
              stroke={sleeve[who]}
            />
            <circle cx={x} cy={y} r="6.5" fill={skin[who]} />
          </g>
        );
      })}
    </g>
  );
}

/** Behind the head, then on top of it. */
function Hair({ who, back }: { who: Who; back?: boolean }) {
  if (back)
    switch (who) {
      case "gran":
        return <circle cy="-143" r="11" fill="#e8e0d0" />;
      case "mia":
        return (
          <g fill={ink}>
            <circle cx="-23" cy="-134" r="11" />
            <circle cx="23" cy="-134" r="11" />
          </g>
        );
      case "mum":
        return <path d="M-30-86v-28q0-30 30-30t30 30v28z" fill="#5a2c1c" />;
      default:
        return null;
    }
  switch (who) {
    case "gran":
      return (
        <>
          <path
            d="M-27-116q0-26 27-26t27 26q-10-14-27-14t-27 14z"
            fill="#e8e0d0"
          />
          <g fill="none" stroke="#7a3526" strokeWidth="2.5">
            <circle cx="-10" cy="-113" r="9.5" />
            <circle cx="10" cy="-113" r="9.5" />
          </g>
        </>
      );
    case "mia":
      return (
        <path
          d="M-27-114q0-27 27-27t27 27q-8-13-26-15-19 1-28 15z"
          fill={ink}
        />
      );
    case "mum":
      return (
        <path
          d="M-28-108q-2-34 28-34t28 34q-4-16-14-22-16 10-36 8-4 6-6 14z"
          fill="#5a2c1c"
        />
      );
    case "dad":
      return (
        <>
          <path d="M-31-120q0-29 31-29t31 29z" fill="#8fb0aa" />
          <path
            d="M-31-120h62"
            stroke="#6f8f8a"
            strokeWidth="6"
            strokeLinecap="round"
          />
          <path d="M-14-102q7-7 14-1 7-6 14 1-7 4-14 1-7 3-14-1z" fill={ink} />
        </>
      );
    case "leo":
      return (
        <>
          <path
            d="M-27-110q-2-32 27-32t27 32q-6-10-8-16-12 8-34 4-8 4-12 12z"
            fill={ink}
          />
          <path
            d="M-28-112q0-34 28-34t28 34"
            fill="none"
            stroke="#d8573f"
            strokeWidth="6"
          />
          <rect x="-35" y="-122" width="11" height="22" rx="5" fill="#d8573f" />
          <rect x="24" y="-122" width="11" height="22" rx="5" fill="#d8573f" />
        </>
      );
  }
}

export function Person({
  who,
  mood,
  look,
  holds = false,
}: {
  who: Who;
  mood: Mood;
  look?: number;
  /** Has a phone in the hand. */
  holds?: boolean;
}) {
  return (
    <g transform={who === "mia" ? "scale(.84)" : undefined}>
      <Leg who={who} side="l" />
      <Leg who={who} side="r" />
      <g className="db-body">
        <Body who={who} />
        <Arms who={who} holds={holds} />
        <Hair who={who} back />
        <circle cy="-112" r="27" fill={skin[who]} />
        <Face mood={mood} {...(look !== undefined && { look })} />
        <Hair who={who} />
      </g>
    </g>
  );
}

export function Dog({ phone, eating }: { phone: boolean; eating: boolean }) {
  return (
    <g>
      <path
        className="db-tail"
        d="M-30-34q-14-6-12-20"
        fill="none"
        stroke="#e9c79a"
        strokeWidth="8"
        strokeLinecap="round"
      />
      <g fill="#cfa876">
        <rect x="-28" y="-20" width="9" height="20" rx="4" />
        <rect x="10" y="-20" width="9" height="20" rx="4" />
      </g>
      <rect x="-34" y="-44" width="58" height="30" rx="15" fill="#e9c79a" />
      <g fill="#e9c79a">
        <rect x="-19" y="-20" width="9" height="20" rx="4" />
        <rect x="1" y="-20" width="9" height="20" rx="4" />
      </g>
      <circle cx="24" cy="-50" r="18" fill="#e9c79a" />
      <ellipse cx="38" cy="-44" rx="11" ry="8" fill="#f6e2c2" />
      <circle cx="46" cy="-48" r="4.5" fill={ink} />
      <path d="M12-64q-14 2-9 26 10 0 13-14z" fill="#8a5a38" />
      <circle cx="28" cy="-54" r="3.4" fill={ink} />
      <circle cx="29.2" cy="-55.2" r="1.1" fill="#fff" />
      {eating && <path d="M36-37q6 12 11 0z" fill="#d8573f" />}
      {phone && (
        <g>
          <rect x="35" y="-46" width="16" height="26" rx="3" fill={ink} />
          <rect x="38" y="-43" width="10" height="19" fill="#f0c26a" />
        </g>
      )}
    </g>
  );
}

/** What stands behind and in front of a person in their own room. */
export function Furniture({ who, front }: { who: Who; front?: boolean }) {
  if (front)
    switch (who) {
      case "leo":
        return (
          <>
            <path
              d="M-66 2q-10-44 26-46 40 18 80 0 36 2 26 46z"
              fill="#7a3526"
            />
            <path
              d="M-40-44q40 18 80 0"
              fill="none"
              stroke="#5d261a"
              strokeWidth="4"
            />
          </>
        );
      case "mia":
        return (
          <>
            <g>
              <rect x="28" y="-24" width="26" height="24" fill="#a9543f" />
              <rect x="56" y="-24" width="26" height="24" fill="#f0c26a" />
              <rect x="84" y="-24" width="24" height="24" fill="#6f8f8a" />
              <rect x="40" y="-48" width="26" height="24" fill="#6f8f8a" />
              <rect x="68" y="-48" width="26" height="24" fill="#a9543f" />
              <rect x="54" y="-72" width="26" height="24" fill="#f0c26a" />
              <path d="M52-72 67-94l15 22z" fill="#7a3526" />
              <path d="M62 0v-12q6-9 12 0V0z" fill={ink} />
            </g>
            <rect x="-104" y="-16" width="20" height="16" fill="#f0c26a" />
            <circle cx="-66" cy="-9" r="9" fill="#a9543f" />
          </>
        );
      case "dad":
        return (
          <>
            <g fill="#fffaf0">
              <circle cx="-50" cy="-60" r="13" />
              <circle cx="-32" cy="-66" r="15" />
              <circle cx="-10" cy="-61" r="12" />
              <circle cx="14" cy="-65" r="14" />
              <circle cx="36" cy="-61" r="12" />
              <circle cx="54" cy="-63" r="11" />
            </g>
            <path d="M-78-58H78q0 54-30 58h-96q-30-4-30-58z" fill={cream} />
            <path
              d="M-82-57H82"
              stroke="#fff"
              strokeWidth="8"
              strokeLinecap="round"
            />
            <path
              d="M76-58v-36q0-9-12-9"
              fill="none"
              stroke="#c98a2e"
              strokeWidth="6"
            />
          </>
        );
      case "gran":
        return (
          <>
            <path
              d="M-46 0v-52q0-10 10-10t10 10v10h52v-10q0-10 10-10t10 10V0z"
              fill="#8c5a68"
            />
            <path d="M-26-42h52v30h-52z" fill="#e7b7a0" />
            <path
              d="M-26-32h52M-26-22h52M-13-42v30M0-42v30M13-42v30"
              stroke="#a9543f"
              strokeWidth="2.5"
            />
          </>
        );
      case "mum":
        return (
          <>
            <path d="M-34-56h48l5-32h-48z" fill="#59636a" />
            <circle cx="-5" cy="-72" r="4" fill="#b7c0a4" />
            <rect x="-74" y="-57" width="148" height="9" fill="#7a3526" />
            <path d="M-66-48V0M66-48V0" stroke="#7a3526" strokeWidth="8" />
            <path d="M42-57v-13h15v13z" fill={cream} />
            <path
              d="M57-68q8 0 6 6-2 3-6 2"
              fill="none"
              stroke={cream}
              strokeWidth="3"
            />
          </>
        );
    }
  switch (who) {
    case "leo":
      return (
        <>
          <path d="M-102-165h54v66h-54z" fill="#7a3526" />
          <path d="M-92-117l12-34 8 18 8-10 7 26z" fill="#f0c26a" />
          <path d="M60-140h92" stroke="#7a3526" strokeWidth="6" />
          <path
            d="M70-143v-25h9v25zM82-143v-20h8v20zM93-143v-28h10v28z"
            fill="#6f8f8a"
          />
          <path d="M-178 0v-70h50V0z" fill="#a9543f" />
          <circle cx="-153" cy="-48" r="13" fill={ink} />
          <circle cx="-153" cy="-19" r="15" fill={ink} />
          <circle cx="-153" cy="-19" r="5" fill="#f0c26a" />
        </>
      );
    case "mia":
      return (
        <>
          <path d="M34-160h68v52H34z" fill={cream} />
          <circle cx="54" cy="-142" r="8" fill="#f0c26a" />
          <path d="M42-114l22-24 14 14 8-8 12 18z" fill="#6f8f8a" />
          <path d="M150 0v-38h100V0z" fill="#fbeeda" />
          <path d="M150-38h100v14H150z" fill="#d8573f" />
          <path d="M246 0v-66h9V0zM145 0v-50h8V0z" fill="#7a3526" />
          <rect x="156" y="-48" width="30" height="13" rx="6" fill="#fff" />
          <path
            d="M-186-172 -150-160-114-172-78-160-42-172"
            fill="none"
            stroke="#7a3526"
            strokeWidth="2.5"
          />
          <path
            d="M-176-168l8 18 9-13zM-140-163l12 15 5-18zM-104-168l9 18 8-14zM-70-163l12 15 5-17z"
            fill="#a9543f"
          />
        </>
      );
    case "dad":
      return (
        <>
          <path
            d="M-200-88H200M-200-116H200M-200-60H200M-160-116v28M-110-116v28M-60-116v28M-10-116v28M40-116v28M90-116v28M140-116v28M-135-88v28M-85-88v28M85-88v28M135-88v28"
            stroke="#a3ae90"
            strokeWidth="2.5"
          />
          <circle cx="-88" cy="-152" r="20" fill={ink} />
          <circle cx="-88" cy="-152" r="15" fill="#4b5b74" />
          <path
            d="M-84-162a10 10 0 1 0 8 16 12 12 0 0 1-8-16z"
            fill="#f0c26a"
          />
          <path d="M120-134h54" stroke="#c98a2e" strokeWidth="5" />
          <path d="M128-134h38v52h-38z" fill="#d8573f" />
        </>
      );
    case "gran":
      return (
        <>
          <path d="M-42-6v-96q0-32 42-32t42 32v96z" fill="#7c4a5c" />
          <path d="M34-168h38v30H34z" fill="#7a3526" />
          <circle cx="53" cy="-150" r="8" fill="#e9c79a" />
          <path d="M44-138q9-9 18 0z" fill="#fbeeda" />
        </>
      );
    case "mum":
      return (
        <>
          <path d="M-98-134h54" stroke="#7a3526" strokeWidth="6" />
          <path
            d="M-92-137v-24h8v24zM-81-137v-28h10v28zM-67-137v-20h8v20z"
            fill="#a9543f"
          />
          <path
            d="M80-57q-14-18-4-34 14 14 4 34zM80-57q0-20 16-26 4 18-16 26z"
            fill="#5f7a57"
          />
          <path d="M70-57h20l-4 9h-12z" fill="#a9543f" />
        </>
      );
  }
}

/** What you only see with the light off. */
export function Night({ who }: { who: Who }) {
  switch (who) {
    case "gran":
      return (
        <>
          <path
            d="M16-44q18 4 16-10"
            fill="none"
            stroke="#d8a79a"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <g fill="#c4bab0">
            <path d="M-20-42q0-30 20-30t20 30z" />
            <circle cx="-15" cy="-73" r="9" />
            <circle cx="15" cy="-73" r="9" />
          </g>
          <circle cx="-15" cy="-73" r="5" fill="#d8a79a" />
          <circle cx="15" cy="-73" r="5" fill="#d8a79a" />
          <circle cx="-6" cy="-62" r="2.8" fill={ink} />
          <circle cx="6" cy="-62" r="2.8" fill={ink} />
          <circle cy="-56" r="2.6" fill="#d8573f" />
          <path d="M-8-42l8-12 9 12z" fill="#f0c26a" />
        </>
      );
    case "mia":
      return (
        <path
          d="M-80-120l4 9 10 1-8 7 3 10-9-6-9 6 3-10-8-7 10-1zM-20-150l3 7 8 1-6 5 2 8-7-4-7 4 2-8-6-5 8-1zM10-95l3 7 8 1-6 5 2 8-7-4-7 4 2-8-6-5 8-1zM140-150l4 9 10 1-8 7 3 10-9-6-9 6 3-10-8-7 10-1zM-130-85l3 7 8 1-6 5 2 8-7-4-7 4 2-8-6-5 8-1zM200-110l3 7 8 1-6 5 2 8-7-4-7 4 2-8-6-5 8-1z"
          fill="#d9e3a0"
        />
      );
    case "mum":
      return (
        <>
          <rect x="-34" y="-100" width="58" height="42" rx="3" fill="#cfe0dc" />
          <path d="M-24-58q0-15 19-15t19 15z" fill="#4b5b74" />
          <circle cx="-5" cy="-80" r="11" fill="#d69a72" />
          <path d="M-16-82q1-12 11-12t11 12q-11-5-22 0z" fill="#c98a2e" />
          <path
            d="M-9-80h1M-2-80h1M-8-74h6"
            stroke={ink}
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        </>
      );
    case "dad":
      return (
        <>
          <path
            d="M14-68q-2-12 10-12-2-14 11-14t12 13l8 3-8 4q6 12-10 14-16 3-23-8z"
            fill="#f0c26a"
          />
          <circle cx="38" cy="-83" r="2.6" fill={ink} />
        </>
      );
    case "leo":
      return (
        <>
          <rect x="60" y="-112" width="74" height="50" rx="4" fill="#4b5b74" />
          <path
            d="M84-102h6v6h14v-6h6v6h6v18h-6v6h-6v-6h-14v6h-6v-6h-6v-18h6z"
            fill="#a9d08a"
          />
          <path d="M89-90h5v5h-5zM100-90h5v5h-5z" fill="#4b5b74" />
        </>
      );
  }
}

/** The thing that gets the messages: a phone, or in Gran's case a lamp. */
export function Device({ who }: { who: Who }) {
  if (who === "gran")
    return (
      <>
        <path d="M78 0v-104" stroke="#7a3526" strokeWidth="5" />
        <path d="M64 0h28" stroke="#7a3526" strokeWidth="7" />
        <path className="db-screen" d="M66-132h24l12 32H54z" />
      </>
    );
  const [x, y] = phones[who];
  return (
    <g transform={`${who === "mia" ? "scale(.84) " : ""}translate(${x} ${y})`}>
      <rect x="-9" y="-15" width="18" height="30" rx="4" fill={ink} />
      <rect
        className="db-screen"
        x="-6"
        y="-11"
        width="12"
        height="21"
        rx="1"
      />
    </g>
  );
}

export function Food({ dish }: { dish: Dish }) {
  switch (dish) {
    case "sprouts":
      return (
        <g fill="#6f8f4f">
          <circle cx="-9" cy="-4" r="6" />
          <circle cx="9" cy="-4" r="6" />
          <circle cy="-9" r="7" fill="#83a35f" />
        </g>
      );
    case "pizza":
      return (
        <g>
          <path d="M-16-1 0-15 16-1z" fill="#f0c26a" />
          <path d="M-18-1h36" stroke="#c98a2e" strokeWidth="5" />
          <circle cx="-4" cy="-5" r="2.5" fill="#b8402d" />
          <circle cx="5" cy="-6" r="2.5" fill="#b8402d" />
        </g>
      );
    case "soup":
      return (
        <g>
          <path d="M-17-10h34q-1 12-17 12t-17-12z" fill="#fff" />
          <ellipse cy="-10" rx="17" ry="4" fill="#d8923e" />
        </g>
      );
  }
}

export function Pan() {
  return (
    <>
      <path d="M0-92v-34" stroke={ink} strokeWidth="14" strokeLinecap="round" />
      <circle cy="-122" r="4" fill="#ecd9bd" />
      <circle cy="-48" r="48" fill={ink} />
      <circle cy="-48" r="38" fill="#4a2a20" />
      <path
        d="M-26-62q8-18 26-20"
        fill="none"
        stroke="#8a5a48"
        strokeWidth="6"
        strokeLinecap="round"
      />
    </>
  );
}

export function Spoon() {
  return (
    <>
      <path
        d="M0 0v-70"
        stroke="#e9c79a"
        strokeWidth="9"
        strokeLinecap="round"
      />
      <ellipse cy="-80" rx="14" ry="19" fill="#e9c79a" />
      <ellipse cy="-81" rx="8" ry="12" fill="#cfa876" />
    </>
  );
}

export function Router({ on }: { on: boolean }) {
  return (
    <g>
      {on && (
        <path
          className="db-waves"
          d="M-14-58q14-13 28 0M-24-69q24-22 48 0"
          fill="none"
          stroke="#7a3526"
          strokeWidth="5"
          strokeLinecap="round"
        />
      )}
      <path
        d="M-24-28v-24M24-28v-24"
        stroke={ink}
        strokeWidth="5"
        strokeLinecap="round"
      />
      <rect x="-36" y="-30" width="72" height="24" rx="6" fill={ink} />
      <circle cx="-22" cy="-18" r="4.5" fill={on ? "#a9d08a" : "#e2674d"} />
      <path d="M-6-18h28" stroke="#6b4a40" strokeWidth="4" />
      <path d="M-46-4h92" stroke="#7a3526" strokeWidth="6" />
    </g>
  );
}
