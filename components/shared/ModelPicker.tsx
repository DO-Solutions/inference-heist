"use client";

import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { useMemo, useState } from "react";
import type { CatalogModel } from "@/lib/inference/models";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils/cn";

interface ModelPickerProps {
  catalog: CatalogModel[];
  value: string;
  onChange: (modelId: string) => void;
  /** Only show models matching one of these modalities. */
  filterModalities?: ReadonlyArray<CatalogModel["modalities"][number]>;
}

type SortMode = "featured" | "price-asc" | "price-desc";

export function ModelPicker({
  catalog,
  value,
  onChange,
  filterModalities,
}: ModelPickerProps) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortMode>("featured");

  const filtered = useMemo(() => {
    const q = query.toLowerCase();
    const list = catalog.filter((m) => {
      if (
        filterModalities &&
        !m.modalities.some((mod) => filterModalities.includes(mod))
      ) {
        return false;
      }
      if (!q) return true;
      return (
        m.id.toLowerCase().includes(q) ||
        m.provider.toLowerCase().includes(q)
      );
    });
    list.sort((a, b) => {
      if (sort === "price-asc") {
        return (a.input_per_1m ?? Infinity) - (b.input_per_1m ?? Infinity);
      }
      if (sort === "price-desc") {
        return (b.input_per_1m ?? -1) - (a.input_per_1m ?? -1);
      }
      const af = a.featured ? 0 : 1;
      const bf = b.featured ? 0 : 1;
      if (af !== bf) return af - bf;
      return (a.input_per_1m ?? 0) - (b.input_per_1m ?? 0);
    });
    return list;
  }, [catalog, query, sort, filterModalities]);

  const active = catalog.find((m) => m.id === value);

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          className={cn(
            "inline-flex items-center justify-between gap-3",
            "h-10 px-3 min-w-[260px] rounded-sm",
            "bg-bg-elevated border border-border hover:border-border-strong",
            "font-mono text-sm text-fg",
            "focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary"
          )}
        >
          <div className="flex flex-col items-start leading-tight">
            <span className="text-[10px] uppercase tracking-[0.22em] text-fg-dim">
              model
            </span>
            <span className="truncate max-w-[220px]">
              {active ? shortLabel(active) : "pick a model"}
            </span>
          </div>
          <span className="text-fg-dim">▾</span>
        </button>
      </DropdownMenu.Trigger>

      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="start"
          sideOffset={8}
          className={cn(
            "z-50 min-w-[420px] max-h-[460px] flex flex-col",
            "rounded-sm border border-border-strong bg-bg-panel shadow-2xl",
            "data-[state=open]:animate-in data-[state=open]:fade-in-0"
          )}
        >
          {filterModalities && filterModalities.length > 0 && (
            <div className="px-3 py-2 border-b border-border bg-bg-elevated/60 flex items-center justify-between">
              <span className="text-[10px] uppercase tracking-[0.22em] text-fg-muted">
                showing {filterModalities.map(modalityLabel).join(" + ")} models only
              </span>
              <span className="font-mono text-[10px] text-fg-dim tabular-nums">
                {filtered.length}
              </span>
            </div>
          )}
          <div className="p-3 border-b border-border flex items-center gap-2">
            <Input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="search models or providers…"
            />
            <SortChip
              active={sort === "featured"}
              onClick={() => setSort("featured")}
              label="feat"
            />
            <SortChip
              active={sort === "price-asc"}
              onClick={() => setSort("price-asc")}
              label="$↑"
            />
            <SortChip
              active={sort === "price-desc"}
              onClick={() => setSort("price-desc")}
              label="$↓"
            />
          </div>

          <ul className="overflow-y-auto" role="listbox">
            {filtered.map((m) => (
              <li key={m.id}>
                <DropdownMenu.Item
                  onSelect={() => onChange(m.id)}
                  className={cn(
                    "px-3 py-2 cursor-pointer outline-none",
                    "data-[highlighted]:bg-bg-elevated",
                    m.id === value && "bg-bg-elevated"
                  )}
                >
                  <ModelRow model={m} selected={m.id === value} />
                </DropdownMenu.Item>
              </li>
            ))}
            {filtered.length === 0 && (
              <li className="px-3 py-6 text-sm text-fg-muted">
                no matches.
              </li>
            )}
          </ul>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

function ModelRow({
  model,
  selected,
}: {
  model: CatalogModel;
  selected: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <span className="font-mono text-sm text-fg truncate">{model.id}</span>
          {model.featured && (
            <span className="font-mono text-[9px] uppercase tracking-[0.22em] text-accent">
              ★ featured
            </span>
          )}
        </div>
        <div className="font-mono text-[10px] text-fg-muted truncate">
          {model.provider}
          {model.context_window && ` · ${(model.context_window / 1000).toFixed(0)}k ctx`}
          {" · "}
          {model.modalities.join(" / ")}
        </div>
      </div>
      <div className="text-right">
        <PriceLabel model={model} />
        {selected && (
          <div className="font-mono text-[10px] text-primary">selected</div>
        )}
      </div>
    </div>
  );
}

function PriceLabel({ model }: { model: CatalogModel }) {
  if (model.input_per_1m == null && model.output_per_1m == null) {
    return (
      <div className="font-mono text-[10px] text-fg-dim">
        (price not available)
      </div>
    );
  }
  return (
    <div className="font-mono text-[10px] text-fg-muted tabular-nums leading-tight">
      <div>${model.input_per_1m?.toFixed(2) ?? "—"}/M in</div>
      <div>${model.output_per_1m?.toFixed(2) ?? "—"}/M out</div>
    </div>
  );
}

function SortChip({
  active,
  onClick,
  label,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "h-10 px-2 rounded-sm font-mono text-[10px] uppercase tracking-[0.18em]",
        "border",
        active
          ? "border-primary text-primary bg-primary/10"
          : "border-border text-fg-dim hover:text-fg-muted"
      )}
    >
      {label}
    </button>
  );
}

function shortLabel(m: CatalogModel) {
  const tail = m.id.split("/").pop() ?? m.id;
  return tail.toLowerCase();
}

function modalityLabel(m: CatalogModel["modalities"][number]): string {
  switch (m) {
    case "chat":
      return "chat";
    case "vision":
      return "vision";
    case "image":
      return "image-gen";
    case "tts":
      return "tts";
    case "embed":
      return "embedding";
    case "reasoning":
      return "reasoning";
    case "router":
      return "router";
    default:
      return m;
  }
}
