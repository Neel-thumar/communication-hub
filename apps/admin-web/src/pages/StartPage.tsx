import { useCallback, useState } from "react";
import { Link } from "react-router";
import type { ChannelDto, DeviceDto } from "../api/client";
import { errorMessage } from "../components/dialogs";
import { PairingBox } from "../components/PairingBox";
import { PresetCards } from "../components/PresetCards";
import {
  Button,
  Card,
  ErrorBanner,
  Field,
  PageHeader,
  Select,
  TextInput,
} from "../components/ui";
import { useApi } from "../lib/auth";
import { devicePresets, type DevicePreset } from "../lib/presets";
import { useResource } from "../lib/useResource";

const NEW_CHAT = "__new__";

/**
 * Guided setup in three plain steps: what are you connecting, which chat, and
 * a code to type on it. Everything it makes is also available on the normal
 * pages; this just hides the order of operations.
 */
export function StartPage() {
  const api = useApi();
  const loadChannels = useCallback(() => api.listChannels(), [api]);
  const channels = useResource(loadChannels);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [preset, setPreset] = useState<DevicePreset>(devicePresets[0]!);
  const [name, setName] = useState(devicePresets[0]!.name);
  const [edited, setEdited] = useState(false);
  const [chat, setChat] = useState<string>(NEW_CHAT);
  const [chatName, setChatName] = useState("General");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Kept across retries so a second attempt never makes duplicates.
  const [device, setDevice] = useState<DeviceDto | null>(null);
  const [created, setCreated] = useState<ChannelDto | null>(null);

  const mine = (channels.data ?? []).filter(
    (c) => (c.role ?? "owner") !== "readonly" && c.status === "active",
  );
  const chosen = chat === NEW_CHAT ? null : mine.find((c) => c.id === chat);

  async function finish() {
    setBusy(true);
    setError(null);
    try {
      const made = device ?? (await api.createDevice(name.trim()));
      setDevice(made);
      let target: ChannelDto | undefined = created ?? chosen ?? undefined;
      if (!target) {
        target = await api.createChannel({
          type: "chat",
          name: chatName.trim(),
        });
        setCreated(target);
      }
      await api.assignChannel(made.id, target.id);
      setStep(3);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const steps = ["What are you connecting?", "Which chat?", "Connect it"];
  return (
    <>
      <PageHeader
        title="Set up a device"
        description="Three short steps. You can change everything later on the normal pages."
      />
      <ol
        aria-label="Progress"
        className="mb-4 flex flex-wrap items-center gap-2 text-sm"
      >
        {steps.map((label, i) => (
          <li
            key={label}
            aria-current={step === i + 1 ? "step" : undefined}
            className={`flex items-center gap-2 rounded-full px-3 py-1 ${
              step === i + 1
                ? "bg-indigo-600 text-white"
                : step > i + 1
                  ? "bg-emerald-100 text-emerald-800"
                  : "bg-slate-100 text-slate-600"
            }`}
          >
            <span className="font-semibold">{i + 1}</span>
            {label}
          </li>
        ))}
      </ol>

      <Card className="p-5">
        {error && (
          <div className="mb-4">
            <ErrorBanner message={error} />
          </div>
        )}

        {step === 1 && (
          <div className="space-y-4">
            <PresetCards
              value={preset.id}
              onChange={(next) => {
                setPreset(next);
                if (!edited) setName(next.name);
              }}
            />
            <Field
              label="Give it a name"
              hint="You will see this name in chats."
            >
              {({ id, describedBy }) => (
                <TextInput
                  id={id}
                  aria-describedby={describedBy}
                  value={name}
                  maxLength={100}
                  onChange={(e) => {
                    setEdited(true);
                    setName(e.target.value);
                  }}
                />
              )}
            </Field>
            <div className="flex justify-end">
              <Button
                variant="primary"
                disabled={!name.trim()}
                onClick={() => setStep(2)}
              >
                Next
              </Button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <Field
              label="Which chat should it use?"
              hint="A chat is where messages go. You can add more devices to it later."
            >
              {({ id, describedBy }) => (
                <Select
                  id={id}
                  aria-describedby={describedBy}
                  value={chat}
                  onChange={(e) => setChat(e.target.value)}
                >
                  <option value={NEW_CHAT}>Start a new chat</option>
                  {mine.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            {chat === NEW_CHAT && (
              <Field label="Name of the new chat">
                {({ id }) => (
                  <TextInput
                    id={id}
                    value={chatName}
                    maxLength={100}
                    onChange={(e) => setChatName(e.target.value)}
                  />
                )}
              </Field>
            )}
            <div className="flex justify-between">
              <Button onClick={() => setStep(1)} disabled={busy}>
                Back
              </Button>
              <Button
                variant="primary"
                loading={busy}
                disabled={chat === NEW_CHAT && !chatName.trim()}
                onClick={finish}
              >
                Set it up
              </Button>
            </div>
          </div>
        )}

        {step === 3 && device && (
          <div className="space-y-4">
            <p className="text-sm text-slate-700">
              <b>{device.name}</b> is ready and can use{" "}
              <b>{(created ?? chosen)?.name}</b>. Make a code and type it on the
              device.
            </p>
            <PairingBox deviceId={device.id} preset={preset} />
            <div className="flex flex-wrap justify-between gap-2 border-t border-slate-200 pt-4">
              <Link
                to="/devices"
                className="text-sm font-medium text-indigo-700 hover:underline"
              >
                See all my devices
              </Link>
              <a
                href="/linkwell-chat"
                className="rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-indigo-500"
              >
                Open the chat page
              </a>
            </div>
          </div>
        )}
      </Card>
    </>
  );
}
