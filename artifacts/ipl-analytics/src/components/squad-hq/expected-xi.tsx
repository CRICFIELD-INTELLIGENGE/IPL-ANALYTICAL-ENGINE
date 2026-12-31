import { useQuery } from "@tanstack/react-query";
import { panel, Title } from "./hq-shared";

type Data = { feasible: boolean; message: string | null; impactPlayer: string | null; unrated: string[]; xi: { name: string; role: string; overseas: boolean; keeper: boolean; signed: boolean; otherT20?: boolean }[]; balanced?: boolean };

export function ExpectedXi({ team }: { team: string }) {
  const { data: file } = useQuery({ queryKey: ["squad-hq", "expected-xi"], queryFn: async () => (await fetch(`${import.meta.env.BASE_URL}data/expected-xi.json`, { cache: "no-cache" })).json() as Promise<{ builtAt: string; teams: Record<string, Data | null> }> });
  const data = file?.teams[team];
  if (!data) return null;
  return (
    <section className={panel} aria-label="Expected playing XI after the auction">
      <Title right={data.impactPlayer ? <span className="text-[11px] text-white/55">Impact player: {data.impactPlayer}</span> : undefined}>Expected XI · IPL 2027 squad ({team})</Title>
      {data.feasible ? (
        <ol className="mt-2 grid gap-1.5 sm:grid-cols-2 lg:grid-cols-4 text-[11px]">
          {data.xi.map((p, i) => (
            <li key={p.name} className={`truncate rounded-md border px-2 py-1 text-white/85 ${p.signed ? "border-emerald-400/50 bg-emerald-500/[0.08]" : "border-white/10 bg-black/20"}`}>
              <span className="mr-1 font-mono text-white/40">{i + 1}.</span>
              {p.name} {p.overseas ? "✈" : ""} <span className="text-white/45">{p.keeper ? "wk" : p.role}{p.signed ? " · new" : ""}{p.otherT20 ? " · other T20" : ""}</span>
            </li>
          ))}
        </ol>
      ) : <p className="mt-2 text-[12px] text-amber-300">{data.message}</p>}
      <p className="mt-2 text-[11px] text-white/45">
        Picked from the retained players and auction signings (as of {new Date(file.builtAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}) by batting position and bowling balance, with core starters and ₹10 Cr+ buys kept in. IPL players are rated on IPL record; “other T20” players on their cricket outside the IPL, discounted for level, so treat those as less certain. Highlighted names were bought at this auction.
        {data.balanced === false && " This squad cannot meet the full shape (2 spinners, 3 pacers, 6 bowlers), so it was relaxed."}
        {data.unrated.length > 0 && ` No match record on file, so not rated: ${data.unrated.join(", ")}.`}
      </p>
    </section>
  );
}
