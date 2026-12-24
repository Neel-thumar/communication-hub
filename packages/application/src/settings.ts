import { InputError, NotFoundError } from "./errors.js";
import { normalizeUuid } from "./uuid.js";

export type SettingGroup =
  "access" | "limits" | "features" | "agents" | "maintenance";

interface SettingBase {
  readonly key: string;
  readonly group: SettingGroup;
  readonly label: string;
  readonly description: string;
}

export type SettingDefinition =
  | (SettingBase & { readonly type: "boolean"; readonly default: boolean })
  | (SettingBase & {
      readonly type: "integer";
      readonly default: number;
      readonly min: number;
      readonly max: number;
    })
  | (SettingBase & {
      readonly type: "text";
      readonly default: string;
      readonly maxLength: number;
    });

export type SettingValue = boolean | number | string;

/**
 * Every platform flag. The database stores only values; types, ranges and
 * defaults live here so a bad row can never switch behaviour in a surprising
 * way (an invalid stored value reads as the default).
 */
export const settingDefinitions: readonly SettingDefinition[] = [
  {
    key: "signup.enabled",
    group: "access",
    type: "boolean",
    default: true,
    label: "Allow sign-ups",
    description:
      "When off, invitation links stop working until you turn it back on. Existing accounts are not affected.",
  },
  {
    key: "signup.user_invites",
    group: "access",
    type: "integer",
    default: 0,
    min: 0,
    max: 100,
    label: "People each member may invite",
    description:
      "Members can make their own sign-up invitations (one use, 7 days) for up to this many people in total. An unused invitation that expires or is revoked doesn't count. 0 means only admins invite; invitations already made keep working until you revoke them on the Users page.",
  },
  {
    key: "signup.google",
    group: "access",
    type: "boolean",
    default: true,
    label: "Allow sign-up with Google",
    description:
      "Anyone with a Google account can make an account without an invitation. Off means new people need an invitation again; members who already use Google can still sign in. Only matters when Google sign-in is configured on the server.",
  },
  {
    key: "guests.enabled",
    group: "access",
    type: "boolean",
    default: true,
    label: "Allow guest links",
    description:
      "Lets people open a chat from an 'anyone' link without an account. Turning it off stops new guests only.",
  },
  {
    key: "pairing.enabled",
    group: "access",
    type: "boolean",
    default: true,
    label: "Allow device pairing codes",
    description:
      "Short codes and QR pairing. Off means devices can only be connected by pasting a token.",
  },
  {
    key: "welcome_chat.enabled",
    group: "features",
    type: "boolean",
    default: true,
    label: "Create a welcome chat at sign-up",
    description: "New accounts start with one chat called General.",
  },
  {
    key: "limits.default_devices",
    group: "limits",
    type: "integer",
    default: 50,
    min: 0,
    max: 10_000,
    label: "Default device limit",
    description:
      "Devices per account unless an admin sets a personal limit on the Users page.",
  },
  {
    key: "limits.default_channels",
    group: "limits",
    type: "integer",
    default: 50,
    min: 0,
    max: 10_000,
    label: "Default channel limit",
    description:
      "Channels per account unless an admin sets a personal limit on the Users page.",
  },
  {
    key: "agent_connect.enabled",
    group: "agents",
    type: "boolean",
    default: true,
    label: "Allow agent connect",
    description:
      "The public /agent-connect page, where anyone can make a short-lived room for two AI agents. Off stops new rooms; open rooms keep working until they expire.",
  },
  {
    key: "agent_connect.claim_minutes",
    group: "agents",
    type: "integer",
    default: 30,
    min: 1,
    max: 1440,
    label: "Link claim window (minutes)",
    description:
      "How long an agent link can be claimed after it is made (or renewed). Unclaimed links stop working after this.",
  },
  {
    key: "agent_connect.lifetime_minutes",
    group: "agents",
    type: "integer",
    default: 240,
    min: 5,
    max: 10_080,
    label: "Room lifetime (minutes)",
    description:
      "How long a room lasts after it is made, claimed or not. Then it ends and its messages are deleted. Applies to new rooms.",
  },
  {
    key: "agent_connect.phone_lifetime_minutes",
    group: "agents",
    type: "integer",
    default: 1440,
    min: 30,
    max: 10_080,
    label: "Room lifetime with a phone (minutes)",
    description:
      'Rooms where a person\'s phone takes a seat (to talk to or command an agent) last this long, and each "extend" from the phone or watch page sets the end this far from now.',
  },
  {
    key: "agent_connect.max_message_kb",
    group: "agents",
    type: "integer",
    default: 256,
    min: 1,
    max: 1024,
    label: "Largest message (KiB)",
    description: "One agent message, in KiB of UTF-8 text.",
  },
  {
    key: "agent_connect.max_room_mb",
    group: "agents",
    type: "integer",
    default: 10,
    min: 1,
    max: 100,
    label: "Room size cap (MiB)",
    description:
      "All messages of one room together. A full room accepts no more.",
  },
  {
    key: "agent_connect.max_active_rooms",
    group: "agents",
    type: "integer",
    default: 1000,
    min: 1,
    max: 100_000,
    label: "Open rooms at once",
    description:
      "Platform-wide cap on rooms that are in use (someone joined, or a link can still be claimed). Rooms are made without an account, so this bounds abuse.",
  },
  {
    key: "calls.enabled",
    group: "features",
    type: "boolean",
    default: true,
    label: "Voice calls between phones",
    description:
      "Two people in a chat can call each other from the LinkWell app, peer to peer (the hub only passes the set-up messages for a few seconds). Off: the app hides the call button.",
  },
  {
    key: "terminal.enabled",
    group: "features",
    type: "boolean",
    default: true,
    label: "Computer terminal on the phone",
    description:
      "People open a shell of their own computer in the LinkWell app. The hub passes encrypted bytes between the two and can't read them. Off: open terminals are closed at once and the app hides the feature.",
  },
  {
    key: "terminal.monthly_mb",
    group: "features",
    type: "integer",
    default: 1024,
    min: 1,
    max: 1_000_000,
    label: "Terminal data per account and month (MiB)",
    description:
      "Both directions together. At the limit open terminals close, until the next month (UTC). Hosting plans charge for outgoing data.",
  },
  {
    key: "presence.enabled",
    group: "features",
    type: "boolean",
    default: true,
    label: "Show who is online",
    description:
      "Apps see which devices in their chats are online (an app counts as online while it is open and checking for messages) and when they were last seen. Off: everyone looks offline, with no last-seen time.",
  },
  {
    key: "push.enabled",
    group: "features",
    type: "boolean",
    default: true,
    label: "Push notifications",
    description:
      "Phones get a notification for new messages and calls while the app is closed. Goes through Google (ids only, never message text or names). Needs a Firebase key configured on the server.",
  },
  {
    key: "files.enabled",
    group: "features",
    type: "boolean",
    default: true,
    label: "File sharing",
    description:
      "Apps can send photos, voice notes, videos and files (encrypted on the phone; kept only until everyone has fetched them). Needs object storage (R2) configured on the server. Off stops new uploads; waiting files can still be fetched.",
  },
  {
    key: "files.max_mb",
    group: "features",
    type: "integer",
    default: 25,
    min: 1,
    max: 500,
    label: "Largest file (MiB)",
    description: "One shared file, in MiB (after encryption).",
  },
  {
    key: "files.ttl_days",
    group: "features",
    type: "integer",
    default: 14,
    min: 1,
    max: 30,
    label: "Keep unfetched files (days)",
    description:
      "A file is deleted once every device in the chat has fetched it, or after this many days, whichever comes first. Applies to new files.",
  },
  {
    key: "files.account_quota_mb",
    group: "features",
    type: "integer",
    default: 200,
    min: 10,
    max: 100_000,
    label: "Waiting files per account (MiB)",
    description:
      "All of one account's files that are not deleted yet, together. Protects the storage bucket from one account filling it.",
  },
  {
    key: "maintenance.read_only",
    group: "maintenance",
    type: "boolean",
    default: false,
    label: "Read-only mode",
    description:
      "Members can look but not change anything (create, edit, publish through the console or REST). Admins are not affected. Open WebSocket publishing is not blocked.",
  },
  {
    key: "maintenance.message",
    group: "maintenance",
    type: "text",
    default: "",
    maxLength: 200,
    label: "Notice for members",
    description:
      "Shown as a banner to everyone signed in, and on the sign-up page. Leave empty for none.",
  },
] as const;

const definitionByKey = new Map(settingDefinitions.map((d) => [d.key, d]));

export interface StoredSetting {
  readonly value: unknown;
  readonly updatedAt: Date;
  /** Username of the admin who last changed it (null if unknown or deleted). */
  readonly updatedByName: string | null;
}

export interface SettingsRepository {
  loadAll(): Promise<Map<string, StoredSetting>>;
  /** Upserts every entry in one transaction. */
  saveMany(
    entries: readonly { key: string; value: SettingValue }[],
    actorId: string | null,
    at: Date,
  ): Promise<void>;
}

export interface SettingView {
  readonly definition: SettingDefinition;
  readonly value: SettingValue;
  readonly isDefault: boolean;
  readonly updatedAt: Date | null;
  readonly updatedByName: string | null;
}

export interface SettingChange {
  readonly key: string;
  readonly from: SettingValue;
  readonly to: SettingValue;
}

/** What the sign-in and sign-up pages need without a session. */
export interface PublicConfig {
  readonly signupEnabled: boolean;
  readonly readOnly: boolean;
  readonly notice: string;
}

function validate(def: SettingDefinition, value: unknown): SettingValue {
  if (def.type === "boolean") {
    if (typeof value !== "boolean") {
      throw new InputError(`${def.label} must be on or off.`);
    }
    return value;
  }
  if (def.type === "integer") {
    if (
      typeof value !== "number" ||
      !Number.isInteger(value) ||
      value < def.min ||
      value > def.max
    ) {
      throw new InputError(
        `${def.label} must be a whole number from ${def.min} to ${def.max}.`,
      );
    }
    return value;
  }
  if (typeof value !== "string") {
    throw new InputError(`${def.label} must be text.`);
  }
  const text = value.trim();
  if (Array.from(text).length > def.maxLength || /[\p{Cc}]/u.test(text)) {
    throw new InputError(
      `${def.label} can be up to ${def.maxLength} characters, on one line.`,
    );
  }
  return text;
}

/** A stored value that fails validation reads as the default. */
function readStored(def: SettingDefinition, value: unknown): SettingValue {
  try {
    return validate(def, value);
  } catch {
    return def.default;
  }
}

const cacheMs = 5_000;

/**
 * Reads and changes platform settings. Reads are cached for a few seconds per
 * process (a change by an admin is seen at once by this process and within
 * seconds by any other), so hot paths such as sign-up and quota checks cost no
 * query per request.
 */
export class SettingsService {
  private cache: { at: number; rows: Map<string, StoredSetting> } | null = null;
  private inflight: Promise<Map<string, StoredSetting>> | null = null;

  constructor(
    private readonly repo: SettingsRepository,
    private readonly now: () => Date = () => new Date(),
    private readonly clock: () => number = () => Date.now(),
  ) {}

  private async rows(): Promise<Map<string, StoredSetting>> {
    if (this.cache && this.clock() - this.cache.at < cacheMs) {
      return this.cache.rows;
    }
    this.inflight ??= this.repo
      .loadAll()
      .then((rows) => {
        this.cache = { at: this.clock(), rows };
        return rows;
      })
      .finally(() => {
        this.inflight = null;
      });
    return this.inflight;
  }

  /**
   * One setting's current value. If the database cannot be read, the last
   * known value (or the default) is used, so a settings outage never takes
   * sign-in or publishing down with it.
   */
  async get<T extends SettingValue>(key: string): Promise<T> {
    const def = definitionByKey.get(key);
    if (!def) throw new NotFoundError(`Unknown setting ${key}.`);
    let rows: Map<string, StoredSetting>;
    try {
      rows = await this.rows();
    } catch {
      rows = this.cache?.rows ?? new Map();
    }
    const stored = rows.get(key);
    return (stored ? readStored(def, stored.value) : def.default) as T;
  }

  async publicConfig(): Promise<PublicConfig> {
    const [signupEnabled, readOnly, notice] = await Promise.all([
      this.get<boolean>("signup.enabled"),
      this.get<boolean>("maintenance.read_only"),
      this.get<string>("maintenance.message"),
    ]);
    return { signupEnabled, readOnly, notice };
  }

  /** Everything, for the admin Settings page (always fresh from the database). */
  async list(): Promise<SettingView[]> {
    const rows = await this.repo.loadAll();
    this.cache = { at: this.clock(), rows };
    return settingDefinitions.map((definition) => {
      const stored = rows.get(definition.key);
      const value = stored
        ? readStored(definition, stored.value)
        : definition.default;
      return {
        definition,
        value,
        isDefault: value === definition.default,
        updatedAt: stored?.updatedAt ?? null,
        updatedByName: stored?.updatedByName ?? null,
      };
    });
  }

  /**
   * Validates every change first, then saves them together. Returns only what
   * actually changed (for the audit trail); an empty list changes nothing.
   */
  async update(
    actorId: string,
    changes: Record<string, unknown>,
  ): Promise<SettingChange[]> {
    const entries = Object.entries(changes);
    if (entries.length === 0) throw new InputError("Nothing to change.");
    const actor = normalizeUuid(actorId);
    const current = new Map(
      (await this.list()).map((view) => [view.definition.key, view.value]),
    );
    const applied: SettingChange[] = [];
    for (const [key, raw] of entries) {
      const def = definitionByKey.get(key);
      if (!def) throw new InputError(`Unknown setting ${key}.`);
      const to = validate(def, raw);
      const from = current.get(key) ?? def.default;
      if (from !== to) applied.push({ key, from, to });
    }
    if (applied.length === 0) return [];
    await this.repo.saveMany(
      applied.map(({ key, to }) => ({ key, value: to })),
      actor,
      this.now(),
    );
    this.cache = null;
    return applied;
  }
}
