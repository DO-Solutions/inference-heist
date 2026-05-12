import Image from "next/image";
import UnlockForm from "./UnlockForm";

export const dynamic = "force-dynamic";

export default async function UnlockPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const sp = await searchParams;
  const next = typeof sp.next === "string" ? sp.next : "/";
  const error = sp.error === "1";

  return (
    <main className="relative flex-1 flex flex-col">
      <div className="absolute inset-0 dot-grid pointer-events-none" aria-hidden />

      <header className="relative z-10 px-6 sm:px-10 py-6">
        <a
          href="https://www.digitalocean.com"
          target="_blank"
          rel="noreferrer noopener"
          aria-label="DigitalOcean"
        >
          <Image
            src="/brand/digitalocean-logo.svg"
            alt="DigitalOcean"
            width={150}
            height={25}
            priority
            className="h-6 w-auto"
          />
        </a>
      </header>

      <section className="relative z-10 flex-1 flex flex-col items-center justify-center px-6 text-center">
        <p className="text-[10px] sm:text-xs uppercase tracking-[0.36em] text-primary mb-8">
          Restricted access
        </p>

        <h1 className="text-4xl sm:text-6xl font-medium leading-[0.95] tracking-tight max-w-2xl">
          The job is by <span className="text-primary">invitation</span>.
        </h1>

        <p className="text-fg-muted text-sm sm:text-base max-w-md mt-6 leading-relaxed">
          Enter the passphrase to receive the briefing.
        </p>

        <UnlockForm next={next} error={error} />

        <p className="font-mono text-[10px] uppercase tracking-[0.32em] text-fg-dim mt-16">
          The Inference Heist · v0.1
        </p>
      </section>

      <footer className="relative z-10 px-6 sm:px-10 py-6 flex items-center justify-between text-[10px] uppercase tracking-[0.28em] text-fg-dim">
        <span>auth required</span>
        <span>Runs on DigitalOcean Serverless Inference</span>
      </footer>
    </main>
  );
}
