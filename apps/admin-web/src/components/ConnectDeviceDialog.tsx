import { useState } from "react";
import type { DeviceDto } from "../api/client";
import { devicePresets, type DevicePreset } from "../lib/presets";
import { Modal } from "./dialogs";
import { PairingBox } from "./PairingBox";
import { PresetCards } from "./PresetCards";
import { Button } from "./ui";

/** Connect a device with a code; raw tokens live behind "Advanced". */
export function ConnectDeviceDialog({
  device,
  onClose,
  onAdvanced,
}: {
  device: DeviceDto;
  onClose: () => void;
  /** Opens the classic "issue a token" form for this device. */
  onAdvanced: () => void;
}) {
  const [preset, setPreset] = useState<DevicePreset>(devicePresets[0]!);
  return (
    <Modal
      title={`Connect ${device.name}`}
      description="Make a short code and type it on the device. No long key to copy."
      onClose={onClose}
    >
      <div className="space-y-5">
        <PresetCards value={preset.id} onChange={setPreset} />
        <PairingBox deviceId={device.id} preset={preset} />
        <details className="rounded-lg bg-slate-50 p-3 text-sm">
          <summary className="cursor-pointer font-medium text-slate-700">
            Advanced
          </summary>
          <p className="mt-2 text-slate-600">
            For scripts and the API you can issue a token yourself and choose
            exactly what it may do.
          </p>
          <Button className="mt-2" size="sm" onClick={onAdvanced}>
            Issue a token instead
          </Button>
        </details>
        <div className="flex justify-end">
          <Button onClick={onClose}>Done</Button>
        </div>
      </div>
    </Modal>
  );
}
