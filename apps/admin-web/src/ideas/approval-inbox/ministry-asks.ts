/**
 * The paperwork: who asks for what, and what comes of it. Pure text and small
 * rules, no React. A form is a base form (it is in the pile from the start) or
 * a follow-up that another form's outcome puts there.
 */
export type Agent = "junior" | "tidy" | "shopper" | "arty" | "monday";
export const names: Record<Agent, string> = {
  junior: "Junior",
  tidy: "Tidy",
  shopper: "Shopper",
  arty: "Arty",
  monday: "Monday",
};

/** What approved forms have done to the office. The desk shows all of it. */
export interface Office {
  readonly crest: "bird" | "horse" | "grass";
  readonly paint: "khaki" | "salmon" | "blue";
  readonly ducks: boolean;
  readonly pond: boolean;
  readonly swan: boolean;
  readonly plant: boolean;
  /** The headings of the law, in a friendlier font. */
  readonly party: boolean;
  readonly decaf: boolean;
  readonly book: boolean;
  /** Stamps on the desk itself. */
  readonly spots: number;
  readonly lunches: number;
  /** The potato is on the list of stamps that count. */
  readonly potato: boolean;
}
export const office: Office = {
  crest: "bird",
  paint: "khaki",
  ducks: false,
  pond: false,
  swan: false,
  plant: false,
  party: false,
  decaf: false,
  book: false,
  spots: 0,
  lunches: 0,
  potato: false,
};

type Text = string | ((o: Office) => string);
export interface Ask {
  readonly from: Agent;
  readonly text: Text;
  readonly yes: Text;
  readonly no: Text;
  /** Only comes up while this is true. */
  readonly when?: (o: Office) => boolean;
  /** What a yes changes in the office. */
  readonly does?: Partial<Office>;
  /** Which form a yes or a no brings along. */
  readonly afterYes?: string | undefined;
  readonly afterNo?: string | undefined;
  /** Not in the pile from the start. */
  readonly later?: true;
  /** How often this one has been refused: better pen, worse paper. */
  readonly worn?: number;
}
export const say = (text: Text, o: Office) =>
  typeof text === "string" ? text : text(o);

const junior = {
  password: {
    from: "junior",
    text: "can i has the pasword for evrything",
    yes: "got it thx. i wrote it on the fridge so i dont forget",
    no: "ok",
    afterYes: "leak",
    afterNo: "password2",
  },
  password2: {
    from: "junior",
    text: "Can I have the password for everything please. I washed my hands",
    yes: "Thank you. I have told everybody how nice you are, and the password.",
    no: "Okay. I am going to read a book about commas.",
    afterYes: "leak",
    afterNo: "password3",
    later: true,
    worn: 1,
  },
  password3: {
    from: "junior",
    text: "May I have the password for everything, please? I have read the book about commas.",
    yes: "Thank you, truly, sincerely, really. I, um, lost it, already.",
    no: "Understood. I have bought a better pen.",
    afterYes: "leak",
    afterNo: "password4",
    later: true,
    worn: 2,
  },
  password4: {
    from: "junior",
    text: "Dear Minister, I should be most grateful for the password, at your earliest convenience.",
    yes: "Sir, I am in your debt. So is the company, since about noon.",
    no: "I respect your decision, and remain, Sir, yours, Junior.",
    afterYes: "leak",
    afterNo: "password5",
    later: true,
    worn: 3,
  },
  password5: {
    from: "junior",
    text: "Whereas the Undersigned has asked four times, and whereas his commas are now excellent, he requests the password.",
    yes: "The Undersigned thanks the Overstamped.",
    no: "The Undersigned is undersad.",
    afterYes: "leak",
    afterNo: "password6",
    later: true,
    worn: 4,
  },
  password6: {
    from: "junior",
    text: "Shall I compare thee to a locked-up file? Thou art more closed, and more polite as well.",
    yes: "Thou saidst yes! Alas, I have forgotten what I wanted it for.",
    no: "’Tis no again. A publisher has written to me.",
    afterNo: "book",
    later: true,
    worn: 5,
  },
  book: {
    from: "junior",
    text: "My book “Six Noes” has been printed. May I give you one?",
    yes: "It’s on your desk. Page one says: “For the Minister. No.”",
    no: "That makes seven. I’ll have to write another chapter.",
    does: { book: true },
    later: true,
  },
  leak: {
    from: "junior",
    text: "the pasword is on the internet now. is that bad",
    yes: "ok. i changed it to “pasword2”. its safe now",
    no: "phew",
    later: true,
  },
  button: {
    from: "junior",
    text: "there is a button that says “do not press”. can i press it",
    yes: "i pressed it. it said “why”",
    no: "ok. i am standing very close to it",
  },
  typo: {
    from: "junior",
    text: "there is a typo on our website. can i fix it on the real one",
    yes: "fixed. the page is gone but so is the typo",
    no: "it stays. a lady wrote to say its her favourite",
  },
  databases: {
    from: "junior",
    text: "there are two databases. can i put one inside the other",
    yes: "it fits. now there is one and it is very round",
    no: "ok. i put them next to each other and they talk now",
  },
  friday: {
    from: "junior",
    text: "its friday 5 o clock. can i put the new version live",
    yes: "its live. we all have to stay now. i brought crisps",
    no: "ok monday then. i will sit on it like an egg",
  },
  customers: {
    from: "junior",
    text: "can i test my new code on the real customers. my computer is slow",
    yes: "tested. they all say it dosnt work. good test",
    no: "i tested it at home. it dosnt work there either",
  },
  potato: {
    from: "junior",
    text: "i made a stamp from a potato. can it count too",
    yes: "thank you!! now i dont have to bother you any more",
    no: "it dosnt count. its still a very good potato",
    does: { potato: true },
    when: (o) => !o.potato,
  },
} satisfies Record<string, Ask>;

const tidy = {
  folder: {
    from: "tidy",
    text: "There is a folder called “Do not delete”. May I delete it?",
    yes: "Deleted. It held one file: “Why you should never delete this folder”.",
    no: "I kept it. I put a sticky note on it that says “Why?”.",
  },
  tabs: {
    from: "tidy",
    text: "You have 94 tabs open. May I close them all?",
    yes: "All closed. One was playing music. One was this office. I opened that one again.",
    no: "95 now. I opened one to read about tabs.",
  },
  planb: {
    from: "tidy",
    text: "Nobody has opened “Plan B” for six years. Into the bin?",
    yes: "Plan B is gone. Please be careful with plan A.",
    no: "It stays. Somebody opened plan A today and closed it again very quickly.",
  },
  mail: {
    from: "tidy",
    text: "You have 9,000 unread emails. May I mark them all as read?",
    yes: "Done. Aunt Vera thinks you read all 300 of hers. She expects opinions.",
    no: "9,001 now. The new one is from me.",
  },
  save: {
    from: "tidy",
    text: "We have two buttons called “Save”. May I remove one?",
    yes: "Removed. It was the one that saves.",
    no: "Both stay. They are now called “Save” and “Save, honestly”.",
  },
  reboot: {
    from: "tidy",
    text: "The old server hums. May I turn it off and on again?",
    yes: "“Off” went really well.",
    no: "It stays on. I know the tune by now.",
  },
  sandwich: {
    from: "tidy",
    text: "I found 212 photos of one sandwich. May I keep only the best?",
    yes: "I kept number 88. It’s the only one where the sandwich isn’t blinking.",
    no: "All 212 stay. I’ve put them in an album. It’s called “Our Year”.",
  },
  names: {
    from: "tidy",
    text: "May I rename “final_final_2_NEW” to “final”?",
    yes: "Renamed. There was a “final” already. There was.",
    no: "Fine. I’ve made “final_final_2_NEW_ok” so it isn’t lonely.",
  },
  cloud: {
    from: "tidy",
    text: "The cloud is 91% full. May I empty it a little?",
    yes: "Emptied. If you need your holidays, I remember most of them.",
    no: "92% now. I took a photo of the number for you.",
  },
  users: {
    from: "tidy",
    text: "An account called “test” hasn’t logged in since 2017. May I close it?",
    yes: "Closed. The whole shop was running on it.",
    no: "It stays. It logged in tonight, looked around and left.",
  },
  desk: {
    from: "tidy",
    text: (o) =>
      `There ${o.spots === 1 ? "is 1 stamp" : `are ${o.spots} stamps`} on the desk. Not on paper. On the desk. May I wipe it?`,
    yes: "Wiped. The desk is no longer approved.",
    no: "I left it. I’m looking at the wall now, it helps.",
    when: (o) => o.spots > 1,
    later: true,
  },
  feathers: {
    from: "tidy",
    text: "Somebody has put rubber ducks on the desk. May I tidy them up?",
    yes: "They are in a drawer. They are in every drawer.",
    no: "They stay. One of them followed me home.",
    does: { ducks: false, pond: false, swan: false },
    when: (o) => o.ducks,
  },
} satisfies Record<string, Ask>;

const shopper = {
  invoice: {
    from: "shopper",
    text: "The bill says 100.000 euros. Or 100,000. Shall I just pay it?",
    yes: "Paid. It was the big one.",
    no: "Not paid. They looked again and found the comma.",
  },
  ducks: {
    from: "shopper",
    text: "400 rubber ducks, half price, only today. May I buy them?",
    yes: "Bought. The first ones are on your desk. The lorry is still unloading.",
    no: "I let them go. “Only today” starts again tomorrow.",
    does: { ducks: true },
    afterYes: "pond",
    when: (o) => !o.ducks,
  },
  pond: {
    from: "shopper",
    text: "The ducks have nowhere to swim. May I buy a pond? Used, 20 euros.",
    yes: "Your desk has a pond. I moved some important papers into it.",
    no: "No pond. They stand around like a meeting.",
    does: { pond: true },
    afterYes: "swan",
    when: (o) => o.ducks,
    later: true,
  },
  swan: {
    from: "shopper",
    text: "There is a swan on sale. It would be company for the ducks.",
    yes: "The swan is here. The ducks work for it now.",
    no: "No swan. The ducks have held an election instead.",
    does: { swan: true },
    when: (o) => o.pond,
    later: true,
  },
  paper: {
    from: "shopper",
    text: "We need more forms. To order them I need three forms. May I?",
    yes: "Ordered. That was our last form. This is the back of a menu.",
    no: "Fine. From now on I’m writing very small.",
  },
  coffee: {
    from: "shopper",
    text: "The coffee machine wants an update for 3 euros a month. May I?",
    yes: "Updated. It makes decaf now, and it doesn’t tell anyone. I’m telling you.",
    no: "Not updated. It asks “Are you sure?” before every cup.",
    does: { decaf: true },
    when: (o) => !o.decaf,
  },
  chair: {
    from: "shopper",
    text: "A new chair for you, with 14 settings. May I order it?",
    yes: "It’s here. Setting 9 is “down, for good”. You’re on 9.",
    no: "You keep the old one. It has one setting and is proud of it.",
  },
  magazine: {
    from: "shopper",
    text: "“Subscriptions Weekly”, first month free. Shall I sign up?",
    yes: "Signed up. You can cancel in person, on a boat, in May.",
    no: "Not signed up. They miss us already, twice a day.",
  },
  spoon: {
    from: "shopper",
    text: "People who bought our spoons also bought a boat. May I?",
    yes: "We have a boat. It came with a spoon. Now we need a second boat.",
    no: "No boat. The spoons and I are fine. We’re fine.",
  },
  tip: {
    from: "shopper",
    text: "The card reader suggests a tip of 25%. For our own invoice. May I agree?",
    yes: "Agreed. We have thanked ourselves, and we can’t afford it.",
    no: "No tip. The card reader sighed. I didn’t know it could.",
  },
  flight: {
    from: "shopper",
    text: "A very cheap flight, two stops. May I book it?",
    yes: "Booked. Both stops are at the airport you start from.",
    no: "Not booked. I visit the price every night. It’s growing up so fast.",
  },
} satisfies Record<string, Ask>;

const arty = {
  crest: {
    from: "arty",
    text: "The bird on our forms is dull. May I change it a little?",
    yes: "Changed. It is now a horse.",
    no: "It stays. Nobody can say what kind of bird it is, but it stays.",
    does: { crest: "horse" },
    afterYes: "gallop",
    when: (o) => o.crest === "bird",
  },
  gallop: {
    from: "arty",
    text: "The horse on our forms looks stiff. May I let it run?",
    yes: "It ran. Our crest is now a field with nobody in it.",
    no: "It stands still. It is looking at you, on every form.",
    does: { crest: "grass" },
    later: true,
    when: (o) => o.crest === "horse",
  },
  khaki: {
    from: "arty",
    text: "This desk has the colour of giving up. May I paint it?",
    yes: "Painted. The colour is called “Salmon, Regretting”.",
    no: "It stays khaki. On the invoice I’ll call it “heritage”.",
    does: { paint: "salmon" },
    afterYes: "salmon",
    when: (o) => o.paint === "khaki",
  },
  salmon: {
    from: "arty",
    text: "Salmon was a mood. The mood is over. May I try blue?",
    yes: "It’s blue. The colour is called “Ask Again Later”.",
    no: "It stays salmon. We all have to live with me.",
    does: { paint: "blue" },
    afterYes: "back",
    later: true,
    when: (o) => o.paint === "salmon",
  },
  back: {
    from: "arty",
    text: "I dreamt of khaki. May I paint the desk back?",
    yes: "Khaki again. Three coats. We won’t speak of it.",
    no: "Blue, then. I’ll dream quietly.",
    does: { paint: "khaki" },
    later: true,
    when: (o) => o.paint === "blue",
  },
  party: {
    from: "arty",
    text: "Our headings look so strict. May I use a friendlier font?",
    yes: "Done. The law now looks like a birthday card.",
    no: "They stay strict. The forms still look like they know something about you.",
    does: { party: true },
    afterYes: "strict",
    when: (o) => !o.party,
  },
  strict: {
    from: "arty",
    text: "A judge has asked if the birthday font is real. May I take it back?",
    yes: "Taken back. The judge had already bought a cake.",
    no: "It stays. The judge has drawn a balloon on the verdict.",
    does: { party: false },
    later: true,
    when: (o) => o.party,
  },
  square: {
    from: "arty",
    text: "All our buttons are round. May I make one square, for tension?",
    yes: "One is square. Nobody presses it. Everybody talks about it.",
    no: "All round. The tension is now in me.",
  },
  joke: {
    from: "arty",
    text: "Our error page is so sad. May I put a joke on it?",
    yes: "It’s very funny. People now make errors on purpose.",
    no: "It stays sad. A film festival has invited it.",
  },
  cookies: {
    from: "arty",
    text: "May I make the cookie banner more beautiful?",
    yes: "It’s so beautiful that people reload the page to see it again.",
    no: "It stays ugly. Everybody still says yes to it. I say nothing.",
  },
  white: {
    from: "arty",
    text: "May I remove everything from the home page that isn’t needed?",
    yes: "Done. It’s white now. I left the full stop.",
    no: "Everything stays. Including the snowflakes from 2009.",
  },
  fade: {
    from: "arty",
    text: "May I let the whole website fade in, slowly, like a sunrise?",
    yes: "It’s fading in. The first visitor should see it by lunch.",
    no: "No sunrise. It just stands there suddenly, like a neighbour.",
  },
} satisfies Record<string, Ask>;

const monday = {
  meeting: {
    from: "monday",
    text: "May I turn the weekly meeting into an email?",
    yes: "Done. Eleven people replied to all. We’re meeting about it on Thursday.",
    no: "The meeting stays. Topic: why this isn’t an email.",
  },
  send: {
    from: "monday",
    text: "The newsletter is ready, I think. May I press send?",
    yes: "Sent to 3,000 people. The subject was “DRAFT do not send”.",
    no: "Not sent. I read it once more. Thank you. Really.",
    afterYes: "sorry",
  },
  sorry: {
    from: "monday",
    text: "May I send 3,000 people a second email that says sorry?",
    yes: "Sent. The subject was “DRAFT sorry, do not send”.",
    no: "No sorry, then. Two people wrote back “Who is this?”.",
    later: true,
  },
  friday: {
    from: "monday",
    text: "You have nothing on Friday. May I fix that?",
    yes: "Fixed. Four meetings. One is with yourself, and you’re late.",
    no: "Friday stays empty. I’ve hidden it, so nobody finds it.",
  },
  coming: {
    from: "monday",
    text: "People keep asking “Are you coming?”. May I answer for you?",
    yes: "I said yes to all of them. You’re going to nine weddings.",
    no: "Not answered. They have set a place for you, with a small candle.",
  },
  tuesday: {
    from: "monday",
    text: "May I move Monday to Tuesday? I know what people say about me.",
    yes: "Moved. They complain about Tuesday now. I feel wonderful.",
    no: "Monday stays Monday. I’ll see you then.",
  },
  calm: {
    from: "monday",
    text: "A customer is angry. May I reply “Calm down”?",
    yes: "Replied. The customer is now several customers.",
    no: "I wrote “Sorry, we’ll fix it”. He sent a photo of his dog.",
  },
  birthday: {
    from: "monday",
    text: "It’s somebody’s birthday every day. May I congratulate all of them, now?",
    yes: "Done until 2041. A man in Oslo asks how I know.",
    no: "Not sent. Fourteen people feel no older.",
  },
  signature: {
    from: "monday",
    text: "May I put “Sent from my desk” under all your emails?",
    yes: "Done. Your mother asks why you’re always at your desk.",
    no: "Then nobody will know where you are. I’ll tell them if they ask.",
  },
  plant: {
    from: "monday",
    text: "The plant has never missed a meeting. May I promote it?",
    yes: "It’s your deputy now. It has moved onto your desk.",
    no: "Not promoted. It has dropped one leaf, slowly, in front of everyone.",
    does: { plant: true },
    afterYes: "deputy",
    when: (o) => !o.plant,
  },
  deputy: {
    from: "monday",
    text: "Your deputy, the plant, would like your chair.",
    yes: "It’s in your chair. You’re standing. Meetings are much shorter.",
    no: "Refused. It is growing towards your chair.",
    later: true,
    when: (o) => o.plant,
  },
  lunch: {
    from: "monday",
    text: (o) =>
      `You were at lunch ${o.lunches === 1 ? "once" : `${o.lunches} times`} today. May I say yes for you while you eat?`,
    yes: "I tried. My yes came from the wrong desk, so it didn’t count. Very well made.",
    no: "Your empty chair goes on saying no. People respect it.",
    later: true,
    when: (o) => o.lunches > 0,
  },
} satisfies Record<string, Ask>;

/** Junior, once his potato counts. He asks himself, and he is generous. */
const selfmade = {
  prize: {
    from: "junior",
    text: "can i have a prize. yes i can",
    yes: "i won. it was close",
    no: "i said no to me. it was hard for both of us",
  },
  holiday: {
    from: "junior",
    text: "can i go on holiday. of course junior",
    yes: "i am on holiday. this is a postcard",
    no: "no holiday. i will miss the sea and it will miss me",
  },
  boss: {
    from: "junior",
    text: "can i be head of potatoes",
    yes: "i am head of potatoes now. i have a car",
    no: "someone else is head of potatoes. it is a potato",
  },
  unread: {
    from: "junior",
    text: "can i (i will write the rest later)",
    yes: "i approved it before i finished writing it. it was the servers",
    no: "good. i dont know what it was either",
  },
} satisfies Record<string, Ask>;

const piles = { junior, tidy, shopper, arty, monday, selfmade };
/** Every form there is, as "pile.form". */
export const asks: Readonly<Record<string, Ask>> = Object.fromEntries(
  Object.entries(piles).flatMap(([pile, forms]) =>
    Object.entries(forms as Record<string, Ask>).map(([id, ask]) => {
      const full = (next?: string) => next && `${pile}.${next}`;
      return [
        `${pile}.${id}`,
        {
          ...ask,
          ...(ask.afterYes && { afterYes: full(ask.afterYes) }),
          ...(ask.afterNo && { afterNo: full(ask.afterNo) }),
        },
      ];
    }),
  ),
);
export const selfAsks = Object.keys(selfmade).map((id) => `selfmade.${id}`);
export const baseAsks = Object.keys(asks).filter(
  (id) => !asks[id]!.later && !selfAsks.includes(id),
);
/** What everybody gets first: one that costs you nothing, one of each kind. */
export const opening = [
  "junior.password",
  "arty.crest",
  "shopper.invoice",
  "tidy.folder",
  "monday.send",
  "shopper.ducks",
  "junior.button",
  "arty.khaki",
  "monday.plant",
  "junior.potato",
];

/** What they write when nobody answered in time. Silence is a no. */
export const silence: Record<Agent, readonly string[]> = {
  junior: [
    "nobody said anything so i did nothing. is that right",
    "i waited and then i stopped. i am good at stopping",
  ],
  tidy: [
    "No answer, so I touched nothing. It is all still there. All of it.",
    "Nobody said yes. I have cleaned the window and calmed down.",
  ],
  shopper: [
    "Nobody said yes, so I kept the money. It feels strange.",
    "No answer, no shopping. I walked past the shop three times.",
  ],
  arty: [
    "Silence. I took it as a no, and as a review.",
    "No answer. I changed nothing, dramatically.",
  ],
  monday: [
    "You didn’t answer, so I did nothing. I’ve written that down.",
    "No answer means no. I’ve put “no” in your calendar.",
  ],
};
