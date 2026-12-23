import { firstLook } from "./map";
import { Gnome } from "./scene";

/** The same frame from behind, with what you would really build. */
export function AfterToy() {
  return (
    <section className="pf-behind" aria-labelledby="pf-behind-title">
      <div className="pf-back">
        <svg
          viewBox="0 0 400 60"
          preserveAspectRatio="none"
          className="pf-wire"
          aria-hidden="true"
        >
          <path
            d="M60 60L200 8L340 60"
            fill="none"
            stroke="#2a160c"
            strokeWidth="2.5"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        {/* So this is where he spent the winter. */}
        <svg viewBox="0 0 34 52" className="pf-stowaway" aria-hidden="true">
          <Gnome look={firstLook} />
        </svg>
        <div className="pf-board">
          <h2 id="pf-behind-title">Now from behind</h2>
          <ul>
            <li>
              <h3>Your end</h3>
              <p>
                One command. It gives every picture a fresh key, seals it and
                uploads it. The key follows in an encrypted message.
              </p>
            </li>
            <li>
              <h3>The hub</h3>
              <p>
                One encrypted channel. It sees who, when and how big. When every
                other device has confirmed, the file is deleted. If one never
                does, it goes after 14 days.
              </p>
            </li>
            <li>
              <h3>Her end</h3>
              <p>
                An old tablet or a Raspberry Pi. It opens the picture, saves it,
                and only then confirms. Two buttons answer: a heart, and “Ring
                me”.
              </p>
            </li>
          </ul>
          <p className="pf-warning">
            Keep your originals. After that, the copy on her frame is the only
            other one. And the real hub counts bytes, not four pegs. It can’t
            tell a goose from a tablecloth.
          </p>
        </div>
      </div>
    </section>
  );
}
