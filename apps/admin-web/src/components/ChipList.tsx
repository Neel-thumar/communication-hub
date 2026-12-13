import { Select } from "./ui";

export interface Chip {
  id: string;
  label: string;
  dim?: boolean;
}

/** Removable chips plus a picker that adds one more from `options`. */
export function ChipList({
  items,
  options,
  noun,
  emptyText,
  busy = false,
  onAdd,
  onRemove,
}: {
  items: Chip[];
  options: Chip[];
  /** Singular noun for labels, e.g. "channel". */
  noun: string;
  emptyText: string;
  busy?: boolean;
  onAdd: (id: string) => void;
  onRemove: (id: string) => void;
}) {
  return (
    <div className="space-y-3">
      {items.length === 0 ? (
        <p className="text-sm text-slate-500">{emptyText}</p>
      ) : (
        <ul className="flex flex-wrap gap-2">
          {items.map((item) => (
            <li
              key={item.id}
              className={`inline-flex items-center gap-1 rounded-full bg-indigo-50 py-1 pr-1 pl-3 text-sm text-indigo-800 ring-1 ring-indigo-600/20 ${
                item.dim ? "opacity-60" : ""
              }`}
            >
              {item.label}
              <button
                type="button"
                disabled={busy}
                aria-label={`Remove ${item.label}`}
                onClick={() => onRemove(item.id)}
                className="flex size-5 items-center justify-center rounded-full text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
              >
                <span aria-hidden="true">×</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {options.length > 0 && (
        <div className="max-w-xs">
          <Select
            aria-label={`Add ${noun}`}
            value=""
            disabled={busy}
            onChange={(e) => e.target.value && onAdd(e.target.value)}
          >
            <option value="">Add a {noun}…</option>
            {options.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </Select>
        </div>
      )}
    </div>
  );
}
