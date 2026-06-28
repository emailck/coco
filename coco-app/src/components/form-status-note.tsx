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
        `rounded-[24px] border px-4 py-3 text-sm ${
          pending
            ? 'border-[#dff2ff] bg-[#eff9ff] text-[#555555]'
            : 'border-[#ededed] bg-white text-[#666666]'
        }`
      }
    >
      {pending ? pendingText : idleText}
    </div>
  );
}
