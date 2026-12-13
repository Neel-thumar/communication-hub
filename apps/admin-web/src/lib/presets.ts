/** Friendly starting points for a new device: a name, permissions and lifetime. */
export interface DevicePreset {
  id: "phone" | "laptop" | "tablet" | "server" | "script";
  label: string;
  emoji: string;
  /** Suggested device name; the person can change it. */
  name: string;
  blurb: string;
  scopes: string[];
  ttlDays: number;
}

const chatScopes = ["device:read", "channel:read", "channel:publish"];

export const devicePresets: DevicePreset[] = [
  {
    id: "phone",
    label: "Phone",
    emoji: "📱",
    name: "My phone",
    blurb: "Chat on the go.",
    scopes: chatScopes,
    ttlDays: 90,
  },
  {
    id: "laptop",
    label: "Laptop",
    emoji: "💻",
    name: "My laptop",
    blurb: "Chat from your desk.",
    scopes: chatScopes,
    ttlDays: 90,
  },
  {
    id: "tablet",
    label: "Tablet",
    emoji: "📲",
    name: "My tablet",
    blurb: "A bigger screen for chats.",
    scopes: chatScopes,
    ttlDays: 90,
  },
  {
    id: "server",
    label: "Server or Raspberry Pi",
    emoji: "🖥️",
    name: "Home server",
    blurb: "An always-on machine. Longer-lived key.",
    scopes: chatScopes,
    ttlDays: 365,
  },
  {
    id: "script",
    label: "Script or bot",
    emoji: "🤖",
    name: "My script",
    blurb: "Sends and reads messages from code.",
    scopes: ["channel:read", "channel:publish"],
    ttlDays: 30,
  },
];

export function presetById(id: string): DevicePreset {
  return devicePresets.find((p) => p.id === id) ?? devicePresets[0]!;
}

/** The address a device opens to connect itself with a pairing code. */
export function pairingLink(code: string): string {
  return `${window.location.origin}/linkwell-chat#pair=${encodeURIComponent(code)}`;
}
