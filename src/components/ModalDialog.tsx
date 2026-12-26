'use client';

import React, { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';

interface ModalDialogProps {
  open: boolean;
  title: string;
  onClose: () => void;
  busy?: boolean;
  maxWidthClass?: string;
  children: React.ReactNode;
}

export function ModalDialog({
  open,
  title,
  onClose,
  busy = false,
  maxWidthClass = 'max-w-md',
  children,
}: ModalDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const previousFocus = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    if (open && !el.open) {
      previousFocus.current = document.activeElement as HTMLElement | null;
      el.showModal();
    } else if (!open && el.open) {
      el.close();
      previousFocus.current?.focus();
    }
  }, [open]);

  if (!open) return null;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current && !busy) onClose();
      }}
      className={`m-auto max-h-[90dvh] w-[calc(100%-1.5rem)] ${maxWidthClass} rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-0 text-[var(--text-primary)] shadow-2xl backdrop:bg-black/60`}
    >
      <div className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-4">
        <h2 id={titleId} className="font-display text-lg font-bold leading-snug">
          {title}
        </h2>
        <button
          type="button"
          aria-label="Tutup dialog"
          disabled={busy}
          onClick={onClose}
          className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] disabled:opacity-50"
        >
          <X size={20} aria-hidden="true" />
        </button>
      </div>
      <div className="max-h-[calc(90dvh-4.75rem)] overflow-y-auto p-5">{children}</div>
    </dialog>
  );
}
