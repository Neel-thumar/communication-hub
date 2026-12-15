import { useCallback, useState } from "react";
import type { SettingDto } from "../api/client";
import { errorMessage } from "../components/dialogs";
import {
  Badge,
  Button,
  Card,
  ErrorBanner,
  LoadingRows,
  PageHeader,
  TextInput,
} from "../components/ui";
import { useApi } from "../lib/auth";
import { formatRelative } from "../lib/format";
import { useToast } from "../lib/toast";
import { useResource } from "../lib/useResource";

type Value = boolean | number | string;

const groups: { id: SettingDto["group"]; title: string; blurb: string }[] = [
  {
    id: "access",
    title: "Access",
    blurb: "Who can get in and how devices connect.",
  },
  { id: "limits", title: "Limits", blurb: "Defaults for every account." },
  { id: "features", title: "Features", blurb: "Behaviour for new accounts." },
  {
    id: "agents",
    title: "Agent connect",
    blurb:
      "Public, account-free rooms where two AI agents talk (/agent-connect). Timing changes apply to new rooms; size limits apply at once.",
  },
  {
    id: "maintenance",
    title: "Maintenance",
    blurb: "Pause changes or tell members something.",
  },
];

function Switch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 ${
        checked ? "bg-indigo-600" : "bg-slate-300"
      }`}
    >
      <span
        className={`absolute top-0.5 left-0.5 size-5 rounded-full bg-white shadow transition-transform ${
          checked ? "translate-x-5" : ""
        }`}
      />
    </button>
  );
}

function Row({
  setting,
  value,
  onChange,
}: {
  setting: SettingDto;
  value: Value;
  onChange: (next: Value) => void;
}) {
  const changed = value !== setting.value;
  return (
    <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3 px-5 py-4">
      <div className="min-w-0 flex-1 basis-72">
        <div className="flex flex-wrap items-center gap-2">
          <label
            htmlFor={`s-${setting.key}`}
            className="text-sm font-medium text-slate-900"
          >
            {setting.label}
          </label>
          {changed && <Badge tone="amber">Unsaved</Badge>}
          {!changed && !setting.isDefault && (
            <Badge tone="indigo">Changed</Badge>
          )}
        </div>
        <p className="mt-0.5 text-sm text-slate-600">{setting.description}</p>
        {setting.updatedAt && setting.updatedBy && (
          <p className="mt-1 text-xs text-slate-500">
            Last changed {formatRelative(setting.updatedAt)} by{" "}
            {setting.updatedBy}
          </p>
        )}
      </div>
      <div className="flex items-center gap-3">
        {setting.type === "boolean" ? (
          <Switch
            label={setting.label}
            checked={value === true}
            onChange={onChange}
          />
        ) : setting.type === "integer" ? (
          <TextInput
            id={`s-${setting.key}`}
            type="number"
            inputMode="numeric"
            min={setting.min}
            max={setting.max}
            className="w-28"
            value={String(value)}
            onChange={(e) =>
              onChange(e.target.value === "" ? NaN : Number(e.target.value))
            }
          />
        ) : (
          <TextInput
            id={`s-${setting.key}`}
            className="w-72 max-w-full"
            maxLength={setting.maxLength}
            value={String(value)}
            onChange={(e) => onChange(e.target.value)}
          />
        )}
        {value !== setting.default && (
          <button
            type="button"
            onClick={() => onChange(setting.default)}
            className="text-xs font-medium text-indigo-700 hover:underline"
          >
            Use default
          </button>
        )}
      </div>
    </div>
  );
}

/** Platform flags kept in the database: change one and it applies within seconds, no redeploy. */
export function SettingsPage() {
  const api = useApi();
  const toast = useToast();
  const load = useCallback(() => api.listSettings(), [api]);
  const { data, error, reload } = useResource(load);
  const [saved, setSaved] = useState<SettingDto[] | null>(null);
  const [draft, setDraft] = useState<Record<string, Value>>({});
  const [saving, setSaving] = useState(false);
  const settings = saved ?? data;

  if (error)
    return <ErrorBanner message={errorMessage(error)} onRetry={reload} />;
  if (!settings) {
    return (
      <Card>
        <LoadingRows />
      </Card>
    );
  }

  const changes: Record<string, Value> = {};
  for (const s of settings) {
    const v = draft[s.key];
    if (v !== undefined && v !== s.value) changes[s.key] = v;
  }
  const count = Object.keys(changes).length;
  const invalid = settings.some((s) => {
    const v = changes[s.key];
    return (
      s.type === "integer" &&
      v !== undefined &&
      (!Number.isInteger(v) ||
        (v as number) < (s.min ?? 0) ||
        (v as number) > (s.max ?? Infinity))
    );
  });

  async function save() {
    setSaving(true);
    try {
      setSaved(await api.updateSettings(changes));
      setDraft({});
      toast("Settings saved");
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Settings"
        description="Platform flags stored in the database. Saving applies to everyone within a few seconds; nothing needs a restart."
        actions={
          <>
            <Button
              disabled={count === 0 || saving}
              onClick={() => setDraft({})}
            >
              Discard
            </Button>
            <Button
              variant="primary"
              loading={saving}
              disabled={count === 0 || invalid}
              onClick={save}
            >
              {count > 0
                ? `Save ${count} change${count === 1 ? "" : "s"}`
                : "Save"}
            </Button>
          </>
        }
      />
      <div className="space-y-6">
        {groups.map((group) => {
          const rows = settings.filter((s) => s.group === group.id);
          if (rows.length === 0) return null;
          return (
            <Card key={group.id}>
              <div className="border-b border-slate-200 px-5 py-4">
                <h2 className="text-sm font-semibold text-slate-900">
                  {group.title}
                </h2>
                <p className="text-sm text-slate-500">{group.blurb}</p>
              </div>
              <div className="divide-y divide-slate-100">
                {rows.map((s) => (
                  <Row
                    key={s.key}
                    setting={s}
                    value={draft[s.key] ?? s.value}
                    onChange={(next) =>
                      setDraft((d) => ({ ...d, [s.key]: next }))
                    }
                  />
                ))}
              </div>
            </Card>
          );
        })}
      </div>
    </>
  );
}
