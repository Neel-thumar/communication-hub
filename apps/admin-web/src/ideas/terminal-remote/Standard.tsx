import { useEffect, useRef, useState } from "react";
import { useStill } from "../kit";
import { Dog } from "./Dog";
import { wide, type Plan } from "./plan";
import type { Act, Show } from "./show-state";

const here = { x: 150, y: 220 };
/** A plan with room for one dog, who stays where he is. */
const plate: Plan = {
  ...wide,
  scale: 1.15,
  ring: { x: 150, y: 220, rx: 150, ry: 60 },
  dog: Object.fromEntries(
    Object.keys(wide.dog).map((place) => [place, here]),
  ) as unknown as Plan["dog"],
  stranger: { x: -200, y: 160 },
};

const points: readonly {
  part: string;
  act: Act;
  ms: number;
  title: string;
  text: React.ReactNode;
}[] = [
  {
    part: "Ears",
    act: "listen",
    ms: 1200,
    title: "Wait, don’t ask all the time",
    text: (
      <>
        One request is held open until a message arrives:{" "}
        <code>changes?wait=25</code>. He remembers how far he has read, in a
        small file.
      </>
    ),
  },
  {
    part: "Nose",
    act: "look",
    ms: 1500,
    title: "Smell the sender first",
    text: (
      <>
        <code>senderDeviceId</code> must be on his list. The hub fills it in,
        the sender can’t.
      </>
    ),
  },
  {
    part: "Head",
    act: "tiltR",
    ms: 1900,
    title: "Know five tricks",
    text: "The text picks one of them. It is never run as a command, not even a small piece of it.",
  },
  {
    part: "Mouth",
    act: "bark",
    ms: 1500,
    title: "Take small bites",
    text: "A chat message holds 2,000 characters. Longer answers come in numbered parts.",
  },
  {
    part: "Tail",
    act: "blush",
    ms: 2000,
    title: "Stay plugged in at home",
    text: "He calls the hub, the hub never calls him. Nothing at home has to be open to the internet.",
  },
];

/** The breed standard: what you would really build, pinned to the dog. */
export function Standard() {
  const root = useRef<HTMLElement>(null);
  const still = useStill(root);
  const nowhere = useRef(null);
  const [dog, setDog] = useState<Show["dog"]>({
    act: "wait",
    n: 0,
    at: "mat",
    ms: 0,
    holds: null,
    pose: "wait",
  });
  useEffect(() => {
    if (dog.act === "wait" || still) return;
    const id = setTimeout(
      () => setDog((d) => ({ ...d, act: "wait", n: d.n + 1 })),
      dog.ms,
    );
    return () => clearTimeout(id);
  }, [dog, still]);

  return (
    <section ref={root} className="gc-standard" aria-labelledby="gc-standard">
      <div className="gc-standard-head">
        <h2 id="gc-standard">What makes a good computer</h2>
        <p>
          The breed has five points. This is all you build: one small program on
          the machine at home. The remote control is the Linkwell chat on your
          phone, and that already exists.
        </p>
      </div>
      <div className="gc-plate">
        <div>
          <Dog dog={dog} plan={plate} still={still} watch={nowhere} />
        </div>
        <svg viewBox="0 0 400 536" aria-hidden="true">
          <path
            d="M0 22H96L188 164M0 390H22M400 22H352L300 166M400 206H388V270L296 247M400 390H362L296 276"
            fill="none"
            stroke="#e3b04b"
            strokeWidth="2.5"
          />
        </svg>
      </div>
      <ul className="gc-points">
        {points.map(({ part, act, ms, title, text }) => (
          <li key={part} data-part={part}>
            <button
              type="button"
              onClick={() =>
                setDog((d) => ({ ...d, act, ms, pose: act, n: d.n + 1 }))
              }
            >
              {part}
              <span className="sr-only">: let him show it</span>
            </button>
            <h3>{title}</h3>
            <p>{text}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
