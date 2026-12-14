"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { deleteChat } from "@/app/actions/admin";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

/** Admin: permanently delete one chat. `goTo` navigates there afterwards (from the transcript page, back to the list). */
export function DeleteChatButton({ id, title, owner, goTo, compact = false }: { id: string; title: string; owner: string; goTo?: string; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const router = useRouter();

  const confirm = () =>
    start(async () => {
      const fd = new FormData();
      fd.set("conversationId", id);
      try {
        await deleteChat(fd);
        toast.success("Chat deleted.");
        setOpen(false);
        if (goTo) router.push(goTo);
      } catch {
        toast.error("Couldn't delete this chat. Try again.");
      }
    });

  return (
    <AlertDialog open={open} onOpenChange={(o) => !pending && setOpen(o)}>
      <AlertDialogTrigger
        render={
          <Button
            variant="ghost"
            size={compact ? "icon-sm" : "sm"}
            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
            aria-label={`Delete chat ${title}`}
            title="Delete chat"
          />
        }
      >
        <Trash2 />
        {!compact && "Delete"}
      </AlertDialogTrigger>
      <AlertDialogContent size="sm">
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this chat?</AlertDialogTitle>
          <AlertDialogDescription>
            <span className="font-medium text-foreground">“{title}”</span> by {owner} and all its messages will be permanently removed. This can&apos;t be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
          <Button variant="destructive" onClick={confirm} disabled={pending}>
            {pending ? <Spinner /> : <Trash2 />} Delete
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
