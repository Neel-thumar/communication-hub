import { channels, devices, members, signIn } from "./account";
import { calls, files, me, messages, terminal } from "./device";
import { admin, agentConnect, hub } from "./platform";
import type { CallGroup } from "./types";

/** In order of use: what a script needs first, admin work last. */
export const callGroups: readonly CallGroup[] = [
  messages,
  me,
  files,
  channels,
  devices,
  members,
  signIn,
  agentConnect,
  calls,
  terminal,
  hub,
  admin,
];
