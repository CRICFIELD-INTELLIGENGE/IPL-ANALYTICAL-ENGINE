import { Link } from "@/components/site-link";

/**
 * Replaces the old static "Auction Digital Twin" (its own player pool, guessed archetypes and fixed resilience
 * penalties). Each job it tried now lives in the shared engines, so every page shows the same numbers.
 */
export function AuctionEnginesCard({ team }: { team: string }) {
  const items: [string, string, string][] = [
    ["Who fits each need", `/ai-analyst/auction-war-room?tab=strategy&team=${team}`, "Plan A/B/C by role, from the official 2027 list, with structural alternatives and development picks kept apart."],
    ["Price ranges", `/ai-analyst/auction-war-room?tab=market&team=${team}`, "Auction Nexus Monte Carlo: likely price, buyers and order effect for every player on the list."],
    ["Squad strength and resilience", `/squad-hq/${team}?tab=builder`, "The retained squad against all ten teams, live as you add players, and the XI without each key player."],
  ];
  return (
    <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
      <h2 className="text-sm font-black uppercase tracking-wide text-white">Plan {team}'s auction</h2>
      <ul className="mt-3 grid gap-2 sm:grid-cols-3">
        {items.map(([title, href, text]) => (
          <li key={title}>
            <Link href={href} className="block h-full rounded-xl border border-white/10 bg-black/20 p-3 hover:border-amber-400/60">
              <span className="text-xs font-bold text-amber-300">{title} →</span>
              <span className="mt-1 block text-[11px] text-white/65">{text}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
