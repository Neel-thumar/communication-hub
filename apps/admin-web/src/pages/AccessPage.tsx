import { useCallback, useState } from "react";
import { errorMessage } from "../components/dialogs";
import {
  Badge,
  Card,
  EmptyState,
  ErrorBanner,
  LoadingRows,
  PageHeader,
  TextInput,
} from "../components/ui";
import { pairKey } from "../lib/access";
import { useApi } from "../lib/auth";
import { useToast } from "../lib/toast";
import { useResource } from "../lib/useResource";

function Explainer() {
  const steps = [
    {
      title: "Device",
      text: "Like a user account. Every laptop, phone, script or sensor is one device.",
    },
    {
      title: "Channels",
      text: "A device is assigned the channels it may use. Tick a box below to give or take away access.",
    },
    {
      title: "Tokens",
      text: "A device signs in with a token. A token reaches the device's channels (or a subset you pick). Manage tokens on the Devices page.",
    },
  ];
  return (
    <Card className="mb-6 p-5">
      <h2 className="text-sm font-semibold text-slate-900">How access works</h2>
      <ol className="mt-3 grid gap-3 sm:grid-cols-3">
        {steps.map((step, i) => (
          <li key={step.title} className="flex gap-3 text-sm">
            <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-xs font-semibold text-indigo-700">
              {i + 1}
            </span>
            <span>
              <strong className="block font-medium text-slate-900">
                {step.title}
              </strong>
              <span className="text-slate-600">{step.text}</span>
            </span>
          </li>
        ))}
      </ol>
    </Card>
  );
}

export function AccessPage() {
  const api = useApi();
  const notify = useToast();
  const [filter, setFilter] = useState("");
  // Changes the person made that the server may not have confirmed yet; a
  // failed one is removed again, which rolls the cell back.
  const [overlay, setOverlay] = useState<Map<string, boolean>>(new Map());
  const [inFlight, setInFlight] = useState<Set<string>>(new Set());
  // Drag a device name onto a channel heading to give it that channel.
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);

  const loadDevices = useCallback(() => api.listDevices(), [api]);
  const loadChannels = useCallback(() => api.listChannels(), [api]);
  const loadAssignments = useCallback(() => api.listAssignments(), [api]);
  const devices = useResource(loadDevices);
  const channels = useResource(loadChannels);
  const assignments = useResource(loadAssignments);

  const failed = devices.error ?? channels.error ?? assignments.error;
  const ready = devices.data && channels.data && assignments.data;
  const retry = () => {
    devices.reload();
    channels.reload();
    assignments.reload();
  };

  const server = new Set(
    assignments.data?.map((a) => pairKey(a.deviceId, a.channelId)),
  );
  const has = (deviceId: string, channelId: string) => {
    const key = pairKey(deviceId, channelId);
    return overlay.get(key) ?? server.has(key);
  };

  async function toggle(
    deviceId: string,
    deviceName: string,
    channelId: string,
    channelName: string,
  ) {
    const key = pairKey(deviceId, channelId);
    const next = !has(deviceId, channelId);
    setOverlay((m) => new Map(m).set(key, next));
    setInFlight((s) => new Set(s).add(key));
    try {
      await (next
        ? api.assignChannel(deviceId, channelId)
        : api.unassignChannel(deviceId, channelId));
      notify(
        next
          ? `“${deviceName}” can now use “${channelName}”.`
          : `“${deviceName}” no longer uses “${channelName}”.`,
      );
    } catch (error) {
      setOverlay((m) => {
        const copy = new Map(m);
        copy.delete(key);
        return copy;
      });
      notify(errorMessage(error), "error");
    } finally {
      setInFlight((s) => {
        const copy = new Set(s);
        copy.delete(key);
        return copy;
      });
    }
  }

  function drop(channelId: string, channelName: string, fallback: string) {
    const device = devices.data?.find((d) => d.id === fallback);
    setDragging(null);
    setOver(null);
    if (!device || device.status !== "active" || has(device.id, channelId)) {
      return;
    }
    void toggle(device.id, device.name, channelId, channelName);
  }

  const query = filter.trim().toLowerCase();
  const rows = devices.data?.filter(
    (d) => !query || d.name.toLowerCase().includes(query),
  );
  const columns = channels.data?.filter(
    (c) => !query || c.name.toLowerCase().includes(query),
  );
  // A search that names a channel should show that column for every device.
  const shownRows =
    rows && columns && rows.length === 0 && columns.length > 0
      ? devices.data
      : rows;
  const shownColumns =
    rows && columns && columns.length === 0 && rows.length > 0
      ? channels.data
      : columns;

  const countFor = (predicate: (key: string) => boolean) =>
    [...(assignments.data ?? [])]
      .map((a) => pairKey(a.deviceId, a.channelId))
      .filter(predicate).length;

  return (
    <>
      <PageHeader
        title="Access"
        description="Who can use what, on one screen. Each row is a device and each column a channel; a ticked box means that device may read and publish there (as far as its tokens allow). Tip: drag a device name onto a channel heading to connect them."
      />
      <Explainer />

      {failed ? (
        <ErrorBanner message={errorMessage(failed)} onRetry={retry} />
      ) : !ready || !shownRows || !shownColumns ? (
        <Card>
          <LoadingRows />
        </Card>
      ) : (devices.data?.length ?? 0) === 0 ||
        (channels.data?.length ?? 0) === 0 ? (
        <Card>
          <EmptyState
            title="Nothing to connect yet"
            description="Register at least one device and create one channel, then come back to link them."
          />
        </Card>
      ) : (
        <Card>
          <div className="border-b border-slate-200 p-4">
            <div className="w-full sm:w-72">
              <TextInput
                type="search"
                aria-label="Filter devices and channels"
                placeholder="Filter by device or channel name…"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              />
            </div>
          </div>
          {shownRows.length === 0 && shownColumns.length === 0 ? (
            <EmptyState
              title="Nothing matches"
              description="Try a different name."
            />
          ) : (
            <div className="max-h-[70vh] overflow-auto">
              <table className="min-w-full border-separate border-spacing-0 text-sm">
                <thead>
                  <tr>
                    <th
                      scope="col"
                      className="sticky top-0 left-0 z-20 min-w-44 border-b border-slate-200 bg-white px-4 py-3 text-left text-xs font-semibold tracking-wide text-slate-500 uppercase"
                    >
                      Device
                    </th>
                    {shownColumns.map((channel) => (
                      <th
                        key={channel.id}
                        scope="col"
                        data-drop-channel={channel.id}
                        onDragOver={(e) => {
                          if (!dragging) return;
                          e.preventDefault();
                          setOver(channel.id);
                        }}
                        onDragLeave={() => setOver(null)}
                        onDrop={(e) => {
                          e.preventDefault();
                          drop(
                            channel.id,
                            channel.name,
                            e.dataTransfer.getData("text/plain") ||
                              (dragging ?? ""),
                          );
                        }}
                        className={`sticky top-0 z-10 min-w-28 border-b border-slate-200 bg-white px-3 py-3 text-center align-bottom ${
                          channel.status === "active" ? "" : "opacity-50"
                        } ${over === channel.id ? "bg-indigo-50 ring-2 ring-indigo-500 ring-inset" : ""}`}
                      >
                        <div
                          className="mx-auto max-w-32 truncate text-xs font-semibold text-slate-800"
                          title={channel.name}
                        >
                          {channel.name}
                        </div>
                        <div className="mt-1 flex justify-center gap-1">
                          <Badge
                            tone={channel.type === "chat" ? "sky" : "indigo"}
                          >
                            {channel.type === "chat" ? "Chat" : "JSON"}
                          </Badge>
                          {channel.status !== "active" && <Badge>Off</Badge>}
                        </div>
                        <div className="mt-1 text-[11px] font-normal text-slate-500">
                          {countFor((k) => k.endsWith(`:${channel.id}`))}{" "}
                          devices
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {shownRows.map((device) => (
                    <tr
                      key={device.id}
                      className={device.status === "active" ? "" : "opacity-50"}
                    >
                      <th
                        scope="row"
                        draggable={device.status === "active"}
                        onDragStart={(e) => {
                          e.dataTransfer.setData("text/plain", device.id);
                          e.dataTransfer.effectAllowed = "link";
                          setDragging(device.id);
                        }}
                        onDragEnd={() => {
                          setDragging(null);
                          setOver(null);
                        }}
                        className={`sticky left-0 z-10 border-b border-slate-100 bg-white px-4 py-3 text-left font-medium text-slate-900 ${
                          device.status === "active" ? "cursor-grab" : ""
                        }`}
                      >
                        <div className="max-w-52 truncate" title={device.name}>
                          {device.name}
                        </div>
                        <div className="text-xs font-normal text-slate-500">
                          {device.status === "active" ? "" : "Disabled · "}
                          {countFor((k) => k.startsWith(`${device.id}:`))}{" "}
                          channels
                        </div>
                      </th>
                      {shownColumns.map((channel) => {
                        const key = pairKey(device.id, channel.id);
                        const on = has(device.id, channel.id);
                        return (
                          <td
                            key={channel.id}
                            className="border-b border-slate-100 px-3 py-3 text-center"
                          >
                            <button
                              type="button"
                              role="checkbox"
                              aria-checked={on}
                              aria-label={`${device.name} can use ${channel.name}`}
                              disabled={inFlight.has(key)}
                              onClick={() =>
                                void toggle(
                                  device.id,
                                  device.name,
                                  channel.id,
                                  channel.name,
                                )
                              }
                              className={`inline-flex size-8 items-center justify-center rounded-lg ring-1 transition-colors disabled:opacity-50 ${
                                on
                                  ? "bg-indigo-600 text-white ring-indigo-600 hover:bg-indigo-500"
                                  : "bg-white text-transparent ring-slate-300 hover:bg-slate-50 hover:text-slate-300"
                              }`}
                            >
                              <span aria-hidden="true">✓</span>
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}
    </>
  );
}
