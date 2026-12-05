"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui";

interface DialogShellProps {
  open: boolean;
  title: string;
  description?: string;
  onCancel: () => void;
  children: React.ReactNode;
}

function DialogShell({ open, title, description, onCancel, children }: DialogShellProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
      onClick={(event) => {
        if (event.target === ref.current) onCancel();
      }}
      className="w-[min(32rem,calc(100vw-2rem))] rounded-xl border border-line bg-surface p-5 text-foreground shadow-xl backdrop:bg-black/40"
    >
      <h2 id={titleId} className="text-base font-semibold">{title}</h2>
      {description ? <p id={descriptionId} className="mt-2 text-sm leading-relaxed text-muted">{description}</p> : null}
      {children}
    </dialog>
  );
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "Confirm",
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  description?: string;
  confirmLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <DialogShell open={open} title={title} description={description} onCancel={onCancel}>
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <Button variant="outline" onClick={onCancel} autoFocus>Cancel</Button>
        <Button onClick={onConfirm}>{confirmLabel}</Button>
      </div>
    </DialogShell>
  );
}

export function PromptDialog({
  open,
  title,
  label,
  initialValue = "",
  confirmLabel = "Save",
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  label: string;
  initialValue?: string;
  confirmLabel?: string;
  onConfirm: (value: string) => void;
  onCancel: () => void;
}) {
  const [value, setValue] = useState(initialValue);
  const inputId = useId();
  return (
    <DialogShell open={open} title={title} onCancel={onCancel}>
      <form
        className="mt-4 space-y-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (value.trim()) onConfirm(value.trim());
        }}
      >
        <label htmlFor={inputId} className="block text-sm font-medium">{label}</label>
        <input
          id={inputId}
          autoFocus
          value={value}
          onChange={(event) => setValue(event.target.value)}
          className="h-11 w-full rounded-md border border-line bg-surface px-3 text-base focus:border-accent focus:outline-none sm:h-10 sm:text-sm"
        />
        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onCancel}>Cancel</Button>
          <Button type="submit" disabled={!value.trim()}>{confirmLabel}</Button>
        </div>
      </form>
    </DialogShell>
  );
}
