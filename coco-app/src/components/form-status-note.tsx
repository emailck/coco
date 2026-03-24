'use client';

import type { ReactNode } from 'react';
import { useFormStatus } from 'react-dom';

type FormStatusNoteProps = {
  pendingText: ReactNode;
  idleText?: ReactNode;
  className?: string;
};

export function FormStatusNote({ pendingText, idleText, className }: FormStatusNoteProps) {
  const { pending } = useFormStatus();

  if (!pending && !idleText) {
    return null;
  }

  return (
    <div
      className={
        className ||
        `rounded-2xl border px-4 py-3 text-sm ${
          pending
            ? 'border-sky-200 bg-sky-50 text-sky-800'
            : 'border-zinc-200 bg-white text-zinc-600'
        }`
      }
    >
      {pending ? pendingText : idleText}
    </div>
  );
}
