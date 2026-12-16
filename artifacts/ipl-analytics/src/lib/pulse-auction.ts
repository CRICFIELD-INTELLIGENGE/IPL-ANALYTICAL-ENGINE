import briefing from "../../../api-server/data/auction-2027/pre-auction-briefing.json";
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiGet } from "./discovery-api";
import { usePlayerAuctions, useSquadsBySeason, usePlayerBios, type AuctionRecord, type SquadsBySeason, type PlayerBio, type SquadPlayer, playerSlug } from "./aggregates";
import { resolveTeamCode, isTeamCode } from "./team-context";
import { HUB_TEAMS } from "./ipl-2027";
import { useIpl2027Desk, type DeskSummary } from "./ipl-2027-desk";
import foundation from "@/data/auction-2026-foundation.json";
// Lot numbers, auction sets and the 79 unsold players for 2026 (Wikipedia sold tables + Olympics.com unsold list).
import lotSheet2026 from "@/data/auction-2026-lots.json";
import { isEligibleFor2027Auction } from "./ipl-2027-eligibility";
import { NOT_RECOMMENDED } from "./not-recommended";
// The official BCCI shortlist (written by api-server/scripts/auction-2027/build-registry.ts).
import officialList2027 from "@/data/auction-2027-official-list.json";

export const PULSE_TABS = ["Overview", "Live Auction", "Player Pool", "Franchises", "Retentions", "Results", "Transfers", "Knowledge Graph", "Live Blog", "Archive"] as const;
export type PulseTab = (typeof PULSE_TABS)[number];
export type PulseStatus = "registered" | "shortlisted" | "pending" | "on-block" | "sold" | "unsold" | "deferred" | "withdrawn" | "recorded";
export interface PulseLot {
  id: string; player: string; season: number; team: string | null; teamName: string | null;
  role: string; country: string | null; age: number | null; statsName: string | null; price: number | null; usd: number | null;
  base: number | null; baseUsd: number | null; status: PulseStatus; lot: number | null; set: string | null; capped: boolean | null; recordedAt: string | null; sourceUrl: string | null;
}
export interface PulseTeam {
  code: string; purchases: PulseLot[]; core: SquadPlayer[]; retained: number | null; spent: number | null; spentUsd: number | null;
  startingPurse: number | null; remaining: number | null; squad: number | null; overseas: number | null; slots: number | null;
}
export const normaliseAuctionName = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, "");
// Preserve defunct franchises instead of dropping them or assigning a modern successor.
export const pulseTeamKey = (name?: string | null) => resolveTeamCode(name) ?? (name?.trim() || null);
export function safeSource(value?: string | null): string | null { try { const url = new URL(value ?? ""); return ["https:", "http:"].includes(url.protocol) ? url.href : null; } catch { return null; } }
export function pulseMoney(lakhs: number | null | undefined, usd: number | null = null) {
  if (lakhs != null && Number.isFinite(lakhs)) return lakhs >= 100 ? `₹${(lakhs / 100).toFixed(2)} Cr` : `₹${lakhs.toLocaleString("en-IN")} L`;
  return usd != null ? new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(usd) : "Not recorded";
}
// 2008-13 sales are recorded in USD only, so sums and rankings fall back to USD when no rupee price exists.
export const lotValue = (lot: PulseLot) => lot.price ?? lot.usd;
const sumUsd = (lots: PulseLot[]) => lots.length && lots.every(lot => lot.price == null && lot.usd != null) ? lots.reduce((sum, lot) => sum + lot.usd!, 0) : null;
export function auctionAge(birthDate: string | undefined, atDate: string | undefined): number | null {
  if (!birthDate || !atDate) return null;
  const birth = new Date(birthDate), at = new Date(atDate);
  if (!Number.isFinite(birth.getTime()) || !Number.isFinite(at.getTime())) return null;
  const age = at.getUTCFullYear() - birth.getUTCFullYear() - Number(at.getUTCMonth() < birth.getUTCMonth() || at.getUTCMonth() === birth.getUTCMonth() && at.getUTCDate() < birth.getUTCDate());
  return age >= 14 && age <= 65 ? age : null;
}
export interface CanonicalPulseCoverage {
  franchises: {
    team: string;
    startingPurseLakh: number;
    spentLakh: number;
    remainingPurseLakh: number;
    acquiredCount: number;
    remainingSlots: number;
    remainingOverseasSlots: number;
  }[];
  /** Official canonical status for every player no longer "not presented" (withdrawals included). */
  players?: { srNo: number; status: "sold" | "unsold" | "withdrawn" | "deferred"; team: string | null; priceLakh: number | null }[];
}
/** Still to come under the hammer: shortlisted lots not yet presented, desk "pending" lots and deferred lots. */
const isUpcoming = (row: PulseLot) =>
  (row.status === "shortlisted" || row.status === "pending" || row.status === "deferred") &&
  (row.lot == null || !NOT_RECOMMENDED.has(row.lot));
export function buildPulseModel(season: number, records: AuctionRecord[], squads: SquadsBySeason, bios: Record<string, PlayerBio>, desk?: DeskSummary, coverage?: CanonicalPulseCoverage) {
  const historical = season !== 2027;
  const seasonSquads = squads[String(season)] ?? {};
  const byName = new Map<string, SquadPlayer>();
  for (const players of Object.values(seasonSquads)) for (const player of players) { byName.set(normaliseAuctionName(player.name), player); if (player.cricsheetName) byName.set(normaliseAuctionName(player.cricsheetName), player); }
  const bioNames = new Map<string, PlayerBio>();
  for (const [key, bio] of Object.entries(bios)) for (const name of [key, bio.playerName, bio.fullName]) if (name) bioNames.set(normaliseAuctionName(name), bio);
  const details = (name: string, role?: string | null, country?: string | null) => {
    const squad = byName.get(normaliseAuctionName(name));
    const bio = bioNames.get(normaliseAuctionName(name)) ?? (squad?.cricsheetName ? bioNames.get(normaliseAuctionName(squad.cricsheetName)) : undefined);
    return { statsName: squad?.cricsheetName ?? null, role: role || squad?.role || bio?.role || "Not recorded", country: country || squad?.country || bio?.country || null, age: auctionAge(bio?.birthDate, season === 2026 ? foundation.eventDate : undefined) };
  };
  const sheet = season === lotSheet2026.season ? lotSheet2026 : null;
  const sheetSold = new Map((sheet?.lots ?? []).filter(l => l.status === "sold").map(l => [normaliseAuctionName(l.player), l]));
  const archived: PulseLot[] = historical ? records.filter(record => record.season === season).map((record, index) => {
    const entry = sheetSold.get(normaliseAuctionName(record.player));
    return {
      id: `${season}-${playerSlug(record.player)}-${index}`, player: record.player, season,
      team: pulseTeamKey(record.teamCanonical ?? record.team), teamName: record.teamCanonical ?? record.team,
      ...details(record.player, record.role ?? entry?.role, record.country), price: record.soldLakh, usd: record.soldUsd,
      base: record.baseLakh, baseUsd: record.baseUsd, status: record.team && (record.soldLakh != null || record.soldUsd != null) ? "sold" : "recorded",
      lot: entry?.lot ?? null, set: entry?.set ?? null, capped: entry?.capped ?? null, recordedAt: null, sourceUrl: entry ? sheet!.sources.sold : null,
    };
  }) : [];
  const unsold: PulseLot[] = (sheet?.lots ?? []).filter(l => l.status === "unsold").map(l => ({
    id: `${season}-unsold-${playerSlug(l.player)}`, player: l.player, season, team: null, teamName: null,
    ...details(l.player, l.role, l.country), price: null, usd: null, base: l.baseLakh, baseUsd: null,
    status: "unsold", lot: null, set: null, capped: l.capped, recordedAt: null, sourceUrl: sheet!.sources.unsold,
  }));
  const desk2027Rows: PulseLot[] = (desk?.lots ?? [])
    .filter((lot) => lot.status === "withdrawn" || isEligibleFor2027Auction(lot.player, details(lot.player, lot.role).country, lot.status))
    .map((lot) => ({
      id: `2027-lot-${lot.lot}`, player: lot.player, season, team: resolveTeamCode(lot.team), teamName: lot.team ?? null,
      ...details(lot.player, lot.role), price: lot.priceLakhs ?? null, usd: null, base: lot.basePriceLakhs ?? null, baseUsd: null,
      status: lot.status, lot: lot.lot, set: null, capped: null, recordedAt: lot.recordedAt, sourceUrl: safeSource(lot.sourceUrl),
    }));

  // 2027: the official shortlist in list order; recorded desk results replace a row by lot number.
  const deskByLot = new Map(desk2027Rows.map((r) => [r.lot, r]));
  const official2027: PulseLot[] = historical ? [] : officialList2027.players.map((p) => {
    const d = details(p.name, p.specialism, p.country), desk = deskByLot.get(p.listSrNo);
    const base: PulseLot = {
      id: `2027-lot-${p.listSrNo}`, player: p.name, season, team: null, teamName: p.team2026 ? `IPL 2026: ${p.team2026}` : null,
      statsName: d.statsName, role: p.specialism, country: p.country, age: p.age, price: null, usd: null, base: p.reservePriceLakh, baseUsd: null,
      status: "shortlisted", lot: p.listSrNo, set: `Set ${p.setNo} · ${p.setCode}`, capped: p.cappedStatus === "Capped", recordedAt: null, sourceUrl: officialList2027.source.pdfUrl,
    };
    if (!desk && briefing.withdrawnLots.some(({ lot }) => lot === p.listSrNo)) return { ...base, status: "withdrawn", sourceUrl: briefing.sourceUrl };
    return desk ? { ...base, team: desk.team, teamName: desk.teamName, price: desk.price, status: desk.status, recordedAt: desk.recordedAt, sourceUrl: desk.sourceUrl ?? base.sourceUrl } : base;
  });
  // The canonical ledger decides availability: a withdrawn player is never "shortlisted". A recorded desk result wins
  // for sold/unsold detail; canonical sales fill in lots the desk hasn't recorded.
  const canon = new Map((coverage?.players ?? []).map((x) => [x.srNo, x]));
  for (const [i, row] of official2027.entries()) {
    const c = row.lot != null ? canon.get(row.lot) : undefined;
    if (!c) continue;
    if (c.status === "withdrawn") official2027[i] = { ...row, status: "withdrawn" };
    else if (row.status === "shortlisted") official2027[i] = { ...row, status: c.status, team: c.team, teamName: c.team, price: c.priceLakh };
  }
  const officialLots = new Set(officialList2027.players.map((p) => p.listSrNo));

  const knownNames = new Set([...official2027, ...desk2027Rows].map(row => normaliseAuctionName(row.player)));
  const unnumberedAdditions: PulseLot[] = briefing.additions
    .filter(player => !knownNames.has(normaliseAuctionName(player.name)))
    .map(player => ({
      id: "2027-added-" + normaliseAuctionName(player.name), player: player.name, season,
      team: null, teamName: null, ...details(player.name, player.role, player.country),
      price: null, usd: null, base: null, baseUsd: null, status: "shortlisted",
      lot: null, set: null, capped: null, recordedAt: null, sourceUrl: briefing.sourceUrl,
    }));
  const rows: PulseLot[] = historical
    ? [...archived, ...unsold].sort((a, b) => (a.lot ?? Infinity) - (b.lot ?? Infinity))
    : [...official2027, ...desk2027Rows.filter((r) => r.lot == null || !officialLots.has(r.lot)), ...unnumberedAdditions];
  const purchases = rows.filter(row => row.status === "sold");
  const ranked = [...purchases].sort((a, b) => (lotValue(b) ?? -1) - (lotValue(a) ?? -1) || a.player.localeCompare(b.player));
  const teamKeys = historical && season !== 2026
    ? [...new Set([...Object.keys(seasonSquads).map(pulseTeamKey), ...purchases.map(row => row.team)].filter((key): key is string => key != null))]
    : [...HUB_TEAMS];
  const teams: PulseTeam[] = teamKeys.map(code => {
    const bought = purchases.filter(row => row.team === code);
    const roster = Object.entries(seasonSquads).find(([name]) => pulseTeamKey(name) === code)?.[1] ?? [];
    const core = historical ? roster.filter(player => player.acquisition === "retained") : (desk?.retentions ?? []).filter(player => player.team === code && player.decision === "retained").map(player => ({ name: player.player, cricsheetName: null, country: details(player.player).country, role: details(player.player).role, acquisition: "retained" as const, priceLakh: player.priceLakhs ?? null, priceUsd: null, priceDisplay: player.priceLakhs == null ? null : pulseMoney(player.priceLakhs), played: false }));
    const official = season === 2026 && isTeamCode(code) ? foundation.teams[code] : null;
    const deskTeam = !historical ? desk?.teams.find(team => team.team === code) : undefined;
    const covTeam = !historical ? coverage?.franchises.find(team => team.team === code) : undefined;
    const spent = covTeam ? covTeam.spentLakh : (bought.every(player => player.price != null) ? bought.reduce((sum, player) => sum + player.price!, 0) : null);
    const startingPurse = covTeam?.startingPurseLakh ?? official?.startingPurseLakhs ?? deskTeam?.startPurseLakhs ?? null;
    const retained = official?.retained ?? (core.length ? core.length : (covTeam ? Math.max(0, 25 - covTeam.remainingSlots - covTeam.acquiredCount) : null));
    const squad = covTeam ? (25 - covTeam.remainingSlots) : (retained == null ? null : retained + bought.length);
    const overseas = covTeam ? (8 - covTeam.remainingOverseasSlots) : (official && bought.every(player => player.country) ? official.overseasRetained + bought.filter(player => player.country !== "India").length : null);
    const remaining = covTeam ? covTeam.remainingPurseLakh : (startingPurse != null && spent != null ? startingPurse - spent : null);
    const slots = covTeam ? covTeam.remainingSlots : (official && squad != null ? Math.max(0, foundation.maxSquad - squad) : null);
    return { code, purchases: bought, core, retained, spent, spentUsd: sumUsd(bought), startingPurse, remaining, squad, overseas, slots };
  });
  const spent = purchases.length && purchases.every(player => player.price != null) ? purchases.reduce((sum, player) => sum + player.price!, 0) : null;
  return { historical, season, rows, purchases, ranked, teams, spent, spentUsd: sumUsd(purchases), sold: purchases.length, unsold: rows.filter(row => row.status === "unsold").length, pending: rows.filter(isUpcoming).length, onBlock: rows.find(row => row.status === "on-block"), upcoming: rows.filter(isUpcoming).sort((a, b) => (a.lot ?? Infinity) - (b.lot ?? Infinity)), foundation: season === 2026 ? foundation : null };
}
export interface PulseIntelResponse {
  mode: "official";
  stateMeta: {
    stateVersion: string;
    officialHash: string;
    lastConfirmedUpdate: string | null;
    latestEventSeq: number;
  };
  auctionStarted: boolean;
  auctionCompleted: boolean;
  lastConfirmedUpdate: string | null;
  onBlockIntel: {
    srNo: number;
    name: string;
    setCode: string;
    setNo: number;
    country: string;
    overseas: boolean;
    role: string;
    basePriceLakh: number;
    status: string;
    currentBidLakh: number | null;
    currentBidder: string | null;
    expectedRangeLakh: [number, number];
    expectedMedianLakh: number;
    competitionIntensity: "High" | "Moderate" | "Low" | "Minimal";
    likelyBidders: { team: string; classification: string; demandLevel: string; strategicCeilingLakh: number; reason: string }[];
    keyReasons: string[];
  } | null;
  postSaleIntel: {
    srNo: number;
    name: string;
    setCode: string;
    team: string;
    priceLakh: number;
    expectedMedianLakh: number;
    expectedRangeLakh: [number, number];
    priceDeltaLakh: number;
    assessment: "Value Buy" | "Fair Market" | "Strategic Premium" | "Above Projection";
    mandateFulfilled: string | null;
    teamPurseAfterLakh: number;
    teamSlotsAfter: number;
    affectedRivals: {
      team: string;
      nextBestAlternative: { srNo: number; name: string; setCode: string; expectedMarketLakh: number } | null;
    }[];
  }[];
  franchiseIntel: {
    team: string;
    startingPurseLakh: number;
    spentLakh: number;
    remainingPurseLakh: number;
    acquiredCount: number;
    remainingSlots: number;
    remainingOverseasSlots: number;
    fulfilledRoles: string[];
    unresolvedRoles: string[];
    activeRouteLabel: string;
    nextRelevantSet: string | null;
    recruitmentDirection: string;
    acceleratedOutlook: string;
    topNextTargets: {
      srNo: number;
      name: string;
      setCode: string;
      expectedMarketLakh: number;
      strategicCeilingLakh: number;
      decision: string;
    }[];
  }[];
  marketIntel: {
    roleDemand: { role: string; availableCount: number; openMandatesAcrossLeague: number; scarcityLevel: "Critical" | "Tight" | "Balanced" | "Deep" }[];
    mostContestedUpcoming: {
      srNo: number;
      name: string;
      setCode: string;
      setNo: number;
      expectedRangeLakh: [number, number];
      expectedMedianLakh: number;
      biddersCount: number;
      topBidders: string[];
      competitionIntensity: string;
    }[];
  };
  recentLog: { eventId: string; eventType: string; srNo?: number; team?: string; priceLakh?: number; timestamp: string; source: string }[];
}

export function usePulseAuction(season: number) {
  const archive = usePlayerAuctions(), squads = useSquadsBySeason(), bios = usePlayerBios();
  const desk = useIpl2027Desk(season === 2027 ? 10_000 : false);
  const coverageQ = useQuery({
    queryKey: ["pulse-canonical-coverage"],
    queryFn: () => apiGet<CanonicalPulseCoverage>("/api/auction-plan/pulse-coverage"),
    enabled: season === 2027,
    staleTime: 5_000,
    refetchInterval: season === 2027 ? 10_000 : false,
    placeholderData: (prev) => prev,
  });
  const intelQ = useQuery({
    queryKey: ["pulse-canonical-intel"],
    queryFn: () => apiGet<PulseIntelResponse>("/api/auction-plan/pulse-intel"),
    enabled: season === 2027,
    staleTime: 5_000,
    refetchInterval: season === 2027 ? 10_000 : false,
    placeholderData: (prev) => prev,
  });
  const model = useMemo(() => buildPulseModel(season, archive.data ?? [], squads.data ?? {}, bios.data ?? {}, desk.data, coverageQ.data), [season, archive.data, squads.data, bios.data, desk.data, coverageQ.data]);
  return {
    model,
    archive,
    squads,
    desk,
    coverage: coverageQ.data,
    intel: intelQ.data,
    isStale: season === 2027 && (desk.isError || coverageQ.isError || intelQ.isError),
    lastRefreshedAt: Math.max(desk.dataUpdatedAt || 0, coverageQ.dataUpdatedAt || 0, intelQ.dataUpdatedAt || 0) || null,
    loading: season === 2027 ? desk.isLoading : archive.isLoading,
    error: season === 2027 ? desk.isError : archive.isError,
    seasons: [...new Set((archive.data ?? []).map(row => row.season))].sort((a, b) => b - a),
  };
}
export type PulseModel = ReturnType<typeof buildPulseModel>;
