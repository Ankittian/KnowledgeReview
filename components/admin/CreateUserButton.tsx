"use client";

import { useActionState, useEffect, useState } from "react";
import { UserPlus } from "lucide-react";
import { toast } from "sonner";
import { createUser, type CreateUserState } from "@/app/actions/admin";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Spinner } from "@/components/ui/spinner";

/** Admin: add an account directly (active immediately, no approval step). */
export function CreateUserButton() {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState<CreateUserState, FormData>(createUser, {});

  useEffect(() => {
    if (state.ok) {
      toast.success("User created.");
      setOpen(false);
    }
  }, [state]);

  const err = (k: string) => state.fieldErrors?.[k];
  const field = (id: string, label: string, props: React.ComponentProps<typeof Input>) => (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} name={id} aria-invalid={!!err(id)} {...props} />
      {err(id) && <p className="text-xs text-destructive">{err(id)}</p>}
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button />}>
        <UserPlus /> New user
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New user</DialogTitle>
          <DialogDescription>The account is active straight away. Share the password with them; they can change it on their profile.</DialogDescription>
        </DialogHeader>
        {/* remount on open so a previous attempt's values don't linger */}
        <form key={String(open)} action={action} className="grid gap-3">
          {field("displayName", "Name", { required: true, maxLength: 80, autoComplete: "off" })}
          {field("username", "Username", { required: true, minLength: 3, maxLength: 32, autoComplete: "off", placeholder: "lower-case, e.g. jane.doe" })}
          {field("department", "Department (optional)", { maxLength: 80 })}
          <div className="grid gap-1.5">
            <Label htmlFor="role">Role</Label>
            <NativeSelect id="role" name="role" defaultValue="functional" className="w-full">
              <NativeSelectOption value="functional">Functional</NativeSelectOption>
              <NativeSelectOption value="technical">Technical</NativeSelectOption>
              <NativeSelectOption value="customer">Customer</NativeSelectOption>
              <NativeSelectOption value="admin">Admin</NativeSelectOption>
            </NativeSelect>
          </div>
          {field("password", "Password", { type: "password", required: true, minLength: 8, maxLength: 128, autoComplete: "new-password" })}
          {state.error && <p className="text-sm text-destructive">{state.error}</p>}
          <DialogFooter>
            <Button type="submit" disabled={pending}>
              {pending && <Spinner />} Create user
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
