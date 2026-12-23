import type { Command, HenId, Light, Spot } from "./coop-state";

/** Why one hen isn't in bed tonight, and the only thing that helps. */
export interface Evening {
  readonly who: HenId;
  readonly spot: Spot;
  readonly cure: "light_on" | "light_off" | "corn";
  /** How the day left the coop's light. */
  readonly lamp: boolean;
  /** She stops, everybody else is in. */
  readonly stops: string;
  /** Said again when the door comes down on her, or when you push. */
  readonly why: string;
  readonly cured: string;
}

export const evenings: readonly Evening[] = [
  {
    who: "brenda",
    spot: "door",
    cure: "light_on",
    lamp: false,
    stops:
      "Five hens are in bed. Brenda stops in the doorway. It’s dark in there.",
    why: "She doesn’t like how dark it is in there.",
    cured: "The light is on. Brenda walks in as if it was her own idea.",
  },
  {
    who: "brenda",
    spot: "roof",
    cure: "corn",
    lamp: false,
    stops:
      "Five hens are in bed. Brenda is on the roof. The view is better there.",
    why: "From up there she can see the neighbours.",
    cured: "Corn. Brenda comes down. The view can wait.",
  },
  {
    who: "brenda",
    spot: "pi",
    cure: "corn",
    lamp: false,
    stops:
      "Brenda has found something warm to sit on. It’s the Pi. There goes the Wi-Fi.",
    why: "A Pi is about as warm as an egg.",
    cured: "Brenda gets up for corn. The Pi has its Wi-Fi back.",
  },
  {
    who: "brenda",
    spot: "door",
    cure: "light_off",
    lamp: true,
    stops:
      "The light has been on all day. Brenda stops in the doorway. She can’t sleep like this.",
    why: "It’s too bright in there for her.",
    cured: "Dark at last. Brenda goes in.",
  },
  {
    who: "margaret",
    spot: "door",
    cure: "corn",
    lamp: false,
    stops:
      "Brenda went to bed early and took Margaret’s place. Margaret is in the doorway and wants to speak to somebody.",
    why: "Somebody is asleep in her place.",
    cured: "Corn counts as an apology. Margaret goes in.",
  },
];

export const names: Record<HenId, string> = {
  margaret: "Margaret",
  ines: "Ines",
  agnes: "Agnes",
  pam: "Pam",
  dot: "Dot",
  brenda: "Brenda",
};

/** Hens don't talk. This is what there is to know about them. */
export const about: Record<HenId, readonly string[]> = {
  margaret: [
    "Margaret. Always first in bed. She knows who was last.",
    "Margaret wears glasses. Nobody asked where she got them.",
  ],
  ines: [
    "This is Ines, or maybe Agnes. Look at the ring: Ines is blue.",
    "Ines. She does everything together with Agnes. It wasn’t her decision.",
  ],
  agnes: [
    "Agnes, yellow ring. She’d like you to know that she isn’t Ines.",
    "Agnes. Without the ring, even the Pi couldn’t tell.",
  ],
  pam: [
    "Pam can’t see anything under that hair. She walks after the others and hopes.",
    "Pam thinks you are a tree. A nice one.",
  ],
  dot: [
    "Dot. The smallest and the fastest, usually in the wrong direction.",
    "Dot has already been everywhere today. Twice.",
  ],
  brenda: [
    "Brenda. She’ll go to bed when it suits her.",
    "You push Brenda a little. Brenda is now heavier.",
    "Brenda has been pushed before. She outlived the hand.",
  ],
};

export const clock: Record<Light, string> = {
  0: "17:00",
  1: "18:30",
  2: "19:45",
  3: "20:30",
  4: "22:00",
};

export const say: Record<Command, string> = {
  close: "close",
  open: "open",
  light_on: "light on",
  light_off: "light off",
  who: "who is in?",
  disco: "disco",
};

export const discos = [
  "The Pi knows five commands, and disco isn’t one of them. It never tries to guess.",
  "Refused again. Dot stops dancing.",
  "Still refused. Margaret thanks the Pi.",
];

export const bonks = [
  "The door came down on Brenda and went up again. The Pi says “blocked”, not “closed”.",
  "Blocked again. She looked at the door for a moment. Then at you.",
  "Brenda has brought a helmet. She can do this all night.",
];

export function age(minutes: number) {
  if (minutes < 90) return `${minutes} min`;
  return `${Math.round(minutes / 60)} hours`;
}
