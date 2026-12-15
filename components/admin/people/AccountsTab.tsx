import Link from "next/link";
import { desc, eq, getTableColumns } from "drizzle-orm";
import { ArrowDown, Check, Clock, Search, UserCheck, UserX } from "lucide-react";
import { getDb } from "@/db/client";
import { roles, users } from "@/db/schema";
import { CreateUserButton } from "@/components/admin/CreateUserButton";
import { DeleteUserButton } from "@/components/admin/DeleteUserButton";
import { ResetPasswordButton } from "@/components/admin/ResetPasswordButton";
import { approveUser, deleteUser, resetUserPassword, setUserAnswerRole, setUserRole, setUserStatus } from "@/app/actions/admin";
import { defaultAnswerRole } from "@/lib/chat/service";
import { Empty, TableCard, Tag, surface, tcell, thead } from "@/components/admin/bits";
import { Stagger, StaggerItem } from "@/components/common/motion";
import { SectionTitle } from "@/components/common/PageHeader";
import { buttonVariants } from "@/components/ui/button";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireRole } from "@/lib/auth/session";
import { ActionForm, PendingButton } from "@/components/common/ActionForm";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Pager } from "@/components/common/Pager";

import { cn } from "@/lib/utils";

const fmt = (d: Date | null) => (d ? new Date(d).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" }) : "–");
const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

function Initials({ name, className }: { name: string; className?: string }) {
  return (
    <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-xs font-semibold text-primary", className)} aria-hidden>
      {initials(name)}
    </span>
  );
}

/** People > Users: approve sign-ups, roles, answer style, access, reset / disable / delete. */
export async function AccountsTab({ page: wanted = 1, size = 25, q = "" }: { page?: number; size?: number; q?: string }) {
  const { user: me } = await requireRole(["admin"]);
  const db = await getDb();
  const all = await db
    .select({ ...getTableColumns(users), role: roles.name })
    .from(users)
    .innerJoin(roles, eq(roles.id, users.roleId))
    .orderBy(desc(users.createdAt));
  const pending = all.filter((u) => u.status === "pending");
  const needle = q.toLowerCase();
  const others = all
    .filter((u) => u.status !== "pending")
    .filter((u) => !needle || [u.displayName, u.username, u.email, u.department].some((v) => v?.toLowerCase().includes(needle)));
  const page = Math.min(wanted, Math.max(1, Math.ceil(others.length / size)));
  const pageOthers = others.slice((page - 1) * size, page * size);

  return (
    <div className="space-y-8">
      {pending.length > 0 && (
        <a
          href="#pending"
          className="flex items-center gap-2 rounded-lg border border-warning/30 bg-warning/10 px-3 py-2 text-sm text-foreground transition-colors hover:bg-warning/15"
          data-testid="pending-notice"
        >
          <Clock className="size-4 shrink-0 text-warning" />
          <span className="flex-1">
            <span className="font-medium tabular-nums">{pending.length}</span> sign-up{pending.length === 1 ? " is" : "s are"} waiting for approval
          </span>
          <span className="font-medium text-primary">Review</span>
          <ArrowDown className="size-4 text-primary" />
        </a>
      )}

      <section>
        <SectionTitle title="All users" description={`${others.length} account${others.length === 1 ? "" : "s"}`} />
        <div className="mb-3 flex flex-wrap items-center gap-2">
        <form method="get" role="search" className="flex min-w-60 max-w-md flex-1 items-center gap-2">
          {size !== 25 && <input type="hidden" name="size" value={size} />}
          <InputGroup className="flex-1">
            <InputGroupAddon>
              <Search />
            </InputGroupAddon>
            <InputGroupInput name="q" defaultValue={q} placeholder="Search users…" aria-label="Search users" maxLength={100} />
          </InputGroup>
          <Link href="/admin/people" className={buttonVariants({ variant: "ghost" })}>
            Reset
          </Link>
        </form>
        <div className="ml-auto">
          <CreateUserButton />
        </div>
        </div>
        <div className="mb-3">
          <Pager basePath="/admin/people" params={{ tab: "accounts", q: q || undefined }} page={page} total={others.length} pageSize={size} label="Users pages" part="links" />
        </div>
        <TableCard>
          <Table className="min-w-[900px]">
            <TableHeader className={thead}>
              <TableRow className="hover:bg-transparent">
                <TableHead>User</TableHead>
                <TableHead>Role</TableHead>
                <TableHead title="How the assistant writes answers for this user. Admins choose per chat.">Answer style</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Last sign-in</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {pageOthers.map((u) => (
                <TableRow key={u.id}>
                  <TableCell className={tcell}>
                    <div className="flex items-center gap-2.5">
                      <Initials name={u.displayName} className="size-8" />
                      <div className="min-w-0">
                        <p className="font-medium">
                          {u.displayName}
                          {u.id === me.id && <span className="ml-1.5 text-xs font-normal text-muted-foreground">(you)</span>}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {u.username}
                          {u.department ? ` · ${u.department}` : ""}
                        </p>
                        <p className="text-xs text-muted-foreground" data-testid="user-email">
                          {u.email ? `${u.email}${u.emailVerifiedAt ? "" : " (unverified)"}` : "No email"}
                        </p>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className={cn(tcell, "align-middle")}>
                    {u.id === me.id ? (
                      <Tag tone="primary" className="capitalize">
                        {u.role}
                      </Tag>
                    ) : (
                      <ActionForm action={setUserRole} success="Role saved." className="flex gap-1.5">
                        <input type="hidden" name="userId" value={u.id} />
                        <NativeSelect name="role" defaultValue={u.role} size="sm" className="w-28" aria-label={`Role for ${u.username}`}>
                          <NativeSelectOption value="functional">Functional</NativeSelectOption>
                          <NativeSelectOption value="technical">Technical</NativeSelectOption>
                          <NativeSelectOption value="customer">Customer</NativeSelectOption>
                          <NativeSelectOption value="admin">Admin</NativeSelectOption>
                        </NativeSelect>
                        <PendingButton className={buttonVariants({ variant: "outline", size: "sm" })}>Save</PendingButton>
                      </ActionForm>
                    )}
                  </TableCell>
                  <TableCell className={cn(tcell, "align-middle")}>
                    {u.role === "customer" ? (
                      <Tag tone="outline" title="A customer's answer style is permanent">
                        Customer
                      </Tag>
                    ) : u.role === "admin" ? (
                      <span className="text-xs text-muted-foreground">Chosen per chat</span>
                    ) : (
                      <ActionForm action={setUserAnswerRole} success="Answer style saved." className="flex gap-1.5">
                        <input type="hidden" name="userId" value={u.id} />
                        <NativeSelect
                          key={`${u.id}:${u.answerRole ?? defaultAnswerRole(u.role)}`} // remount so the saved value shows after the form resets
                          name="answerRole"
                          defaultValue={u.answerRole ?? defaultAnswerRole(u.role)}
                          size="sm"
                          className="w-28"
                          aria-label={`Answer style for ${u.username}`}
                          data-testid="answer-role"
                        >
                          <NativeSelectOption value="technical">Technical</NativeSelectOption>
                          <NativeSelectOption value="functional">Functional</NativeSelectOption>
                          <NativeSelectOption value="product">Product</NativeSelectOption>
                        </NativeSelect>
                        <PendingButton className={buttonVariants({ variant: "outline", size: "sm" })}>Save</PendingButton>
                      </ActionForm>
                    )}
                  </TableCell>
                  <TableCell className={cn(tcell, "align-middle")}>
                    <Tag tone={u.status === "active" ? "success" : "destructive"} className="capitalize">
                      <span className={cn("size-1.5 rounded-full", u.status === "active" ? "bg-success" : "bg-destructive")} />
                      {u.status}
                    </Tag>
                  </TableCell>
                  <TableCell className={cn(tcell, "align-middle text-xs text-muted-foreground")}>{fmt(u.lastLoginAt)}</TableCell>
                  <TableCell className={cn(tcell, "align-middle text-right")}>
                    {u.id !== me.id && (
                      <div className="flex flex-wrap justify-end gap-1">
                        <ResetPasswordButton action={resetUserPassword} userId={u.id} name={u.displayName} />
                        <ActionForm action={setUserStatus} success={u.status === "active" ? "User disabled." : "User enabled."}>
                          <input type="hidden" name="userId" value={u.id} />
                          <PendingButton
                            name="status"
                            value={u.status === "active" ? "disabled" : "active"}
                            className={cn(buttonVariants({ variant: "ghost", size: "sm" }), u.status === "active" ? "text-destructive hover:bg-destructive/10 hover:text-destructive" : "text-success hover:bg-success/10 hover:text-success")}
                          >
                            {u.status === "active" ? "Disable" : "Enable"}
                          </PendingButton>
                        </ActionForm>
                        <DeleteUserButton action={deleteUser} userId={u.id} name={u.displayName} username={u.username} />
                      </div>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableCard>
        <Pager basePath="/admin/people" params={{ tab: "accounts", q: q || undefined }} page={page} total={others.length} pageSize={size} showSizes label="Users pages" part="info" />
      </section>

      <section id="pending" className="scroll-mt-24">
        <SectionTitle
          title={
            <span className="inline-flex items-center gap-2">
              Waiting for approval
              <Tag tone={pending.length ? "warning" : "neutral"} className="tabular-nums">
                {pending.length}
              </Tag>
            </span>
          }
        />
        {pending.length === 0 ? (
          <Empty title="No pending sign-ups" icon={<UserCheck />} />
        ) : (
          <Stagger as="ul" className="grid gap-3 md:grid-cols-2">
            {pending.map((u) => (
              <StaggerItem as="li" key={u.id} className={cn(surface, "p-4")} data-testid="pending-user">
                <div className="flex items-start gap-3">
                  <Initials name={u.displayName} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{u.displayName}</p>
                    <p className="truncate text-sm text-muted-foreground">
                      {u.username}
                      {u.department ? ` · ${u.department}` : ""}
                      {u.primaryModule ? ` · ${u.primaryModule}` : ""}
                    </p>
                    {u.requestedRole && (
                      <p className="mt-0.5 text-xs text-muted-foreground" data-testid="requested-role">
                        Requested role: <span className="font-medium capitalize text-foreground">{u.requestedRole}</span>
                      </p>
                    )}
                    <p className="mt-1 inline-flex items-center gap-1 text-xs text-muted-foreground">
                      <Clock className="size-3" /> Requested {fmt(u.createdAt)}
                    </p>
                  </div>
                </div>
                <div className="mt-4 flex flex-wrap gap-2 border-t pt-3">
                  <ActionForm action={approveUser} success="User approved." className="flex flex-1 gap-2">
                    <input type="hidden" name="userId" value={u.id} />
                    <NativeSelect name="role" defaultValue={u.requestedRole ?? "functional"} aria-label="Role" className="w-32">
                      <NativeSelectOption value="functional">Functional</NativeSelectOption>
                      <NativeSelectOption value="technical">Technical</NativeSelectOption>
                      <NativeSelectOption value="customer">Customer</NativeSelectOption>
                      <NativeSelectOption value="admin">Admin</NativeSelectOption>
                    </NativeSelect>
                    <PendingButton className={cn(buttonVariants(), "flex-1 bg-success/10 text-success hover:bg-success/20")} data-testid="approve">
                      <Check /> Approve
                    </PendingButton>
                  </ActionForm>
                  <ActionForm action={setUserStatus} success="Sign-up rejected.">
                    <input type="hidden" name="userId" value={u.id} />
                    <PendingButton name="status" value="disabled" className={buttonVariants({ variant: "destructive" })}>
                      <UserX /> Reject
                    </PendingButton>
                  </ActionForm>
                </div>
              </StaggerItem>
            ))}
          </Stagger>
        )}
      </section>
    </div>
  );
}
