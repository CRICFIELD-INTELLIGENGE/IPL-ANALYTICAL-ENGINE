import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiGet } from "./discovery-api";

type Live = { teams: { team: string; purseLakh: number; slots: number; overseasSlots: number; signed: number }[] };

/** The nexus snapshot holds pre-auction purses and squads; lay the recorded signings over it. */
export function useLiveTeams<T extends { teams: { team: string; purseLakh: number; slots: number; overseasSlots: number; squad: number }[] }>(n: T | undefined): T | undefined {
  const { data } = useQuery({ queryKey: ["auction", "plan-vs-actual"], queryFn: () => apiGet<Live>("/api/auction-plan/plan-vs-actual"), refetchInterval: 20_000 });
  return useMemo(() => {
    if (!n || !data) return n;
    const live = new Map(data.teams.map((t) => [t.team, t]));
    return { ...n, teams: n.teams.map((t) => { const l = live.get(t.team); return l ? { ...t, purseLakh: l.purseLakh, slots: l.slots, overseasSlots: l.overseasSlots, squad: t.squad + l.signed } : t; }) };
  }, [n, data]);
}
