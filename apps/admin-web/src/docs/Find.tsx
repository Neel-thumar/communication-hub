import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Link } from "react-router";
import { find } from "./find";

/** The button in the header and the dialog it opens. `/` opens it too. */
export function Find() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState("");
  const hits = find(query);

  function open() {
    if (!dialog.current?.open) dialog.current?.showModal();
    dialog.current?.querySelector("input")?.select();
  }
  const close = () => dialog.current?.close();

  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      const at = event.target as HTMLElement | null;
      if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey)
        return;
      if (at?.closest?.("input, textarea, select, [contenteditable]")) return;
      event.preventDefault();
      open();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  /** Up and down walk from the field through the results. */
  function onKeyDown(event: KeyboardEvent) {
    const stops = Array.from(
      dialog.current?.querySelectorAll<HTMLElement>("input, li a") ?? [],
    );
    const at = stops.indexOf(document.activeElement as HTMLElement);
    if (event.key === "Enter" && at === 0) {
      event.preventDefault();
      stops[1]?.click();
      return;
    }
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    stops[(at + step + stops.length) % stops.length]?.focus();
  }

  return (
    <>
      <button type="button" className="d-find-open" onClick={open}>
        Find <kbd aria-hidden="true">/</kbd>
      </button>
      <dialog
        ref={dialog}
        className="d-find"
        aria-label="Find in the docs"
        onKeyDown={onKeyDown}
        onClick={(event) => {
          if (event.target === dialog.current) close();
        }}
      >
        <div className="d-find-box">
          <div className="d-find-top">
            <input
              type="search"
              aria-label="Find"
              placeholder="A word, an address or an error text"
              autoComplete="off"
              spellCheck={false}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            <button type="button" onClick={close}>
              Close
            </button>
          </div>
          <p className="d-sr" role="status">
            {query.trim() &&
              `${hits.length} ${hits.length === 1 ? "result" : "results"}`}
          </p>
          {hits.length > 0 && (
            <ul>
              {hits.map((hit) => (
                <li key={hit.to + hit.title}>
                  <Link to={hit.to} onClick={close}>
                    <b>{hit.title}</b>
                    <span>{hit.about}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {query.trim() && hits.length === 0 && (
            <ul>
              <li className="d-find-none">Nothing with these words. Try:</li>
              <li>
                <Link to="/docs/errors" onClick={close}>
                  <b>Errors and limits</b>
                  <span>What each error means and what to check</span>
                </Link>
              </li>
              <li>
                <Link to="/docs/api" onClick={close}>
                  <b>All endpoints</b>
                  <span>Every address, on one page</span>
                </Link>
              </li>
            </ul>
          )}
        </div>
      </dialog>
    </>
  );
}
