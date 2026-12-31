// Dugout v2 articles (the 1,000-article programme): index, loading and token resolution.
// Articles are served from the editorial CMS (Supabase), which returns published articles only.
// The index is loaded once before the app renders (main.tsx); bodies load per article on demand.

import type { ArticleStatus, ArticleV2, EvidenceFile, IndexEntry, PlanEntry } from "@/data/editorial/schema";
import { TOKEN_RE } from "@/data/editorial/schema";
import { fetchEditorialCms, fetchEditorialCmsAll } from "./editorial-cms-config";

import { normalizeSiteOrigin, SITE_ORIGIN as DEFAULT_SITE_ORIGIN } from "./site-seo";
export const SITE_ORIGIN = normalizeSiteOrigin(import.meta.env.VITE_SITE_ORIGIN) ?? DEFAULT_SITE_ORIGIN;

export const isVisibleStatus = (status: ArticleStatus) => status === "published";

let INDEX: IndexEntry[] = [];
let indexPromise: Promise<IndexEntry[]> | null = null;

/**
 * The static export of the published articles (scripts/export-editorial.mjs) is read first, so the site does not
 * depend on the database for reads; a missing or unreadable file resolves to null and the database is used instead.
 */
async function fetchStatic<T>(file: string): Promise<T | null> {
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}data/editorial/${file}`);
    if (!res.ok || !(res.headers.get("content-type") ?? "").includes("json")) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

/** Loads the published index; a failed load leaves the index empty and is retried on the next call. */
export function loadEditorialIndex(): Promise<IndexEntry[]> {
  indexPromise ??= fetchStatic<IndexEntry[]>("index.json")
    .then((rows) => rows ?? fetchEditorialCmsAll<IndexEntry>("editorial_index?select=*"))
    .then((rows) => (INDEX = rows.filter((e) => isVisibleStatus(e.status))))
    .catch((error) => {
      indexPromise = null;
      console.error("Dugout article index unavailable", error instanceof Error ? error.message : error);
      return INDEX;
    });
  return indexPromise;
}

export function getV2Index(): IndexEntry[] {
  return INDEX;
}
export function findV2BySlug(slug: string): IndexEntry | undefined {
  return INDEX.find((e) => e.slug === slug);
}
export function getV2ForFranchise(code: string): IndexEntry[] {
  return INDEX.filter((e) => e.franchise === code.toUpperCase());
}
export function findV2ById(id: string): IndexEntry | undefined {
  return INDEX.find((e) => e.id === id);
}

export interface LoadedArticle {
  article: ArticleV2;
  evidence: EvidenceFile;
}

export async function loadArticleV2(entry: IndexEntry): Promise<LoadedArticle | null> {
  // A network failure resolves to null, which the article view shows as its failed state.
  const staticRow = await fetchStatic<LoadedArticle>(`articles/${encodeURIComponent(entry.id)}.json`);
  const rows = staticRow ? [staticRow] : await fetchEditorialCms<LoadedArticle[]>(`editorial_article?id=eq.${encodeURIComponent(entry.id)}&select=article,evidence`).catch(() => []);
  const row = rows[0];
  if (!row?.article || !row.evidence || !isVisibleStatus(row.article.status)) return null;
  return row;
}

let planPromise: Promise<PlanEntry[]> | null = null;
/** The 1,000-title plan, loaded on demand (≈150 KB, never in the main bundle). */
export function loadPlan(): Promise<PlanEntry[]> {
  planPromise ??= import("@/data/editorial/plan/titles-1000.json").then((m) => (m.default as unknown as { entries: PlanEntry[] }).entries);
  return planPromise;
}

export type Segment =
  | { kind: "text"; text: string }
  | { kind: "ev"; id: string }
  | { kind: "src"; id: string }
  | { kind: "hyp"; id: string };

export function splitTokens(text: string): Segment[] {
  const out: Segment[] = [];
  let last = 0;
  for (const m of text.matchAll(new RegExp(TOKEN_RE.source, "gi"))) {
    if (m.index! > last) out.push({ kind: "text", text: text.slice(last, m.index) });
    out.push({ kind: m[1].toLowerCase() as "ev" | "src" | "hyp", id: m[2] });
    last = m.index! + m[0].length;
  }
  if (last < text.length) out.push({ kind: "text", text: text.slice(last) });
  return out;
}

/** Plain-text rendering (meta tags, aria labels): evidence → display value; citations and hypotheses dropped. */
export function plainText(text: string, evidence: EvidenceFile): string {
  return text
    .replace(new RegExp(TOKEN_RE.source, "gi"), (_, kind: string, id: string) => (kind.toLowerCase() === "ev" ? evidence.metrics[id]?.display ?? "" : ""))
    .replace(/\s+([.,;:])/g, "$1")
    .replace(/\s{2,}/g, " ")
    .trim();
}

export const SECTION_ROLE_LABEL: Record<string, string> = {
  hook: "The Hook",
  evidence: "The Evidence",
  tactical: "The Tactics",
  counterargument: "The Counterargument",
  verdict: "Synthesis & Outlook",
};

export const STORY_TYPE_LABEL: Record<string, string> = {
  investigation: "Featured Investigation",
  "player-story": "Player Story",
  tactical: "Tactical Intelligence",
  archive: "Historical Archive",
  explainer: "Explainer",
};
