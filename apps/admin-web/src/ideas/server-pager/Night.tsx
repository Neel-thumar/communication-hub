import { Quill } from "./Quill";

const log: readonly {
  at: string;
  what: string;
  why: string;
  loud?: boolean;
}[] = [
  {
    at: "03:00",
    what: "Looks. Writes four numbers. Says nothing.",
    why: "One snapshot a minute goes to a json channel. Nobody’s phone buzzes.",
  },
  {
    at: "03:14",
    what: "Disk 91%. Stomps once.",
    why: "One message in the chat channel, the one your phone listens to.",
    loud: true,
  },
  {
    at: "03:15",
    what: "Still 91%. Doesn’t stomp.",
    why: "Your script remembers that it has called, in a small file, so even a restart doesn’t make it call twice.",
  },
  {
    at: "03:52",
    what: "Disk 85%. May stomp again.",
    why: "A few points below the mark, or a number that dances on the line would ring all night.",
  },
  {
    at: "04:10",
    what: "Somebody writes “status”. Reads the chart aloud.",
    why: "She waits on one open request, so the answer takes a second and not a minute.",
    loud: true,
  },
  {
    at: "04:11",
    what: "Somebody writes “sing”. Looks at them.",
    why: "The script compares the text with one word. Whatever else you write is never run, and never answered.",
  },
  {
    at: "04:30",
    what: "The lights go out. Writes nothing.",
    why: "A server that is off can’t call you. If that worries you, let a second machine watch for missing snapshots.",
  },
];

/** What the script does, as the page she keeps herself. */
export function Night() {
  return (
    <section className="sp-night" aria-labelledby="sp-night-title">
      <div className="sp-night-top">
        <h2 id="sp-night-title">You build the bird</h2>
        <p>
          One small script on the server you worry about. The patient you have
          already.
        </p>
        <Quill value={56} />
      </div>
      <ol>
        {log.map((l) => (
          <li key={l.at} data-loud={l.loud}>
            <time>{l.at}</time>
            <h3>{l.what}</h3>
            <p>{l.why}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
