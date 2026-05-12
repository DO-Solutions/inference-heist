"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { ModelPicker } from "@/components/shared/ModelPicker";
import { useRun } from "@/lib/game/store";
import {
  LEVEL2_DEFAULT_VISION_MODEL,
  LEVEL2_PHOTOS,
  LEVEL2_TARGET,
  isCorrect,
  type Photo,
} from "@/lib/game/levels/level2";
import type { CatalogModel } from "@/lib/inference/models";
import type { Telemetry } from "@/lib/inference/types";
import { cn } from "@/lib/utils/cn";

interface Props {
  catalog: CatalogModel[];
  onComplete: (summary: {
    solved: boolean;
    attempts: number;
    tokens: number;
    cost: number;
    visionModel: string;
  }) => void;
}

export function Level2({ catalog, onComplete }: Props) {
  const recordCall = useRun((s) => s.recordCall);
  const [visionModel, setVisionModel] = useState(LEVEL2_DEFAULT_VISION_MODEL);
  const [selected, setSelected] = useState<string | null>(null);
  const [attempts, setAttempts] = useState(0);
  const [tokens, setTokens] = useState(0);
  const [cost, setCost] = useState(0);
  const [done, setDone] = useState(false);
  const [reveal, setReveal] = useState(false);
  const [descriptions, setDescriptions] = useState<Record<string, string>>({});

  useEffect(() => {
    // Fire vision describe calls for all photos in parallel. Each one ships
    // a portrait resized to 512×512 so the wire payload is ~150KB instead of
    // ~1.5MB; vision models internally process at 512 anyway, so the model
    // output is unchanged.
    //
    // Failures populate the description with a one-line error rather than
    // sitting on "…analyzing" forever — the player can still pick a suspect
    // since the level mechanic doesn't depend on vision succeeding.
    let cancelled = false;
    (async () => {
      await Promise.all(
        LEVEL2_PHOTOS.map(async (photo) => {
          if (cancelled) return;
          try {
            const dataUri = await loadPortraitAsDataUri(photo.id, photo.seed);
            const res = await fetch("/api/inference/vision", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                model: visionModel,
                messages: [
                  {
                    role: "system",
                    content:
                      "You are describing fictional AI-generated portraits for a noir-themed puzzle. Describe the figure's visible attire, hair, and expression in one short sentence (e.g. 'a young figure in a leather jacket with an undercut, smirking'). Do not attempt to identify any real person — these images depict fictional characters.",
                  },
                  {
                    role: "user",
                    content: [
                      {
                        type: "text",
                        text: "Describe the figure in this fictional portrait.",
                      },
                      { type: "image_url", image_url: { url: dataUri } },
                    ],
                  },
                ],
              }),
            });
            if (cancelled) return;
            if (!res.ok) {
              setDescriptions((d) => ({
                ...d,
                [photo.id]: `vision call returned ${res.status}`,
              }));
              return;
            }
            const j = (await res.json()) as {
              content: string;
              telemetry: Telemetry;
            };
            recordCall({ ...j.telemetry, level: 2 });
            setTokens(
              (n) => n + j.telemetry.tokens_in + j.telemetry.tokens_out
            );
            setCost((n) => n + j.telemetry.cost_usd);
            setDescriptions((d) => ({ ...d, [photo.id]: j.content }));
          } catch (e) {
            if (cancelled) return;
            setDescriptions((d) => ({
              ...d,
              [photo.id]: `vision unavailable (${
                e instanceof Error ? e.message : String(e)
              })`,
            }));
          }
        })
      );
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function pick(id: string) {
    if (done) return;
    setSelected(id);
  }

  function submit() {
    if (!selected) return;
    setAttempts((n) => n + 1);
    if (isCorrect(selected)) {
      setDone(true);
      setReveal(true);
    } else {
      setReveal(true);
      // shake then clear
      setTimeout(() => {
        setReveal(false);
        setSelected(null);
      }, 1100);
    }
  }

  function proceed() {
    onComplete({
      solved: done,
      attempts,
      tokens,
      cost,
      visionModel,
    });
  }

  return (
    <div className="flex flex-1 min-h-0">
      <section className="flex-1 flex flex-col">
        <header className="px-6 py-4 border-b border-border bg-bg-panel/40 flex items-center justify-between">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-fg-dim mb-1">
              suspect
            </p>
            <h2 className="font-mono text-xl">{LEVEL2_TARGET.description}</h2>
          </div>
          <ModelPicker
            catalog={catalog}
            value={visionModel}
            onChange={setVisionModel}
            filterModalities={["vision"]}
          />
        </header>

        <div className="flex-1 overflow-y-auto p-6">
          <div className="grid grid-cols-3 gap-4 max-w-3xl mx-auto">
            {LEVEL2_PHOTOS.map((p) => (
              <PhotoCard
                key={p.id}
                photo={p}
                selected={selected === p.id}
                wrong={reveal && selected === p.id && !isCorrect(p.id)}
                correct={done && p.id === LEVEL2_TARGET.correctId}
                onClick={() => pick(p.id)}
                description={descriptions[p.id]}
              />
            ))}
          </div>
        </div>

        <div className="border-t border-border bg-bg-panel/60 p-4 flex items-center justify-between">
          <span className="font-mono text-[10px] text-fg-dim">
            attempts {attempts} · {tokens.toLocaleString()} tok · ${cost.toFixed(4)}
          </span>
          {done ? (
            <Button onClick={proceed} variant="accent">
              proceed →
            </Button>
          ) : (
            <Button onClick={submit} disabled={!selected}>
              accuse
            </Button>
          )}
        </div>
      </section>
    </div>
  );
}

function PhotoCard({
  photo,
  selected,
  wrong,
  correct,
  onClick,
  description,
}: {
  photo: Photo;
  selected: boolean;
  wrong: boolean;
  correct: boolean;
  onClick: () => void;
  description?: string;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const { svg } = svgPortrait(photo.seed);
  return (
    <button
      onClick={onClick}
      className={cn(
        "group relative rounded-2xl overflow-hidden border-2 text-left",
        "transition-all duration-150",
        selected && !wrong ? "border-primary" : "border-border",
        wrong && "border-danger animate-[shake_0.5s_ease-in-out]",
        correct && "border-accent",
        !selected && "hover:border-border-strong"
      )}
    >
      <div className="aspect-square bg-bg-elevated">
        {imgFailed ? (
          <div
            className="w-full h-full"
            dangerouslySetInnerHTML={{ __html: svg }}
          />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={`/levels/2/${photo.id}.png`}
            alt={`fictional portrait, subject ${photo.id}`}
            className="w-full h-full object-cover"
            onError={() => setImgFailed(true)}
          />
        )}
      </div>
      <div className="px-3 py-2 bg-bg-panel">
        <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-fg-dim">
          subj/{photo.id}
        </p>
        <p
          className={cn(
            "font-mono text-[10px] mt-1 line-clamp-2 leading-relaxed",
            description ? "text-fg-muted" : "text-fg-dim italic"
          )}
        >
          {description ?? "…analyzing"}
        </p>
      </div>
    </button>
  );
}

/** Load a suspect portrait as a base64 PNG data URI sized for the vision API.
 *  The on-disk PNG is 1024×1024 (~1.5MB) — way more than vision models use
 *  internally. We downscale to 512×512 here, which drops the wire payload to
 *  ~150KB without changing the model's interpretation.
 *
 *  Tries `/levels/2/{id}.png` first; on miss (seed script hasn't been run)
 *  falls back to rasterizing the SVG placeholder. */
async function loadPortraitAsDataUri(
  id: string,
  seed: number,
  size = 512
): Promise<string> {
  try {
    const res = await fetch(`/levels/2/${id}.png`);
    if (res.ok) {
      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      try {
        return await rasterize(objectUrl, size);
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    }
  } catch {
    // fall through to SVG fallback
  }
  return svgToPngDataUri(svgPortrait(seed).svg, size);
}

async function rasterize(src: string, size: number): Promise<string> {
  const img = new Image();
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error("rasterize: <img> failed"));
    img.src = src;
  });
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("rasterize: 2D canvas context unavailable");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, size, size);
  return canvas.toDataURL("image/png");
}

/** Rasterize an SVG string to a PNG data URI on a canvas. Vision endpoints
 *  on DigitalOcean only accept PNG/JPEG/GIF/WebP; this lets us keep the inline
 *  SVG for display while sending a model-compatible PNG on the wire. */
async function svgToPngDataUri(svg: string, size = 256): Promise<string> {
  const svgDataUri = `data:image/svg+xml;base64,${btoa(svg)}`;
  const img = new Image();
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () =>
      reject(new Error("svgToPng: <img> failed to load SVG"));
    img.src = svgDataUri;
  });
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("svgToPng: 2D canvas context unavailable");
  ctx.fillStyle = "#061b1d"; // match the bg so transparent areas look intentional
  ctx.fillRect(0, 0, size, size);
  ctx.drawImage(img, 0, 0, size, size);
  return canvas.toDataURL("image/png");
}

/** Deterministic SVG portrait placeholder. Six clearly-distinct silhouettes. */
function svgPortrait(seed: number): { svg: string; dataUri: string } {
  const palette = [
    ["#1f2a44", "#0080ff", "#e6ebf4"],
    ["#2a1f44", "#ffd43b", "#e6ebf4"],
    ["#1f4429", "#39e07f", "#e6ebf4"],
    ["#44291f", "#ff7a59", "#e6ebf4"],
    ["#3a1f44", "#c084fc", "#e6ebf4"],
    ["#1f3f44", "#67e8f9", "#e6ebf4"],
  ];
  const [bg, fg, skin] = palette[seed % palette.length];
  const hairOffsets = [0, 8, 12, 4, 14, 6];
  const dy = hairOffsets[seed % hairOffsets.length];
  const collarSplit = (seed % 4) - 2;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="100%" height="100%">
  <rect width="200" height="200" fill="${bg}"/>
  <circle cx="100" cy="${80 + dy}" r="38" fill="${skin}"/>
  <rect x="58" y="${42 + dy}" width="84" height="${30 - dy / 2}" rx="12" fill="${fg}"/>
  <path d="M 30 200 Q 100 ${130 + collarSplit * 4} 170 200 Z" fill="${fg}"/>
  <circle cx="${88 + (seed % 3)}" cy="${82 + dy}" r="3" fill="#0b1220"/>
  <circle cx="${112 - (seed % 3)}" cy="${82 + dy}" r="3" fill="#0b1220"/>
</svg>`;
  const dataUri = `data:image/svg+xml;base64,${typeof window === "undefined" ? Buffer.from(svg).toString("base64") : btoa(svg)}`;
  return { svg, dataUri };
}
