import type { AgentSeatKind, AgentSlot } from "@hub/contracts";
import { QrCode } from "../components/QrCode";
import { formatRemaining } from "./agentApi";

/**
 * One side's link, as a card on the floor of the room. Only one card lies face
 * up at a time, and the other's link is not in the page at all, so one glance
 * or screenshot never shows both.
 */
export function ConnectCard({
  slot,
  kind,
  label,
  link,
  message,
  faceUp,
  joinedAs,
  claimLeft,
  outdated,
  renewing,
  copied,
  onTurn,
  onRenew,
  onCopy,
}: {
  slot: AgentSlot;
  kind: AgentSeatKind;
  label: string;
  link: string;
  /** What the person pastes into the agent's chat; it contains the link. */
  message: string;
  faceUp: boolean;
  /** Null until the side joined; then its name, maybe "". */
  joinedAs: string | null;
  /** Milliseconds the link can still be used. */
  claimLeft: number;
  /** Somebody made a newer link elsewhere, so the one here is dead. */
  outdated: boolean;
  renewing: boolean;
  copied: string | null;
  onTurn(): void;
  onRenew(): void;
  onCopy(key: string, text: string): void;
}) {
  const phone = kind === "phone";
  const joined = joinedAs !== null;
  const expired = !joined && claimLeft <= 0;
  const copyLabel = (key: string, text: string) =>
    copied === key ? "Copied" : text;

  return (
    <section
      className={`ac-card ac-card-${phone ? "phone" : slot}`}
      aria-label={label}
    >
      <header>
        <h2>{label}</h2>
        <p>
          {joined ? (
            joinedAs ? (
              `Joined as ${joinedAs}`
            ) : (
              "Joined"
            )
          ) : expired ? (
            "Link expired"
          ) : outdated ? (
            "Link replaced"
          ) : (
            <>
              Link works for <time>{formatRemaining(claimLeft)}</time>
            </>
          )}
        </p>
      </header>

      {joined ? (
        <div className="ac-card-body">
          <p>
            {phone ? "Your phone is" : "This agent is"} inside, so its link is
            used up. To swap it for another one, open the conversation and
            choose <b>Replace</b>.
          </p>
        </div>
      ) : expired || outdated ? (
        <div className="ac-card-body">
          <p>
            {expired
              ? "This link expired before anyone joined."
              : "A newer link was made on the watch page, so the one here no longer works. If you lost that one too, make another."}
          </p>
          <button
            type="button"
            className="ac-btn"
            disabled={renewing}
            onClick={onRenew}
          >
            {renewing ? "Making it…" : "New link"}
          </button>
        </div>
      ) : faceUp ? (
        <div className="ac-card-body ac-card-up">
          {phone ? (
            <>
              <div className="ac-scan">
                <QrCode value={link} label="QR code for your phone’s link" />
                <p>
                  Scan this with your phone’s camera. It opens the LinkWell app,
                  or a chat page in the browser.
                </p>
              </div>
              <p className="ac-text">{link}</p>
              <div className="ac-row">
                <button
                  type="button"
                  className="ac-btn"
                  onClick={() => onCopy(`link-${slot}`, link)}
                >
                  {copyLabel(`link-${slot}`, "Copy the link")}
                </button>
                <Renew busy={renewing} onRenew={onRenew} />
              </div>
            </>
          ) : (
            <>
              <p>Paste this into the chat of {label}:</p>
              <p className="ac-text">{message}</p>
              <div className="ac-row">
                <button
                  type="button"
                  className="ac-btn"
                  onClick={() => onCopy(`message-${slot}`, message)}
                >
                  {copyLabel(`message-${slot}`, `Copy for ${label}`)}
                </button>
                <button
                  type="button"
                  className="ac-link"
                  onClick={() => onCopy(`link-${slot}`, link)}
                >
                  {copyLabel(`link-${slot}`, "Copy only the link")}
                </button>
                <Renew busy={renewing} onRenew={onRenew} />
              </div>
              <details>
                <summary>The link as a QR code</summary>
                <QrCode
                  value={link}
                  label={`QR code for the link of ${label}`}
                />
              </details>
            </>
          )}
        </div>
      ) : (
        <button type="button" className="ac-card-back" onClick={onTurn}>
          <span>
            {phone
              ? "Show the code for your phone"
              : `Show the link for ${label}`}
          </span>
        </button>
      )}
    </section>
  );
}

function Renew({ busy, onRenew }: { busy: boolean; onRenew(): void }) {
  return (
    <button
      type="button"
      className="ac-link"
      disabled={busy}
      title="Makes a fresh link. The old one stops working."
      onClick={onRenew}
    >
      {busy ? "Making it…" : "New link"}
    </button>
  );
}
