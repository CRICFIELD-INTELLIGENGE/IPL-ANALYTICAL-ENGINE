import { useMemo, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@/components/site-link";
import { assurance as A } from "@workspace/arcade-rules";
import { apiGet } from "@/lib/discovery-api";
import "./recruitment-assurance.css";
const money=(n:number)=>"₹"+(n/100).toFixed(2)+" Cr";
const percent=(n:number|null)=>n==null?"Not assessable":n+"%";
function Table({columns,rows,label}:{columns:string[];rows:ReactNode[][];label:string}) {
  return <div className="assurance-table-scroll" tabIndex={0} role="region" aria-label={label}><table><caption className="sr-only">{label}</caption><thead><tr>{columns.map(c=><th scope="col" key={c}>{c}</th>)}</tr></thead><tbody>{rows.length?rows.map((r,i)=><tr key={i}>{r.map((v,j)=><td key={j}>{v}</td>)}</tr>):<tr><td colSpan={columns.length}>No applicable records in this auction state.</td></tr>}</tbody></table></div>;
}
const playerLink=(id:number,name:string)=><Link href={"/scout?p="+id}>{name} ↗</Link>;
export function RecruitmentAssurance({team:controlled,onTeamChange,events=[],currentId,bidLakh,scenarioLabel="Private auction scenario",compact=false,initialTeams,replaceOfficialEvents=false,live=false}:{team?:string;onTeamChange?:(team:string)=>void;events?:A.Event[];currentId?:number;bidLakh?:number;scenarioLabel?:string;compact?:boolean;initialTeams?:A.Team[];replaceOfficialEvents?:boolean;/** Live room: only the scenario label, headline numbers and current-player decision. */live?:boolean}) {
  const [completedSet,setCompletedSet]=useState(0);
  const [localTeam,setLocalTeam]=useState("MI"),[config,setConfig]=useState<A.Config>(A.DEFAULT_CONFIG),[radarLimit,setRadarLimit]=useState(20);
  const team=controlled??localTeam;
  const q=useQuery({queryKey:["recruitment-assurance-input"],queryFn:()=>apiGet<A.Input>("/api/auction-plan/assurance/input"),staleTime:30_000,refetchInterval:60_000,retry:1});
  const evaluated=useMemo(()=>{if(!q.data)return null;try{return {report:A.evaluate({...q.data,teams:initialTeams??q.data.teams,officialEvents:replaceOfficialEvents?[]:q.data.officialEvents},team,[...events,...(completedSet ? [{type:"set_closed" as const,setNo:completedSet}] : [])],config,currentId,bidLakh),error:null};}catch(error){return {report:null,error:error instanceof Error?error.message:"Invalid auction scenario"};}},[q.data,team,events,config,currentId,bidLakh,initialTeams,replaceOfficialEvents,completedSet]);
  if(q.isError||evaluated?.error)return <section className="recruitment-assurance" role="alert"><h2>Recruitment Assurance</h2><p>{evaluated?.error??"Assurance data could not load. Existing auction tools remain available."}</p><button onClick={()=>{void q.refetch();}}>Retry</button></section>;
  if(!evaluated?.report)return <section className="recruitment-assurance" aria-busy="true"><h2>Recruitment Assurance</h2><p>Loading the official pool and franchise requirements…</p></section>;
  const r=evaluated.report,s=r.summary;
  const scenario=events.length>0||completedSet>0;
  const update=(key:keyof A.Config,value:number)=>{try{setConfig(A.settings({...config,[key]:value}));}catch{/* Keep last valid settings while editing. */}};
  return <section className="recruitment-assurance" aria-label="Recruitment Assurance Tracker">
    {live?null:<header className="assurance-heading"><div><p className="assurance-eyebrow">{scenario?scenarioLabel:"Official results · current published state"}</p><h2>Recruitment Assurance <span>Tracker</span></h2><p>Win the right battles. Protect the rest of your squad.</p></div><label>Franchise<select value={team} onChange={e=>onTeamChange?onTeamChange(e.target.value):setLocalTeam(e.target.value)}>{q.data!.teams.map(t=><option key={t.code}>{t.code}</option>)}</select></label></header>}
    <div className="assurance-metrics" aria-live="polite">
      {!live&&<div><span>Essential departments covered</span><strong>{percent(s.coveragePct)}</strong><small>{s.covered} of {s.essential} P0/P1 departments · aim {Math.round(config.essentialTarget*100)}%</small></div>}
      <div><span>Plan A within covered roles</span><strong>{percent(s.planASuccessPct)}</strong><small>{s.planASecured} first-choice acquisitions · aim {Math.round(config.planATarget*100)}%</small></div>
      <div><span>Strategy status</span><strong className="assurance-health">{r.status}</strong><small>{r.phase} window · {s.slots} squad / {s.overseasSlots} overseas slots left</small></div>
    </div>
    {!live&&<>
    <p className="assurance-note">{r.rules.cutoffStatus}. Initial window: list numbers 1–{config.regularCutoff}. <a href={r.rules.cutoffSource} target="_blank" rel="noreferrer">Procedure source ↗</a> Targets guide decisions; they never require exceeding a safe bid ceiling.</p>
    <details className="assurance-settings"><summary>Strategy settings &amp; evidence</summary><div className="assurance-settings-grid"><label>Completed set (private what-if)<input type="number" min="0" max="39" value={completedSet} onChange={e=>{const v=Number(e.target.value);if(Number.isInteger(v)&&v>=0&&v<=39)setCompletedSet(v);}} /></label>
      <label>Initial window ends at<input type="number" min="0" max="300" value={config.regularCutoff} onChange={e=>update("regularCutoff",Number(e.target.value))}/></label>
      <label>Essential coverage aim (%)<input type="number" min="0" max="100" value={Math.round(config.essentialTarget*100)} onChange={e=>update("essentialTarget",Number(e.target.value)/100)}/></label>
      <label>Plan A success aim (%)<input type="number" min="0" max="100" value={Math.round(config.planATarget*100)} onChange={e=>update("planATarget",Number(e.target.value)/100)}/></label>
      <label>Maximum scarcity premium (%)<input type="number" min="0" max="100" value={Math.round(config.scarcityPremium*100)} onChange={e=>update("scarcityPremium",Number(e.target.value)/100)}/></label>
    </div><p>{r.rules.note}</p><p>P0 critical structure · P1 high priority · P2 backup/tactical flexibility · P3 development. Plan A first choice · B strong alternative · C compromise · D emergency/development. Preferences stay frozen after losses. Attributions use one acquisition per department.</p><a href={r.rules.poolSource} target="_blank" rel="noreferrer">Official pool source ↗</a></details>
    <details open={!compact}><summary>Priority Recruitment Assurance Matrix</summary>
      <Table label="Priority Recruitment Assurance Matrix" columns={["Department","Priority","Original Plan A","Plan B / C / D","Acquisition","Status / next move"]} rows={r.departments.map(d=>[d.role+(d.protectsCore?" · core cover":""),d.priority,d.originalPlanA?playerLink(d.originalPlanA.id,d.originalPlanA.name):"No evidenced first choice",(["B","C","D"] as const).map(plan=><div key={plan}>Plan {plan}: {d.preferenceLadder.find(x=>x.preference===plan)?.name??"None evidenced"}</div>),d.acquired?<>Plan {d.acquired.preference} · {playerLink(d.acquired.id,d.acquired.name)}</>:"Pending",d.action])}/>
    </details>
    <details><summary>First {config.regularCutoff} Players Execution Plan</summary><p>Feasible indicative commitment {money(s.earlyCommitmentLakh)}. Protect at least {s.protectedSlots} completion slots and {s.protectedOverseasSlots} later overseas slots. Commitments are alternatives to current balances, not additional reservations.</p>
      <Table label="Initial window execution" columns={["Department","Priority","Target","Set","Indicative spend","Execution"]} rows={r.execution.map(e=>[e.department,e.priority,e.target??"No feasible early pick",e.set??"—",money(e.commitLakh),e.action])}/>
    </details>
    <details><summary>Set-Wise Investment and Aggression Matrix</summary><Table label="Set investment" columns={["Official set","Departments","Indicative commitment","Aggression"]} rows={r.setInvestment.map(x=>[x.set,x.departments.join("; "),money(x.commitLakh),x.actions.join("; ")])}/></details>
    <details><summary>Plan A/B/C Recruitment Progress</summary><p>Plan A {s.planASecured} · Plan B {s.planB} · Plan C {s.planC}. Core-protection department coverage: {percent(s.coreProtectionPct)}.</p><Table label="Acquired recruitment preference" columns={["Department","Preference secured","Player","Price"]} rows={r.departments.filter(d=>d.acquired).map(d=>[d.role,"Plan "+d.acquired!.preference,d.acquired!.name,money(d.acquired!.priceLakh)])}/><p>First-XI contribution proxy: {s.firstXiGain==null?"Not assessable":s.firstXiGain.toFixed(2)+" runs/match"}. {s.firstXiNote}.</p></details>
    <details><summary>Rival Effective Purchasing Power</summary><p>Effective purse excludes protected structural and core-cover floors. It is not a prediction of a rival's maximum bid.</p><Table label="Rival effective purchasing power" columns={["Rival","Purse","Protected","Flexible buying power","Current-player bid power","Slots / OS","Missed Plan A","Urgency"]} rows={r.rivals.map(t=>[t.team,money(t.purseLakh),money(t.protectedLakh),money(t.effectiveLakh),t.currentBidPowerLakh==null?"Select a nominated player":money(t.currentBidPowerLakh),t.slots+" / "+t.overseasSlots,t.missedPlanA,t.urgency])}/></details>
    <details><summary>Accelerated Round Common-Pool Radar</summary><p>Model interest is inferred from open roles, evidence, affordability and slots. Franchise-submitted shortlists are unavailable. No nomination probabilities are published.</p><Table label="Accelerated common pool" columns={["Player","Set","Presentation status","Model interest","Reserve"]} rows={r.radar.slice(0,radarLimit).map(p=>[playerLink(p.id,p.name),p.set,p.status,p.interestedTeams.join(", ")||"No current fit",money(p.reserveLakh)])}/>{radarLimit<r.radar.length&&<button onClick={()=>setRadarLimit(v=>v+20)}>Show 20 more players ({r.radar.length} total)</button>}</details>
    <details><summary>Future Nomination Risk</summary><Table label="Future nomination risk" columns={["Department","Risk","Comparable later options","Waiting opportunity cost"]} rows={r.departments.filter(d=>!d.acquired||d.needsUpgrade).map(d=>[d.role,d.risk,d.laterComparable.map(x=>x.name+" · "+x.nomination).join("; ")||"None evidenced",d.waitingCost?d.waitingCost.qualityGapIfBestLost+" fit points lost if the best target disappears; "+(d.waitingCost.laterNominationConfirmed?"later nomination confirmed":"later nomination not confirmed"):"No evidenced comparison"])}/></details>
    <details><summary>Strategy Health and Live Pivot Recommendations</summary><p>{r.flags.join(" · ")}. Purse left {money(s.purseLakh)} · protected floors {money(s.protectedLakh)} · spent {money(s.spentLakh)} ({percent(s.purseUtilizationPct)}).</p><Table label="Live pivot recommendations" columns={["Department","Priority","Recommendation","Reason"]} rows={r.pivots.map(p=>[p.role,p.priority,p.action,p.reason])}/></details>
    </>}
    {currentId!=null&&<details open><summary>Current player: bid, wait or withdraw</summary><Table label="Current nominated player decisions" columns={["Department","Preference","Bid ceiling","Scarcity allowance","Action"]} rows={r.departments.flatMap(d=>d.recommendations.filter(x=>x.id===currentId).map(x=>[d.role,"Plan "+x.preference,money(x.ceilingLakh),money(x.premiumLakh),x.action]))}/></details>}
    <nav aria-label="Connected recruitment tools"><Link href={"/squad-hq/"+team}>Squad HQ ↗</Link><Link href={"/scout?team="+team}>Scout Lab ↗</Link><Link href={"/ai-analyst/auction-nexus?tab=live&team="+team}>Auction War Room ↗</Link><Link href={"/mock-auction?team="+team}>Auction Arena ↗</Link></nav>
  </section>;
}
/** Headline assurance numbers for one franchise in the official state (shares the tracker's cached input). */
export function useAssuranceSummary(team:string) {
  const q=useQuery({queryKey:["recruitment-assurance-input"],queryFn:()=>apiGet<A.Input>("/api/auction-plan/assurance/input"),staleTime:30_000,refetchInterval:60_000,retry:1});
  return useMemo(()=>{if(!q.data)return null;try{return A.evaluate(q.data,team,[],A.DEFAULT_CONFIG);}catch{return null;}},[q.data,team]);
}
