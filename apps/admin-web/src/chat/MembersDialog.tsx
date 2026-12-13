import { useEffect, useState } from "react";
import type { MemberDto } from "@hub/contracts";
import type { ChatApi } from "./chatApi";
import { Modal } from "./ui";

const roleLabel = { owner: "Owner", member: "Member", readonly: "Read-only" };

/**
 * Who is in this chat, from the public `GET /channels/:id/members` call with
 * the device token. Guests (people without an account) are not listed.
 */
export function MembersDialog({
  api,
  token,
  channelId,
  chatName,
  onClose,
}: {
  api: ChatApi;
  token: string;
  channelId: string;
  chatName: string;
  onClose: () => void;
}) {
  const [members, setMembers] = useState<MemberDto[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    api
      .members(token, channelId)
      .then((r) => live && setMembers(r.members))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [api, token, channelId]);

  return (
    <Modal title={`Members of ${chatName}`} onClose={onClose}>
      {failed ? (
        <p role="alert" className="text-sm text-rose-600">
          Can't load the member list for this token.
        </p>
      ) : members === null ? (
        <p role="status" className="text-sm text-[var(--cc-muted)]">
          Loading…
        </p>
      ) : (
        <ul className="divide-y divide-[var(--cc-border)] text-sm">
          {members.map((m) => (
            <li
              key={m.accountId}
              className="flex items-center justify-between gap-3 py-2"
            >
              <span className="font-medium">{m.username}</span>
              <span className="text-[var(--cc-muted)]">
                {roleLabel[m.role]}
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-[var(--cc-muted)]">
        People who joined as guests are not listed.
      </p>
    </Modal>
  );
}
