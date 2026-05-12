import Image from "next/image";
import Link from "next/link";
import { Button } from "@/components/ui/button";

const MODALITIES = [
  "chat",
  "streaming",
  "vision",
  "image gen",
  "tts",
  "embeddings",
  "routing",
  "reasoning",
];

export default function Home() {
  return (
    <main className="relative flex-1 flex flex-col">
      {/* Subtle dot-grid background — DO homepage signature */}
      <div
        className="absolute inset-0 dot-grid pointer-events-none"
        aria-hidden
      />

      {/* Top bar: wordmark left, Leaderboard right */}
      <header className="relative z-10 px-6 sm:px-10 py-6 flex items-center justify-between">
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
        <Link
          href="/leaderboard"
          className="text-sm text-fg-muted hover:text-fg transition-colors"
        >
          Leaderboard
        </Link>
      </header>

      {/* Hero — centered, generous whitespace */}
      <section className="relative z-10 flex-1 flex flex-col items-center justify-center px-6 text-center">
        <p className="text-[10px] sm:text-xs uppercase tracking-[0.36em] text-primary mb-10">
          The Inference Heist
        </p>

        <h1 className="text-5xl sm:text-7xl md:text-8xl font-medium leading-[0.95] tracking-tight max-w-5xl">
          Learn Serverless Inference
          <br />
          <span className="text-primary">by pulling a heist.</span>
        </h1>

        <p className="text-fg-muted text-base sm:text-lg max-w-xl mt-8 leading-relaxed">
          Seven levels. Every modality. One night.
        </p>

        <div className="flex flex-wrap items-center justify-center gap-3 mt-10">
          <Button asChild size="lg">
            <Link href="/play">Begin briefing →</Link>
          </Button>
          <Button asChild size="lg" variant="outline">
            <Link href="/leaderboard">See the leaderboard</Link>
          </Button>
        </div>

        {/* Endpoints exercised — single labeled line with bullet separators.
            Reads as a sentence, not a tag cloud. */}
        <div className="mt-20 flex flex-col items-center gap-3">
          <p className="font-mono text-[10px] uppercase tracking-[0.32em] text-fg-dim">
            Endpoints exercised
          </p>
          <p className="font-mono text-xs sm:text-sm uppercase tracking-[0.22em] text-fg-muted text-center max-w-2xl">
            {MODALITIES.map((m, i) => (
              <span key={m}>
                {m}
                {i < MODALITIES.length - 1 && (
                  <span className="text-fg-dim mx-2" aria-hidden>
                    ·
                  </span>
                )}
              </span>
            ))}
          </p>
        </div>
      </section>

      <footer className="relative z-10 px-6 sm:px-10 py-6 flex items-center justify-between text-[10px] uppercase tracking-[0.28em] text-fg-dim">
        <span>v0.1</span>
        <span>Runs on DigitalOcean Serverless Inference</span>
      </footer>
    </main>
  );
}
