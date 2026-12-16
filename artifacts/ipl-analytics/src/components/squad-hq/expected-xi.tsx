import { useQuery } from "@tanstack/react-query";
import { panel, Title } from "./hq-shared";

type Data = { feasible: boolean; message: string | null; impactPlayer: string | null; unrated: string[]; xi: { name: string; role: string; overseas: boolean; keeper: boolean; signed: boolean }[] };

export function ExpectedXi({ team }: { team: string }) {
  const { data: file } = useQuery({ queryKey: ["squad-hq", "expected-xi"], queryFn: async () => (await fetch(`${import.meta.env.BASE_URL}data/expected-xi.json`)).json() as Promise<{ builtAt: string; teams: Record<string, Data | null> }> });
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
              {p.name} {p.overseas ? "✈" : ""} <span className="text-white/45">{p.keeper ? "wk" : p.role}{p.signed ? " · new" : ""}</span>
            </li>
          ))}
        </ol>
      ) : <p className="mt-2 text-[12px] text-amber-300">{data.message}</p>}
      <p className="mt-2 text-[11px] text-white/45">
        Picked from the retained players and auction signings (as of {new Date(file.builtAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}) on IPL record, with core starters kept in. Highlighted names were bought at this auction.
        {data.unrated.length > 0 && ` No IPL record, so not rated: ${data.unrated.join(", ")}.`}
      </p>
    </section>
  );
}
