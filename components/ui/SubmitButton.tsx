"use client";

import { useFormStatus } from "react-dom";
import Spinner from "@/components/ui/Spinner";

// For server-action forms: disabled with a spinner while the action runs.
export default function SubmitButton({
  children,
  pendingLabel,
  className,
}: {
  children: React.ReactNode;
  pendingLabel: string;
  className: string;
}) {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={pending}
      className={`inline-flex items-center justify-center gap-2 disabled:cursor-wait disabled:opacity-70 ${className}`}
    >
      {pending ? <><Spinner />{pendingLabel}</> : children}
    </button>
  );
}
