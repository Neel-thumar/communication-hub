import { useCallback, useState, type FormEvent } from "react";
import type {
  BlockDto,
  ChannelDto,
  CreateInviteRequest,
  GuestDto,
  InviteDto,
  JoinRequestDto,
  MemberDto,
} from "../api/client";
import { useApi, useAuth } from "../lib/auth";
import { formatDate, formatDateTime } from "../lib/format";
import { inviteLinkStatus, roleLabel } from "../lib/invites";
import { useToast } from "../lib/toast";
import { useResource } from "../lib/useResource";
import { ConfirmDialog, errorMessage } from "./dialogs";
import { OneTimeBox } from "./OneTimeBox";
import { Badge, Button, ErrorBanner, Field, Select, TextInput } from "./ui";

const statusTone = {
  active: "green",
  "used up": "slate",
  expired: "amber",
  revoked: "red",
} as const;

function Section({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string | undefined;
  children: React.ReactNode;
}) {
  return (
    <section aria-label={title} className="space-y-2">
      <div>
        <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
        {hint && <p className="text-xs text-slate-500">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

function Row({ children }: { children: React.ReactNode }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 rounded-lg px-3 py-2 ring-1 ring-slate-200">
      {children}
    </li>
  );
}

function Empty({ text }: { text: string }) {
  return <p className="text-sm text-slate-500">{text}</p>;
}

function Loaded<T>({
  resource,
  children,
}: {
  resource: ReturnType<typeof useResource<T>>;
  children: (data: T) => React.ReactNode;
}) {
  if (resource.error) {
    return (
      <ErrorBanner
        message={errorMessage(resource.error)}
        onRetry={resource.reload}
      />
    );
  }
  if (!resource.data) {
    return <p className="text-sm text-slate-500">Loading…</p>;
  }
  return <>{children(resource.data)}</>;
}

type Pending =
  | { kind: "remove"; member: MemberDto }
  | { kind: "block"; member: MemberDto }
  | { kind: "revoke"; invite: InviteDto }
  | { kind: "guest"; guest: GuestDto }
  | { kind: "leave" };

function InviteForm({
  channel,
  onCreated,
}: {
  channel: ChannelDto;
  onCreated: (link: string) => void;
}) {
  const api = useApi();
  const [audience, setAudience] = useState<"account" | "anyone">("account");
  const [role, setRole] = useState<"member" | "readonly">("member");
  const [ttlDays, setTtlDays] = useState(7);
  const [unlimited, setUnlimited] = useState(false);
  const [maxUses, setMaxUses] = useState(1);
  const [approval, setApproval] = useState(false);
  const [history, setHistory] = useState<"all" | "from_join">("from_join");
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const trimmed = label.trim();
      const request: CreateInviteRequest = {
        audience,
        role,
        ttlDays,
        maxUses: unlimited ? null : maxUses,
        requireApproval: approval,
        history,
        ...(trimmed && { label: trimmed }),
      };
      const created = await api.createInvite(channel.id, request);
      setLabel("");
      onCreated(`${window.location.origin}/join#${created.token}`);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3 rounded-lg bg-slate-50 p-4">
      {error && <ErrorBanner message={error} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field
          label="Who can use the link"
          hint={
            audience === "anyone"
              ? "Guests join with just a name, no account needed."
              : "Only people with an account who are signed in."
          }
        >
          {({ id, describedBy }) => (
            <Select
              id={id}
              aria-describedby={describedBy}
              value={audience}
              onChange={(e) => setAudience(e.target.value as typeof audience)}
            >
              <option value="account">People with an account</option>
              <option value="anyone">Anyone (guests too)</option>
            </Select>
          )}
        </Field>
        <Field label="What they can do">
          {({ id }) => (
            <Select
              id={id}
              value={role}
              onChange={(e) => setRole(e.target.value as typeof role)}
            >
              <option value="member">Member (read and send)</option>
              <option value="readonly">Read-only</option>
            </Select>
          )}
        </Field>
        <Field label="Valid for (days)" hint="From 1 to 90.">
          {({ id, describedBy }) => (
            <TextInput
              id={id}
              aria-describedby={describedBy}
              type="number"
              min={1}
              max={90}
              value={ttlDays}
              onChange={(e) => setTtlDays(Number(e.target.value))}
              required
            />
          )}
        </Field>
        <Field label="Number of uses" hint="From 1 to 10,000.">
          {({ id, describedBy }) => (
            <TextInput
              id={id}
              aria-describedby={describedBy}
              type="number"
              min={1}
              max={10000}
              value={maxUses}
              disabled={unlimited}
              onChange={(e) => setMaxUses(Number(e.target.value))}
              required={!unlimited}
            />
          )}
        </Field>
        <Field label="Older messages">
          {({ id }) => (
            <Select
              id={id}
              value={history}
              onChange={(e) => setHistory(e.target.value as typeof history)}
            >
              <option value="from_join">
                New people only see new messages
              </option>
              <option value="all">New people can see older messages</option>
            </Select>
          )}
        </Field>
        <Field label="Label (optional)" hint="Who or what it is for.">
          {({ id, describedBy }) => (
            <TextInput
              id={id}
              aria-describedby={describedBy}
              value={label}
              maxLength={80}
              onChange={(e) => setLabel(e.target.value)}
            />
          )}
        </Field>
      </div>
      <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-700">
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={unlimited}
            onChange={(e) => setUnlimited(e.target.checked)}
          />
          Unlimited uses
        </label>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={approval}
            onChange={(e) => setApproval(e.target.checked)}
          />
          Owner must approve each person
        </label>
      </div>
      <Button type="submit" variant="primary" loading={busy}>
        Create invitation link
      </Button>
    </form>
  );
}

/** Members, invitations and join requests of one channel, shaped by the person's role. */
export function ChannelSharing({
  channel,
  onLeft,
}: {
  channel: ChannelDto;
  onLeft: () => void;
}) {
  const api = useApi();
  const notify = useToast();
  const { state } = useAuth();
  const myId = state.status === "authenticated" ? state.account.id : "";
  const role = channel.role ?? "owner";
  const isOwner = role === "owner";
  const canInvite = role === "owner" || role === "member";

  const loadMembers = useCallback(
    () => api.listMembers(channel.id),
    [api, channel.id],
  );
  const loadInvites = useCallback(
    () => (canInvite ? api.listInvites(channel.id) : Promise.resolve([])),
    [api, channel.id, canInvite],
  );
  const loadRequests = useCallback(
    () => (isOwner ? api.listJoinRequests(channel.id) : Promise.resolve([])),
    [api, channel.id, isOwner],
  );
  const loadGuests = useCallback(
    () => (isOwner ? api.listGuests(channel.id) : Promise.resolve([])),
    [api, channel.id, isOwner],
  );
  const loadBlocks = useCallback(
    () => (isOwner ? api.listBlocks(channel.id) : Promise.resolve([])),
    [api, channel.id, isOwner],
  );
  const members = useResource(loadMembers);
  const invites = useResource(loadInvites);
  const requests = useResource<JoinRequestDto[]>(loadRequests);
  const guests = useResource(loadGuests);
  const blocks = useResource<BlockDto[]>(loadBlocks);

  const [newLink, setNewLink] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const now = new Date();

  async function act(id: string, run: () => Promise<void>, done: string) {
    setBusyId(id);
    setError(null);
    try {
      await run();
      notify(done);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusyId(null);
    }
  }

  function dialog() {
    if (!pending) return null;
    const close = () => setPending(null);
    switch (pending.kind) {
      case "remove":
        return (
          <ConfirmDialog
            title={`Remove ${pending.member.username}?`}
            message="They lose access to this channel. They can join again with a new invitation."
            confirmLabel="Remove member"
            onClose={close}
            onConfirm={async () => {
              await api.removeMember(channel.id, pending.member.accountId);
              close();
              notify("Member removed.");
              members.reload();
            }}
          />
        );
      case "block":
        return (
          <ConfirmDialog
            title={`Block ${pending.member.username}?`}
            message="They are removed and can't join this channel again until you unblock them."
            confirmLabel="Block person"
            onClose={close}
            onConfirm={async () => {
              await api.blockMember(channel.id, pending.member.accountId);
              close();
              notify("Person blocked.");
              members.reload();
              blocks.reload();
            }}
          />
        );
      case "revoke":
        return (
          <ConfirmDialog
            title="Revoke this invitation?"
            message="The link stops working right away. People who already joined stay."
            confirmLabel="Revoke invitation"
            onClose={close}
            onConfirm={async () => {
              await api.revokeInvite(channel.id, pending.invite.id);
              close();
              notify("Invitation revoked.");
              invites.reload();
            }}
          />
        );
      case "guest":
        return (
          <ConfirmDialog
            title={`Remove guest ${pending.guest.displayName}?`}
            message="Their guest token stops working right away."
            confirmLabel="Remove guest"
            onClose={close}
            onConfirm={async () => {
              await api.removeGuest(channel.id, pending.guest.id);
              close();
              notify("Guest removed.");
              guests.reload();
            }}
          />
        );
      case "leave":
        return (
          <ConfirmDialog
            title={`Leave ${channel.name}?`}
            message="You will lose access to this channel. You can join again only with a new invitation."
            confirmLabel="Leave channel"
            onClose={close}
            onConfirm={async () => {
              await api.leaveChannel(channel.id);
              close();
              notify("You left the channel.");
              onLeft();
            }}
          />
        );
    }
  }

  const visibleInvites = (list: InviteDto[]) =>
    list.map((invite) => {
      const status = inviteLinkStatus(invite, now);
      return (
        <Row key={invite.id}>
          <div className="min-w-0">
            <div className="text-sm font-medium text-slate-900">
              {invite.label ?? "No label"}
            </div>
            <div className="text-xs text-slate-500">
              {invite.audience === "anyone" ? "Anyone" : "Account holders"} ·{" "}
              {roleLabel[invite.role]} · used {invite.useCount}/
              {invite.maxUses ?? "∞"} · expires{" "}
              {formatDateTime(invite.expiresAt)}
              {invite.requireApproval ? " · needs approval" : ""}
              {invite.history === "all" ? " · sees older messages" : ""}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Badge tone={statusTone[status]}>{status}</Badge>
            {status === "active" && (
              <Button
                size="sm"
                variant="danger"
                aria-label={`Revoke invitation ${invite.label ?? "without label"}`}
                onClick={() => setPending({ kind: "revoke", invite })}
              >
                Revoke
              </Button>
            )}
          </div>
        </Row>
      );
    });

  return (
    <div className="space-y-6">
      {error && <ErrorBanner message={error} />}

      <Section
        title="Members"
        hint={
          isOwner
            ? "People who can use this channel with their account."
            : `You are ${role === "member" ? "a member" : "a read-only member"} of this channel.`
        }
      >
        <Loaded resource={members}>
          {(list) => (
            <ul className="space-y-2">
              {list.map((m) => (
                <Row key={m.accountId}>
                  <div className="text-sm font-medium text-slate-900">
                    {m.username}
                    {m.accountId === myId && (
                      <span className="ml-1 text-xs font-normal text-slate-500">
                        (you)
                      </span>
                    )}
                    <div className="text-xs font-normal text-slate-500">
                      Joined {formatDate(m.joinedAt)}
                    </div>
                  </div>
                  {isOwner && m.role !== "owner" ? (
                    <div className="flex items-center gap-2">
                      <Select
                        aria-label={`Role of ${m.username}`}
                        value={m.role}
                        disabled={busyId === m.accountId}
                        onChange={(e) =>
                          void act(
                            m.accountId,
                            async () => {
                              await api.setMemberRole(
                                channel.id,
                                m.accountId,
                                e.target.value as "member" | "readonly",
                              );
                              members.reload();
                            },
                            "Role changed.",
                          )
                        }
                      >
                        <option value="member">Member</option>
                        <option value="readonly">Read-only</option>
                      </Select>
                      <Button
                        size="sm"
                        aria-label={`Remove ${m.username}`}
                        onClick={() =>
                          setPending({ kind: "remove", member: m })
                        }
                      >
                        Remove
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        aria-label={`Block ${m.username}`}
                        onClick={() => setPending({ kind: "block", member: m })}
                      >
                        Block
                      </Button>
                    </div>
                  ) : (
                    <Badge tone={m.role === "owner" ? "indigo" : "slate"}>
                      {roleLabel[m.role]}
                    </Badge>
                  )}
                </Row>
              ))}
            </ul>
          )}
        </Loaded>
      </Section>

      {canInvite ? (
        <Section
          title="Invite people"
          hint="Create a link and send it to the person. The link is shown only once."
        >
          <InviteForm
            channel={channel}
            onCreated={(link) => {
              setNewLink(link);
              invites.reload();
            }}
          />
          {newLink && (
            <OneTimeBox
              title="Copy this link now. It is shown only once."
              value={newLink}
              inputLabel="Invitation link"
              copyLabel="Copy link"
              onDone={() => setNewLink(null)}
            >
              Send it to the person you are inviting. If you lose it, revoke the
              invitation and create a new one.
            </OneTimeBox>
          )}
        </Section>
      ) : (
        <Section title="Invite people">
          <Empty text="Read-only members can't invite people." />
        </Section>
      )}

      {canInvite && (
        <Section
          title="Invitations"
          hint={isOwner ? undefined : "Only the links you created."}
        >
          <Loaded resource={invites}>
            {(list) =>
              list.length === 0 ? (
                <Empty text="No invitations yet." />
              ) : (
                <ul className="space-y-2">{visibleInvites(list)}</ul>
              )
            }
          </Loaded>
        </Section>
      )}

      {isOwner && (
        <>
          <Section
            title="Pending requests"
            hint="People waiting for you to let them in."
          >
            <Loaded resource={requests}>
              {(list) =>
                list.length === 0 ? (
                  <Empty text="Nobody is waiting." />
                ) : (
                  <ul className="space-y-2">
                    {list.map((r) => (
                      <Row key={r.id}>
                        <div className="text-sm font-medium text-slate-900">
                          {r.displayName}
                          <div className="text-xs font-normal text-slate-500">
                            {r.kind === "guest" ? "Guest" : "Account holder"} ·
                            asked {formatDateTime(r.createdAt)}
                          </div>
                        </div>
                        <div className="flex gap-2">
                          {(["approve", "deny"] as const).map((decision) => (
                            <Button
                              key={decision}
                              size="sm"
                              variant={
                                decision === "approve" ? "primary" : "secondary"
                              }
                              disabled={busyId === r.id}
                              aria-label={`${decision === "approve" ? "Approve" : "Deny"} ${r.displayName}`}
                              onClick={() =>
                                void act(
                                  r.id,
                                  async () => {
                                    await api.decideJoinRequest(
                                      channel.id,
                                      r.id,
                                      decision,
                                    );
                                    requests.reload();
                                    members.reload();
                                    guests.reload();
                                  },
                                  decision === "approve"
                                    ? "Request approved."
                                    : "Request denied.",
                                )
                              }
                            >
                              {decision === "approve" ? "Approve" : "Deny"}
                            </Button>
                          ))}
                        </div>
                      </Row>
                    ))}
                  </ul>
                )
              }
            </Loaded>
          </Section>

          <Section
            title="Guests"
            hint="People who joined with just a name, without an account."
          >
            <Loaded resource={guests}>
              {(list) =>
                list.length === 0 ? (
                  <Empty text="No guests." />
                ) : (
                  <ul className="space-y-2">
                    {list.map((g) => (
                      <Row key={g.id}>
                        <div className="text-sm font-medium text-slate-900">
                          {g.displayName}
                          <div className="text-xs font-normal text-slate-500">
                            {roleLabel[g.role]} · joined{" "}
                            {formatDate(g.createdAt)}
                          </div>
                        </div>
                        <Button
                          size="sm"
                          aria-label={`Remove guest ${g.displayName}`}
                          onClick={() =>
                            setPending({ kind: "guest", guest: g })
                          }
                        >
                          Remove
                        </Button>
                      </Row>
                    ))}
                  </ul>
                )
              }
            </Loaded>
          </Section>

          <Section title="Blocked people">
            <Loaded resource={blocks}>
              {(list) =>
                list.length === 0 ? (
                  <Empty text="Nobody is blocked." />
                ) : (
                  <ul className="space-y-2">
                    {list.map((b) => (
                      <Row key={b.accountId}>
                        <div className="text-sm font-medium text-slate-900">
                          {b.username}
                          <div className="text-xs font-normal text-slate-500">
                            Blocked {formatDate(b.blockedAt)}
                          </div>
                        </div>
                        <Button
                          size="sm"
                          disabled={busyId === b.accountId}
                          aria-label={`Unblock ${b.username}`}
                          onClick={() =>
                            void act(
                              b.accountId,
                              async () => {
                                await api.unblockMember(
                                  channel.id,
                                  b.accountId,
                                );
                                blocks.reload();
                              },
                              "Person unblocked.",
                            )
                          }
                        >
                          Unblock
                        </Button>
                      </Row>
                    ))}
                  </ul>
                )
              }
            </Loaded>
          </Section>
        </>
      )}

      {!isOwner && (
        <div className="flex justify-end">
          <Button
            variant="danger"
            onClick={() => setPending({ kind: "leave" })}
          >
            Leave channel
          </Button>
        </div>
      )}

      {dialog()}
    </div>
  );
}
