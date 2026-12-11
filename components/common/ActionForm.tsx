"use client";

import { useFormStatus } from "react-dom";
import { toast } from "sonner";
import { Spinner } from "@/components/ui/spinner";

/** A server-action form that tells the user what happened: a toast on success or failure. Not for actions that redirect. */
export function ActionForm({
  action,
  success,
  children,
  ...rest
}: { action: (fd: FormData) => Promise<unknown>; success?: string } & Omit<React.FormHTMLAttributes<HTMLFormElement>, "action">) {
  return (
    <form
      {...rest}
      action={async (fd) => {
        try {
          await action(fd);
          if (success) toast.success(success);
        } catch {
          toast.error("That didn’t save. Please try again.");
        }
      }}
    >
      {children}
    </form>
  );
}

/** Submit button for a form: disabled with a spinner while the form is submitting, so it can't be sent twice. */
export function PendingButton({ children, disabled, ...rest }: Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "type">) {
  const { pending } = useFormStatus();
  return (
    <button {...rest} type="submit" disabled={pending || disabled} aria-busy={pending}>
      {pending && <Spinner />}
      {children}
    </button>
  );
}
