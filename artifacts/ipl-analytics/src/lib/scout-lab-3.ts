// Client for Scout Lab 3.0 (/api/auction-2027/scout/*). Shapes mirror services/scout-lab/service.ts.
import { apiGet } from "./discovery-api";
import type { RegistryRow, Dossier } from "./auction-2027-registry";

export const TEAMS = ["CSK", "DC", "GT", "KKR", "LSG", "MI", "PBKS", "RCB", "RR", "SRH"] as const;
export type Team = (typeof TEAMS)[number];
export type IdentityClass = "verified" | "high_confidence" | "ambiguous" | "unmatched";
export type FfiStatus = "full" | "partial" | "insufficient";
export const MODES = [
  ["sets", "Auction Sets"], ["roles", "Tactical Roles"], ["fit", "Franchise Fit"], ["form", "Recent Form"],
  ["pressure", "Pressure"], ["domestic", "Domestic Radar"], ["moneyball", "Moneyball"], ["strategy", "Strategy"],
] as const;
export type Mode = (typeof MODES)[number][0];
export const GROUPS = ["batter", "wicketkeeper", "all-rounder", "pace", "spin"] as const;

export interface TeamState { team: Team; slots: number; overseasSlots: number; retained: number; purseLakh: number | null; purseStatus: string; purseSource: string | null; needs: { role: string; remaining: number; departures: number; priority: string }[]; mandates: { id: string; role: string; priority: string; overseas: boolean }[] }
export interface SetInfo { setCode: string; setNo: number; players: number; overseas: number; capped: number; roles: Record<"BAT" | "WK" | "AR" | "BOWL", number>; byStatus: Record<"Capped" | "Associate" | "Uncapped", Record<"BAT" | "WK" | "AR" | "BOWL", number>>; firstSrNo: number }
export interface Overview {
  version: string; registryBuiltAt: string; cutoff: string; source: { title: string; publisher: string; articleUrl: string; pdfUrl: string; pdfSha256: string; retrievedAt: string };
  warehouse: { name: string; lastIngest: string };
  counts: { players: number; sets: number; indian: number; overseas: number; slots: number; overseasSlots: number };
  identity: Record<IdentityClass, number>; coverage: Record<string, number>; auction: { sold: number; recorded: number };
  teams: (TeamState & { strength: number | null; candidates: Record<string, number> })[]; mandate: TeamState;
  scarcity: { group: string; teamsNeeding: string[]; departures: number; supply: number; evidencedSupply: number; index: number | null }[];
  sets: SetInfo[];
  method: { weights: Record<string, number>; formGate: { battingInnings: number; bowlingBalls: number }; impactReference: number; pressureGate: { minBalls: number; minMatches: number };
    priceValidation: { model: string; holdoutSeasons: number[]; maeCr: number; medianAeCr: number; interval: { nominal: number; measured: number } } | null };
}
type Win = { m: number; runs: number; sr: number | null; wk: number; eco: number | null } | null;
export interface ScoutRow extends RegistryRow {
  identityClass: IdentityClass; ffi: { score: number | null; status: FfiStatus; parts: Record<"need" | "impact" | "form" | "pressure", number | null> };
  feasibility: "feasible" | "blocked" | "unverified"; formScore: number | null; pressureScore: number | null;
  windows: Record<"last5" | "last10" | "last20" | "days180" | "career", Win>;
  price: { reserveLakh: number; marketLakh: number | null; lastPaid: { season: number; team: string; paidLakh: number } | null; basis: "market" | "reserve" };
  valuePerCr: number | null;
  /** Canonical valuation (api-server auction-2027/valuation.ts): the same price every page shows. sold is not validated. */
  valuation?: { ability: number | null; form: number | null; priceLakh: number; low: number; high: number; basis: "model" | "editorial" | "simulation" | "reserve"; upsideLakh: number; sold: number; profile: string; availability: string; reliability: string; why: string };
}
export interface CandidatePage { version: string; team: Team; total: number; page: number; pageSize: number; pages: number; rows: ScoutRow[] }
export interface FfiDetail { score: number | null; status: FfiStatus; coverage: string; components: { key: string; weight: number; score: number | null; detail: string; source: string }[] }
export interface ScoutDossier {
  version: string; team: Team; player: Dossier["player"] & { form: (Dossier["player"]["form"] & { windows: Record<string, NonNullable<Dossier["player"]["form"]>["windows"]["last5"]> }) | null };
  identityClass: IdentityClass; auction: RegistryRow["auction"];
  scores: { form: { score: number; basis: string } | null; pressure: { score: number; basis: string } | null; formReason: string; pressureReason: string };
  ffi: Record<Team, FfiDetail>; feasibility: Record<Team, { status: string; reasons: string[] }>;
  verdict: { label: string; statements: { text: string; source: string }[] };
  value: { reserveLakh: number; model: { lakh: number; low: number; high: number; label: string; factors: { label: string; percent: number }[] } | null; noModelReason: string | null;
    history: { season: number; team: string; paidLakh: number; predictedLakh: number }[]; validation: Overview["method"]["priceValidation"] };
  alternatives: { listSrNo: number; name: string; setCode: string; ffi: number; ffiStatus: FfiStatus; price: { lakh: number; basis: string }; cheaper: boolean }[];
}
export interface Target { roleFit?: number | null; group?: string | null; groupLabel?: string | null; pathway?: string | null; listSrNo: number; name: string; overseas: boolean; setCode: string; setNo: number; ffi: number | null; ffiStatus: FfiStatus; priceLakh: number; priceBasis: "market" | "reserve"; feasibility: string }
export interface Strategy { version: string; team: TeamState; plans: { mandateId: string; need: string; priority: string; deployment: string; planA: Target[]; planB: Target[]; planC: Target[]; alternatives?: Target[] }[]; totals: Record<"planA" | "planB" | "planC", number>; sets: SetInfo[]; note: string }
export interface Heatmap { version: string; teams: Team[]; rows: { listSrNo: number; name: string; setCode: string; role: string; cells: ([number, number] | null)[] }[] }

const B = "/api/auction-2027/scout";
const qs = (o: Record<string, unknown>) => { const s = new URLSearchParams(); for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== "" && v !== null && v !== false) s.set(k, String(v)); return s.toString(); };
export const fetchOverview = (team: Team) => apiGet<Overview>(`${B}/overview?team=${team}`);
export const fetchCandidates = (team: Team, f: Record<string, unknown>) => apiGet<CandidatePage>(`${B}/candidates?${qs({ team, pageSize: 300, ...f })}`);
export const fetchScoutDossier = (sr: number, team: Team) => apiGet<ScoutDossier>(`${B}/player/${sr}?team=${team}`);
export const fetchStrategy = (team: Team) => apiGet<Strategy>(`${B}/strategy?team=${team}`);
export const fetchHeatmap = () => apiGet<Heatmap>(`${B}/heatmap`);

export const ID_LABEL: Record<IdentityClass, string> = { verified: "Verified", high_confidence: "High confidence", ambiguous: "Ambiguous", unmatched: "Unmatched" };
export const crore = (lakh: number) => (lakh >= 100 ? `₹${(lakh / 100).toFixed(lakh % 100 ? 2 : 0)} Cr` : `₹${Math.round(lakh)} L`);
