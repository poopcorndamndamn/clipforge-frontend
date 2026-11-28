"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Check, Copy, MailCheck, Trash2, UserPlus, X } from "lucide-react";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { useConfirm } from "@/components/app/confirm";
import { Avatar, EmptyState, ErrorState, PageHeader, Panel, PanelHeader, SkeletonRows } from "@/components/app/page-bits";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/menus";
import { api } from "@/lib/api";
import { ROLE_DESCRIPTIONS, ROLE_LABELS } from "@/lib/constants";
import { useSession, useWsMutation, useWsQuery } from "@/lib/session";
import type { Invitation, Member, Role } from "@/lib/types";
import { formatDate, relativeTime } from "@/lib/utils";

const ROLES: Role[] = ["owner", "admin", "rights_manager", "editor", "viewer"];
const inviteSchema = z.object({ email: z.string().trim().email("Enter a valid email"), role: z.enum(["owner", "admin", "rights_manager", "editor", "viewer"]) });

export default function TeamPage() {
  const { can, user, role: myRole } = useSession();
  const confirm = useConfirm();
  const members = useWsQuery<Member[]>(["members"], "/members");
  const canManage = can("team:manage");
  const invitations = useWsQuery<Invitation[]>(["invitations"], canManage ? "/invitations" : null);
  const [inviting, setInviting] = useState(false);
  const [created, setCreated] = useState<Invitation | null>(null);
  const change = useWsMutation<{ id: string; role: Role }, Member>((w, v) => api.patch(`/workspaces/${w}/members/${v.id}`, { role: v.role }), { success: "Role updated", invalidate: [["members"]] });
  const remove = useWsMutation<string>((w, id) => api.del(`/workspaces/${w}/members/${id}`), { success: "Member removed", invalidate: [["members"]] });
  const revoke = useWsMutation<string>((w, id) => api.del(`/workspaces/${w}/invitations/${id}`), { success: "Invitation revoked", invalidate: [["invitations"]] });

  return (
    <>
      <PageHeader
        title="Team"
        description="Roles control who can upload, edit, approve rights and release content. Permissions are enforced on the server for every request."
        actions={
          canManage && (
            <Button variant="primary" onClick={() => setInviting(true)}>
              <UserPlus /> Invite member
            </Button>
          )
        }
      />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-5">
          {members.error ? (
            <ErrorState error={members.error} onRetry={members.refetch} />
          ) : members.isLoading ? (
            <SkeletonRows />
          ) : !members.data?.length ? (
            <EmptyState icon={UserPlus} title="No members" />
          ) : (
            <Panel>
              <PanelHeader title={`${members.data.length} member${members.data.length === 1 ? "" : "s"}`} />
              <ul className="divide-y divide-border">
                {members.data.map((m) => {
                  const me = m.user_id === user.id;
                  const locked = !canManage || (m.role === "owner" && myRole !== "owner");
                  return (
                    <li key={m.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5">
                      <Avatar name={m.name} className="size-9" />
                      <div className="min-w-0 flex-1 basis-48">
                        <div className="flex items-center gap-2 truncate text-[13.5px] font-medium">
                          {m.name} {me && <Badge tone="accent">You</Badge>}
                        </div>
                        <div className="truncate text-xs text-muted">
                          {m.email} · {m.last_login_at ? `last seen ${relativeTime(m.last_login_at)}` : "never signed in"}
                        </div>
                      </div>
                      <Select value={m.role} disabled={locked} onValueChange={(r) => change.mutate({ id: m.id, role: r as Role })}>
                        <SelectTrigger className="w-44" aria-label={`Role for ${m.name}`}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {ROLES.map((r) => (
                            <SelectItem key={r} value={r} disabled={r === "owner" && myRole !== "owner"}>
                              {ROLE_LABELS[r]}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      {canManage && !me && (
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          disabled={m.role === "owner" && myRole !== "owner"}
                          aria-label={`Remove ${m.name}`}
                          onClick={async () => {
                            const r = await confirm({ title: `Remove ${m.name}?`, description: "They'll lose access to this workspace immediately. Their past activity stays in the audit log.", confirmLabel: "Remove", tone: "danger" });
                            if (r.confirmed) remove.mutate(m.id);
                          }}
                        >
                          <Trash2 />
                        </Button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </Panel>
          )}

          {canManage && !!invitations.data?.length && (
            <Panel>
              <PanelHeader title="Pending invitations" description="Invitees choose their own password when they accept." />
              <ul className="divide-y divide-border">
                {invitations.data.map((i) => (
                  <li key={i.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                    <div className="min-w-0 flex-1 basis-48">
                      <div className="truncate text-[13.5px] font-medium">{i.email}</div>
                      <div className="text-xs text-muted">
                        {ROLE_LABELS[i.role]} · invited by {i.invited_by_name ?? "—"} · expires {formatDate(i.expires_at)}
                      </div>
                    </div>
                    <Button variant="ghost" size="sm" onClick={() => revoke.mutate(i.id)}>
                      <X /> Revoke
                    </Button>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </div>

        <Panel className="h-fit">
          <PanelHeader title="Roles" description="What each role can do" />
          <ul className="divide-y divide-border">
            {[...ROLES].reverse().map((r) => (
              <li key={r} className="px-5 py-3">
                <div className="text-[13px] font-medium">{ROLE_LABELS[r]}</div>
                <div className="text-xs text-muted">{ROLE_DESCRIPTIONS[r]}</div>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <InviteDialog open={inviting} onOpenChange={setInviting} myRole={myRole} onCreated={setCreated} />
      <Dialog open={!!created} onOpenChange={(o) => !o && setCreated(null)}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <MailCheck className="size-5 text-success" /> Invitation created
            </DialogTitle>
            <DialogDescription>
              {created?.email_sent
                ? `An email with a secure link was sent to ${created.email}.`
                : `Email delivery isn't configured on this server, so nothing was sent. Share this link with ${created?.email} yourself.`}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-3">
            <div className="flex items-center gap-2 rounded-lg border border-border bg-surface-2 p-3">
              <code className="min-w-0 flex-1 break-all font-mono text-xs">{created?.invite_url}</code>
              <Button variant="secondary" size="icon-sm" aria-label="Copy invitation link" onClick={() => navigator.clipboard.writeText(created?.invite_url ?? "").then(() => toast.success("Link copied"))}>
                <Copy />
              </Button>
            </div>
            <p className="text-xs text-muted">The link is valid for 7 days, works once, and is shown only now. They'll create their own password.</p>
          </DialogBody>
          <DialogFooter>
            <Button variant="primary" onClick={() => setCreated(null)}>
              <Check /> Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function InviteDialog({ open, onOpenChange, myRole, onCreated }: { open: boolean; onOpenChange: (o: boolean) => void; myRole: Role; onCreated: (i: Invitation) => void }) {
  const form = useForm<z.infer<typeof inviteSchema>>({ resolver: zodResolver(inviteSchema), defaultValues: { email: "", role: "editor" } });
  const role = useWatch({ control: form.control, name: "role" });
  const send = useWsMutation<z.infer<typeof inviteSchema>, Invitation>((w, v) => api.post(`/workspaces/${w}/invitations`, v), {
    invalidate: [["invitations"]],
    onSuccess: (i) => {
      onOpenChange(false);
      form.reset();
      onCreated(i);
    },
  });
  const e = form.formState.errors;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm">
        <form onSubmit={form.handleSubmit((v) => send.mutate(v))} noValidate>
          <DialogHeader>
            <DialogTitle>Invite a team member</DialogTitle>
            <DialogDescription>They get a secure link to create their account (or join with their existing one).</DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-4">
            <Field label="Email" htmlFor="m-email" error={e.email?.message}>
              <Input id="m-email" type="email" autoFocus {...form.register("email")} aria-invalid={!!e.email} />
            </Field>
            <Field label="Role" htmlFor="m-role" hint={ROLE_DESCRIPTIONS[role]}>
              <Select value={role} onValueChange={(r) => form.setValue("role", r as Role)}>
                <SelectTrigger id="m-role">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ROLES.map((r) => (
                    <SelectItem key={r} value={r} disabled={r === "owner" && myRole !== "owner"}>
                      {ROLE_LABELS[r]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={send.isPending}>
              Create invitation
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
