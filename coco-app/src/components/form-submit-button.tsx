'use client';

import type { ComponentPropsWithoutRef, ReactNode } from 'react';
import { useFormStatus } from 'react-dom';

type FormSubmitButtonProps = ComponentPropsWithoutRef<'button'> & {
  pendingLabel: string;
  children: ReactNode;
};

export function FormSubmitButton({
  pendingLabel,
  children,
  disabled,
  ...props
}: FormSubmitButtonProps) {
  const { pending } = useFormStatus();

  return (
    <button
      {...props}
      disabled={disabled || pending}
      aria-disabled={disabled || pending}
    >
      {pending ? pendingLabel : children}
    </button>
  );
}
