import { useCallback, useState } from "react";
import type { ChannelDto, DeviceDto } from "../api/client";
import { errorMessage } from "../components/dialogs";
import { useApi } from "./auth";
import { useToast } from "./toast";

/** Assign or unassign a channel to a device, with a toast either way. */
export function useAssign(onChanged: () => void) {
  const api = useApi();
  const notify = useToast();
  const [busy, setBusy] = useState(false);

  const run = useCallback(
    async (action: () => Promise<void>, done: string) => {
      setBusy(true);
      try {
        await action();
        notify(done);
        onChanged();
      } catch (error) {
        notify(errorMessage(error), "error");
      } finally {
        setBusy(false);
      }
    },
    [notify, onChanged],
  );

  return {
    busy,
    assign: (device: DeviceDto, channel: ChannelDto) =>
      run(
        () => api.assignChannel(device.id, channel.id),
        `“${device.name}” can now use “${channel.name}”.`,
      ),
    unassign: (device: DeviceDto, channel: ChannelDto) =>
      run(
        () => api.unassignChannel(device.id, channel.id),
        `“${device.name}” no longer uses “${channel.name}”.`,
      ),
  };
}
