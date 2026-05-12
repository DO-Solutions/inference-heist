"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function UnlockForm({
  next,
  error,
}: {
  next: string;
  error: boolean;
}) {
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [showError, setShowError] = useState(error);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSubmitting(true);
    const res = await fetch("/api/unlock", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ password, next }),
    });
    if (res.ok) {
      const data = (await res.json()) as { next?: string };
      window.location.href = data.next ?? "/";
      return;
    }
    setShowError(true);
    setSubmitting(false);
  }

  return (
    <form
      onSubmit={onSubmit}
      className="mt-10 w-full max-w-md flex flex-col items-stretch gap-3"
    >
      <Input
        type="password"
        name="password"
        placeholder="passphrase"
        autoComplete="current-password"
        autoFocus
        required
        value={password}
        onChange={(e) => {
          setPassword(e.target.value);
          if (showError) setShowError(false);
        }}
        aria-invalid={showError}
        className="h-12 text-center tracking-[0.18em]"
      />
      <Button type="submit" size="lg" disabled={submitting || !password}>
        {submitting ? "Verifying…" : "Unlock →"}
      </Button>
      <p
        className="text-xs text-danger font-mono uppercase tracking-[0.22em] min-h-[1.25rem] mt-1"
        aria-live="polite"
      >
        {showError ? "wrong passphrase" : " "}
      </p>
    </form>
  );
}
