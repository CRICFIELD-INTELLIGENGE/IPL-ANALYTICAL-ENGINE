// Loads the role showcase snapshot; kept apart from showcase.ts so its logic can run under node tests.
import { useQuery } from "@tanstack/react-query";
import type { Showcase } from "./showcase";

export const useShowcase = () => useQuery({
  queryKey: ["auction-showcase"], staleTime: Infinity,
  queryFn: async () => { const r = await fetch(`${import.meta.env.BASE_URL}data/auction-showcase.json`); if (!r.ok) throw new Error("Player showcase is not available"); return (await r.json()) as Showcase; },
});
