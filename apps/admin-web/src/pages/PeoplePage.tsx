import { useCallback, useState, type FormEvent } from "react";
import type { SignupLinkDto } from "../api/client";
import { AccountActions, limitText } from "../components/AccountActions";
import { CopyButton } from "../components/CopyButton";
import { ReportsCard } from "../components/ReportsCard";
import { ConfirmDialog, errorMessage } from "../components/dialogs";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Field,
  LoadingRows,
  PageHeader,
  tableClasses as t,
  TextInput,
} from "../components/ui";
import { useApi, useAuth } from "../lib/auth";
import { formatDate, formatDateTime } from "../lib/format";
import { useToast } from "../lib/toast";
import { useResource } from "../lib/useResource";

type InviteStatus = "active" | "used up" | "expired" | "revoked";

/** Revoked beats expired beats used up; only the rest still works. */
export function inviteStatus(link: SignupLinkDto, now: Date): InviteStatus {
  if (link.revokedAt) return "revoked";
  if (new Date(link.expiresAt).getTime() <= now.getTime()) return "expired";
  if (link.useCount >= link.maxUses) return "used up";
  return "active";
}

const statusTone = {
  active: "green",
  "used up": "slate",
  expired: "amber",
  revoked: "red",
} as const;

function InvitationForm({ onCreated }: { onCreated: (link: string) => void }) {
  const api = useApi();
  const [label, setLabel] = useState("");
  const [maxUses, setMaxUses] = useState(1);
  const [ttlDays, setTtlDays] = useState(7);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const trimmed = label.trim();
      const created = await api.createSignupLink({
        ...(trimmed && { label: trimmed }),
        maxUses,
        ttlDays,
      });
      setLabel("");
      onCreated(`${window.location.origin}/signup#${created.token}`);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4 p-5">
      {error && <ErrorBanner message={error} />}
      <div className="grid gap-4 sm:grid-cols-3">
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
        <Field label="Number of uses">
          {({ id, describedBy }) => (
            <TextInput
              id={id}
              aria-describedby={describedBy}
              type="number"
              min={1}
              max={100}
              value={maxUses}
              onChange={(e) => setMaxUses(Number(e.target.value))}
              required
            />
          )}
        </Field>
        <Field label="Valid for (days)">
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
      </div>
      <Button type="submit" variant="primary" loading={busy}>
        Create invitation
      </Button>
    </form>
  );
}

function NewLinkBox({ link, onDone }: { link: string; onDone: () => void }) {
  return (
    <div className="mx-5 mb-5 rounded-lg bg-amber-50 p-4 ring-1 ring-amber-200">
      <p className="text-sm font-medium text-amber-900">
        Copy this link now. It is shown only once.
      </p>
      <p className="mt-1 text-sm text-amber-900">
        Send it to the person you are inviting. If you lose it, revoke the
        invitation and create a new one.
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <input
          readOnly
          aria-label="Invitation link"
          value={link}
          onFocus={(e) => e.currentTarget.select()}
          className="min-w-0 flex-1 rounded-lg bg-white px-3 py-2 font-mono text-xs text-slate-900 ring-1 ring-slate-300"
        />
        <CopyButton value={link} label="Copy link" size="md" />
        <Button onClick={onDone}>Done</Button>
      </div>
    </div>
  );
}

export function PeoplePage() {
  const api = useApi();
  const notify = useToast();
  const loadLinks = useCallback(() => api.listSignupLinks(), [api]);
  const loadAccounts = useCallback(() => api.listAccounts(), [api]);
  const links = useResource(loadLinks);
  const accounts = useResource(loadAccounts);
  const { state } = useAuth();
  const myId = state.status === "authenticated" ? state.account.id : "";
  const [newLink, setNewLink] = useState<string | null>(null);
  const [revoking, setRevoking] = useState<SignupLinkDto | null>(null);
  const now = new Date();

  return (
    <>
      <PageHeader
        title="People"
        description="Invite people to use their own devices and channels, and see who has an account."
      />

      <Card className="mb-6">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="text-sm font-semibold text-slate-900">Invitations</h2>
          <p className="text-sm text-slate-500">
            An invitation is a link that lets someone create their own account.
          </p>
        </div>
        <InvitationForm
          onCreated={(link) => {
            setNewLink(link);
            links.reload();
          }}
        />
        {newLink && (
          <NewLinkBox link={newLink} onDone={() => setNewLink(null)} />
        )}

        {links.error ? (
          <div className="p-5">
            <ErrorBanner
              message={errorMessage(links.error)}
              onRetry={links.reload}
            />
          </div>
        ) : !links.data ? (
          <LoadingRows rows={2} />
        ) : links.data.length === 0 ? (
          <EmptyState
            title="No invitations yet"
            description="Create one above and send the link to the person you want to invite."
          />
        ) : (
          <div className={`${t.wrapper} border-t border-slate-200`}>
            <table className={t.table}>
              <thead>
                <tr>
                  {["Invitation", "Uses", "Expires", "Status"].map((label) => (
                    <th scope="col" className={t.th} key={label}>
                      {label}
                    </th>
                  ))}
                  <th scope="col" className={`${t.th} text-right`}>
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {links.data.map((link) => {
                  const status = inviteStatus(link, now);
                  return (
                    <tr key={link.id} className={t.row}>
                      <td className={t.td}>
                        <div className="font-medium text-slate-900">
                          {link.label ?? "No label"}
                        </div>
                        <div className="text-xs text-slate-500">
                          Created {formatDate(link.createdAt)}
                          {link.personal &&
                            ` by ${link.createdByName ?? "a deleted member"}`}
                        </div>
                      </td>
                      <td className={t.td}>
                        {link.useCount} / {link.maxUses}
                      </td>
                      <td className={t.td}>{formatDateTime(link.expiresAt)}</td>
                      <td className={t.td}>
                        <Badge tone={statusTone[status]}>{status}</Badge>
                      </td>
                      <td className={`${t.td} text-right`}>
                        {status === "active" && (
                          <Button
                            size="sm"
                            variant="danger"
                            onClick={() => setRevoking(link)}
                          >
                            Revoke
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card>
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="text-sm font-semibold text-slate-900">Accounts</h2>
        </div>
        {accounts.error ? (
          <div className="p-5">
            <ErrorBanner
              message={errorMessage(accounts.error)}
              onRetry={accounts.reload}
            />
          </div>
        ) : !accounts.data ? (
          <LoadingRows rows={3} />
        ) : (
          <div className={t.wrapper}>
            <table className={t.table}>
              <thead>
                <tr>
                  {[
                    "Username",
                    "Role",
                    "Status",
                    "Devices",
                    "Channels",
                    "Created",
                  ].map((label) => (
                    <th scope="col" className={t.th} key={label}>
                      {label}
                    </th>
                  ))}
                  <th scope="col" className={`${t.th} text-right`}>
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {accounts.data.accounts.map((account) => (
                  <tr key={account.id} className={t.row}>
                    <td className={`${t.td} font-medium text-slate-900`}>
                      {account.username}
                    </td>
                    <td className={t.td}>
                      <Badge
                        tone={account.role === "admin" ? "indigo" : "slate"}
                      >
                        {account.role === "admin" ? "Admin" : "User"}
                      </Badge>
                    </td>
                    <td className={t.td}>
                      <Badge
                        tone={account.status === "active" ? "green" : "slate"}
                      >
                        {account.status === "active" ? "Active" : "Suspended"}
                      </Badge>
                    </td>
                    <td className={t.td}>
                      {limitText(
                        account.deviceCount,
                        account.maxDevices,
                        accounts.data!.defaults.maxDevices,
                      )}
                    </td>
                    <td className={t.td}>
                      {limitText(
                        account.channelCount,
                        account.maxChannels,
                        accounts.data!.defaults.maxChannels,
                      )}
                    </td>
                    <td className={t.td}>{formatDate(account.createdAt)}</td>
                    <td className={`${t.td} text-right`}>
                      <AccountActions
                        account={account}
                        defaults={accounts.data!.defaults}
                        isSelf={account.id === myId}
                        onChanged={accounts.reload}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <ReportsCard />

      {revoking && (
        <ConfirmDialog
          title="Revoke this invitation?"
          message="The link will stop working right away. People who already signed up keep their accounts."
          confirmLabel="Revoke invitation"
          onClose={() => setRevoking(null)}
          onConfirm={async () => {
            await api.revokeSignupLink(revoking.id);
            setRevoking(null);
            notify("Invitation revoked.");
            links.reload();
          }}
        />
      )}
    </>
  );
}
