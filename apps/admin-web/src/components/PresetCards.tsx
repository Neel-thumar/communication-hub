import { devicePresets, type DevicePreset } from "../lib/presets";

/** Pick what kind of device this is. A radio group, so keyboards work too. */
export function PresetCards({
  value,
  onChange,
}: {
  value: DevicePreset["id"];
  onChange: (preset: DevicePreset) => void;
}) {
  return (
    <div
      role="radiogroup"
      aria-label="What kind of device is it?"
      className="grid gap-2 sm:grid-cols-2"
    >
      {devicePresets.map((preset) => {
        const on = preset.id === value;
        return (
          <button
            key={preset.id}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(preset)}
            className={`flex items-start gap-3 rounded-xl p-3 text-left ring-1 transition ${
              on
                ? "bg-indigo-50 ring-2 ring-indigo-600"
                : "bg-white ring-slate-200 hover:bg-slate-50"
            }`}
          >
            <span className="text-2xl" aria-hidden="true">
              {preset.emoji}
            </span>
            <span>
              <span className="block text-sm font-medium text-slate-900">
                {preset.label}
              </span>
              <span className="block text-xs text-slate-500">
                {preset.blurb}
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
