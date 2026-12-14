"use client";

import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";

/** Bouton submit qui demande confirmation avant d'envoyer le formulaire. */
export function ConfirmButton({ children, message, className = "btn-danger" }: {
  children: ReactNode;
  message: string;
  className?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      className={className}
      disabled={pending}
      onClick={(e) => {
        if (!window.confirm(message)) e.preventDefault();
      }}
    >
      {children}
    </button>
  );
}
