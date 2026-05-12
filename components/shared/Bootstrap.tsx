"use client";

import Image from "next/image";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { randomDisplayName, useRun } from "@/lib/game/store";

export function Bootstrap() {
  const startRun = useRun((s) => s.startRun);
  const [name, setName] = useState("");

  function go() {
    startRun(name || randomDisplayName());
  }

  return (
    <main className="relative flex-1 flex flex-col">
      <div className="absolute inset-0 dot-grid pointer-events-none" aria-hidden />
      <header className="relative z-10 px-8 pt-8">
        <Image
          src="/brand/digitalocean-logo.svg"
          alt="DigitalOcean"
          width={140}
          height={24}
          priority
          className="h-6 w-auto opacity-90"
        />
      </header>
      <div className="relative z-10 flex-1 flex items-center justify-center px-6 -mt-12">
        <div className="w-full max-w-md">
          <p className="font-mono text-xs uppercase tracking-[0.22em] text-fg-dim mb-3">
            operative // new run
          </p>
          <h1 className="font-mono text-3xl mb-6">name yourself.</h1>
          <p className="text-fg-muted mb-6 text-sm">
            it goes on the leaderboard. handles only — no emails, no signup.
          </p>
          <div className="flex gap-3">
            <Input
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={randomDisplayName()}
              onKeyDown={(e) => e.key === "Enter" && go()}
              maxLength={32}
            />
            <Button onClick={go}>begin</Button>
          </div>
          <p className="font-mono text-[10px] text-fg-dim mt-4">
            leave blank for a generated codename.
          </p>
        </div>
      </div>
    </main>
  );
}
