/**
 * Local fallback retrieval for Level 5 (The Archive). When DO_KB_ID isn't set,
 * we do BM25-style scoring over the seeded markdown files in scripts/kb-seed/
 * so the level still works end-to-end in mock mode. Real KB integration is
 * gated by DO_KB_ID; see app/api/inference/kb/route.ts.
 */

import { readdir, readFile } from "fs/promises";
import { join } from "path";

type Chunk = {
  file: string;
  title: string;
  text: string;
  /** index within the file */
  pos: number;
};

let cache: Chunk[] | null = null;

async function loadChunks(): Promise<Chunk[]> {
  if (cache) return cache;
  const dir = join(process.cwd(), "scripts", "kb-seed");
  const entries = await readdir(dir);
  const out: Chunk[] = [];
  for (const f of entries.filter((n) => n.endsWith(".md")).sort()) {
    const raw = await readFile(join(dir, f), "utf8");
    const titleMatch = raw.match(/^#\s+(.+)$/m);
    const title = titleMatch?.[1] ?? f;
    const body = raw.replace(/^#.*$/m, "").trim();
    // Split into rough paragraphs.
    const paragraphs = body.split(/\n{2,}/).map((s) => s.trim()).filter(Boolean);
    paragraphs.forEach((text, i) => {
      out.push({ file: f, title, text, pos: i });
    });
  }
  cache = out;
  return out;
}

function tokenize(s: string): string[] {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9\s\-]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length > 1);
}

/** BM25 over the paragraph corpus. Returns top-k chunks with similarity scores. */
export async function searchLocal(
  query: string,
  k = 4
): Promise<Array<{ chunk: Chunk; score: number }>> {
  const chunks = await loadChunks();
  const qTerms = tokenize(query);
  if (qTerms.length === 0) return [];

  // Build doc-frequencies for query terms.
  const docFreq = new Map<string, number>();
  for (const term of qTerms) {
    let n = 0;
    for (const c of chunks) {
      if (tokenize(c.text + " " + c.title).includes(term)) n++;
    }
    docFreq.set(term, n);
  }

  const N = chunks.length;
  const avgdl =
    chunks.reduce((s, c) => s + tokenize(c.text).length, 0) / N;
  const k1 = 1.4;
  const b = 0.75;

  const scored = chunks.map((c) => {
    const tokens = tokenize(c.title + " " + c.text);
    const dl = tokens.length;
    let s = 0;
    for (const q of qTerms) {
      const tf = tokens.filter((t) => t === q).length;
      if (tf === 0) continue;
      const df = docFreq.get(q) ?? 0;
      const idf = Math.log(1 + (N - df + 0.5) / (df + 0.5));
      const norm = tf * (k1 + 1);
      const denom = tf + k1 * (1 - b + b * (dl / avgdl));
      s += idf * (norm / denom);
    }
    return { chunk: c, score: s };
  });

  return scored
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, k);
}
