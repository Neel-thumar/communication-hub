/** Who may call something. The text for people is in `whoText`. */
export type Who =
  | "anyone"
  | "device"
  | "device:read"
  | "device:write"
  | "channel:read"
  | "channel:publish"
  | "read-or-account"
  | "account"
  | "account-any"
  | "manager"
  | "admin"
  | "room"
  | "watcher"
  | "computer";

export const whoText: Record<Who, { short: string; long: string }> = {
  anyone: { short: "Anyone", long: "Anyone. No token." },
  device: {
    short: "Device token",
    long: "Any device token, whatever its permissions.",
  },
  "device:read": {
    short: "Device token",
    long: "A device token with device:read.",
  },
  "device:write": {
    short: "Device token",
    long: "A device token with device:write.",
  },
  "channel:read": {
    short: "Device token",
    long: "A device token with channel:read.",
  },
  "channel:publish": {
    short: "Device token",
    long: "A device token with channel:publish.",
  },
  "read-or-account": {
    short: "Device token or account",
    long: "A device token with channel:read, or a signed-in member account.",
  },
  account: {
    short: "Account",
    long: "A signed-in member account. A device token gets 401 here, an admin account 403.",
  },
  "account-any": {
    short: "Account",
    long: "Any signed-in account, also an admin.",
  },
  manager: {
    short: "Account, or token with channel:manage",
    long: "A signed-in member account, or a device token with channel:manage.",
  },
  admin: { short: "Admin", long: "A signed-in admin account." },
  room: {
    short: "Room token",
    long: "A room token (lwa_...) from start or claim.",
  },
  watcher: {
    short: "Watch key or phone",
    long: "The watch key (lww_...), or the room token of a phone.",
  },
  computer: {
    short: "Code secret",
    long: "The secret from the answer that made the code.",
  },
};

export interface Field {
  name: string;
  /** Type, limits and default. */
  type: string;
  about?: string;
  required?: boolean;
}

export interface Call {
  /** The #anchor on the group's page. */
  id: string;
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  /** Below /api/v1. Several when one entry describes twins. */
  path: string | readonly string[];
  /** One line, for the index. */
  does: string;
  who: Who;
  query?: readonly Field[];
  body?: readonly Field[];
  /** The body in the curl line, when the required fields alone don't do. */
  sample?: Readonly<Record<string, unknown>>;
  /** The body is a picture, not JSON. */
  upload?: true;
  /** Status and content of the answer. */
  answer: string;
  json?: string;
  notes?: readonly string[];
  /** Only what is special to this call: status, exact text, meaning. */
  errors?: readonly (readonly [status: number, text: string, why?: string])[];
}

export interface CallGroup {
  /** /docs/api/<slug> */
  slug: string;
  title: string;
  about: string;
  words: string;
  calls: readonly Call[];
}

export const pathsOf = (call: Call): readonly string[] =>
  typeof call.path === "string" ? [call.path] : call.path;

export const need = (name: string, type: string, about?: string): Field => ({
  name,
  type,
  required: true,
  ...(about && { about }),
});
export const may = (name: string, type: string, about?: string): Field => ({
  name,
  type,
  ...(about && { about }),
});
