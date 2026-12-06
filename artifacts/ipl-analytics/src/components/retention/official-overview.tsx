import { Link } from "wouter";
import { ArrowRight } from "lucide-react";
import { formatPurse, type OfficialRoom, type RetentionSource } from "@/lib/retention-official-api";
import "./official.css";
import type { TeamPicks } from "@/lib/retention-api";

export function SourceLinks({sources}:{sources:RetentionSource[]}) {
  return <ul className="ret-source-links">{sources.map(s=><li key={s.url}><a href={s.url} target="_blank" rel="noreferrer">{s.publisher} ↗</a><span>{s.publishedOn}</span></li>)}</ul>;
}
export function OfficialProvenance({data}:{data:OfficialRoom}) {
  return <details className="ret-panel ret-provenance"><summary>Sources and financial notes</summary><p className="ret-small">Reviewed {new Date(data.reviewedAt).toLocaleString("en-GB")} · {data.version}</p>
    <h3>Purse evidence</h3><ul className="ret-purse-claims">{data.purse.claims.map((c,i)=><li key={i}><strong>{formatPurse(c.valueLakh)}</strong><a href={c.source.url} target="_blank" rel="noreferrer">{c.source.publisher} ↗</a></li>)}</ul>
    <p className="ret-small">Player salaries and team salary-cap debits are separate values. Purses follow the published team summary.</p>
    <ul className="ret-notes">{data.notes.map(n=><li key={n}>{n}</li>)}</ul><SourceLinks sources={data.sources}/>
  </details>;
}

export function OfficialDecisionReview({data,picks}:{data:OfficialRoom;picks?:TeamPicks}) {
  const assessments=new Map(picks?.rows.map(p=>[p.id,p])??[]);
  const departures=data.players.filter(p=>p.decision==="released").sort((a,b)=>(b.performance?.projection?.rar??-Infinity)-(a.performance?.projection?.rar??-Infinity)).slice(0,3);
  return <section className="ret-panel"><div className="ret-section-heading"><div><p className="ret-eyebrow">THE DECISIONS WORTH EXAMINING</p><h2>Retention Dilemmas</h2></div><Link className="ret-link" href={`/auction?team=${data.team}`}>Auction readiness <ArrowRight size={14}/></Link></div>
    <div className="ret-needs">{departures.map(p=>{const a=assessments.get(p.id);return <article key={p.id}><h3>{p.name}<span>Released</span></h3><p className="line-clamp-3">{a?.editorial?.rationale??a?.reason??"Review the role lost against the remaining squad and the available replacement pool."}</p><p className="ret-small">{p.performance?.projection ? `Existing projection ${p.performance.projection.rar.toFixed(2)} RAR per match · IPL ${p.performance.projection.seasonsUsed.join(" / ")}.` : ""} {p.availability.status !== "unknown" ? p.availability.note : ""}</p><Link className="ret-link" href={p.scoutUrl}>Explore replacement options <ArrowRight size={14}/></Link></article>;})}</div>
  </section>;
}
