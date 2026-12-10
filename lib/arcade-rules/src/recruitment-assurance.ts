/** Quality-first recruitment assurance. Pure, deterministic and shared by real/scenario/Arena views.
 * Scores and nomination categories are planning heuristics, never validated probabilities.
 */
export type Priority = "P0" | "P1" | "P2" | "P3";
export type Preference = "A" | "B" | "C" | "D";
export interface Config {
  regularCutoff: number; essentialTarget: number; planATarget: number;
  scarcityPremium: number; comparableGap: number; minBidLakh: number; minSquad: number;
}
export const DEFAULT_CONFIG: Config = { regularCutoff: 87, essentialTarget: .6, planATarget: .5, scarcityPremium: .25, comparableGap: 8, minBidLakh: 30, minSquad: 18 };
export const PRIORITIES: Record<Priority, string> = { P0: "Critical structural requirement", P1: "High-priority requirement", P2: "Backup / tactical flexibility", P3: "Development / opportunity" };
export interface Player { id: number; name: string; set: string; setNo: number; overseas: boolean; reserveLakh: number; expectedLakh: number }
export interface Target { id: number; preference: Preference; quality: number; evidence: "record" | "profile"; xiGain: number | null; ceilingLakh: number | null }
export interface Department { id: string; team: string; role: string; priority: Priority; overseas: boolean; protectsCore: boolean; targets: Target[] }
export interface Team { code: string; purseLakh: number; squad: number; overseas: number }
export type Event =
  | { type: "sold"; id: number; team: string; priceLakh: number; departmentId?: string }
  | { type: "unsold" | "withdrawn" | "skipped"; id: number }
  | { type: "nominated"; ids: number[] }
  | { type: "set_closed"; setNo: number }
  | { type: "phase"; phase: "regular" | "accelerated" | "complete" };
export interface Input { version: string; players: Player[]; teams: Team[]; departments: Department[]; officialEvents: Event[]; rules: { cutoffStatus: string; cutoffSource: string; poolSource: string; note: string } }
export class AssuranceError extends Error {}
const weight = { P0: 4, P1: 3, P2: 2, P3: 1 };
const pct = (n: number, d: number) => d ? Math.round(n / d * 1000) / 10 : null;
export function settings(patch: Partial<Config> = {}): Config {
  const c = { ...DEFAULT_CONFIG, ...patch };
  if (!Number.isInteger(c.regularCutoff) || c.regularCutoff < 0 || c.regularCutoff > 282) throw new AssuranceError("Initial window must be 0–282");
  for (const key of ["essentialTarget","planATarget","scarcityPremium"] as const) if (!Number.isFinite(c[key]) || c[key] < 0 || c[key] > 1) throw new AssuranceError("Strategic targets and premium must be 0–1");
  if (!Number.isFinite(c.comparableGap) || c.comparableGap < 0 || c.comparableGap > 100 || !Number.isFinite(c.minBidLakh) || c.minBidLakh <= 0 || !Number.isInteger(c.minSquad) || c.minSquad < 0 || c.minSquad > 25) throw new AssuranceError("Invalid assurance settings");
  return c;
}
export function evaluate(input: Input, selected: string, scenario: Event[] = [], patch: Partial<Config> = {}, nominatedId?: number, bidLakh?: number) {
  const config = settings(patch), players = new Map(input.players.map(p => [p.id,p]));
  if (players.size !== input.players.length) throw new AssuranceError("Duplicate auction player identity");
  const teams = new Map(input.teams.map(t => [t.code, { ...t, initialPurse: t.purseLakh, spent: 0 }]));
  if (!teams.has(selected)) throw new AssuranceError("Unknown franchise");
  const status = new Map(input.players.map(p => [p.id, "unpresented"]));
  const nominated = new Set<number>(), filled = new Map<string, { id: number; priceLakh: number; preference: Preference; quality: number; xiGain: number | null }>();
  let phase = "regular", closedSet = 0, presented = 0;
  const targets = (d: Department) => d.targets.map(t => ({ ...t, player: players.get(t.id)! })).filter(t => t.player);
  for (const e of [...input.officialEvents, ...scenario]) {
    if (e.type === "phase") { phase = e.phase; continue; }
    if (e.type === "set_closed") { if (!Number.isInteger(e.setNo) || e.setNo < closedSet || e.setNo > 39) throw new AssuranceError("Invalid completed set"); closedSet = e.setNo; continue; }
    if (e.type === "nominated") { for (const id of e.ids) { if (!players.has(id)) throw new AssuranceError("Unknown nominated player"); nominated.add(id); } continue; }
    const p = players.get(e.id); if (!p) throw new AssuranceError("Player is outside the official pool");
    if (["sold","withdrawn"].includes(status.get(e.id)!)) throw new AssuranceError("Result would overwrite a sold or withdrawn player");
    if (e.type !== "sold") { status.set(e.id,e.type); presented = Math.max(presented,p.id); continue; }
    const t = teams.get(e.team);
    if (!t || !Number.isInteger(e.priceLakh) || e.priceLakh < p.reserveLakh || e.priceLakh > t.purseLakh || t.squad >= 25 || (p.overseas && t.overseas >= 8)) throw new AssuranceError("Acquisition violates reserve, purse or squad constraints");
    const possible = input.departments.filter(d => d.team === e.team && (!filled.has(d.id) || (filled.get(d.id)!.preference==="D" && (d.priority==="P0"||d.priority==="P1"||d.protectsCore))) && d.targets.some(x => x.id === p.id));
    possible.sort((a,b) => weight[b.priority]-weight[a.priority] || b.targets.find(x=>x.id===p.id)!.quality-a.targets.find(x=>x.id===p.id)!.quality || a.id.localeCompare(b.id));
    const d = e.departmentId ? possible.find(d=>d.id===e.departmentId) : possible[0];
    if (e.departmentId && !d) throw new AssuranceError("Player cannot fill that department, or it is already filled");
    if (d) { const x=d.targets.find(x=>x.id===p.id)!; filled.set(d.id,{id:p.id,priceLakh:e.priceLakh,preference:x.preference,quality:x.quality,xiGain:x.xiGain}); }
    t.purseLakh-=e.priceLakh; t.spent+=e.priceLakh; t.squad++; if(p.overseas)t.overseas++;
    status.set(p.id,"sold"); presented=Math.max(presented,p.id);
  }
  const available = (id: number) => !["sold","withdrawn"].includes(status.get(id) ?? "withdrawn");
  const liveCache=new Map<string,ReturnType<typeof targets>>();
  const liveTargets = (d: Department) => { let xs=liveCache.get(d.id); if(!xs){xs=targets(d).filter(t=>available(t.id));liveCache.set(d.id,xs);}return xs; };
  const credible = (d: Department) => liveTargets(d).filter(t=>t.evidence==="record" && t.quality>=50 && t.preference!=="D");
  const openFor = (team: string) => input.departments.filter(d=>d.team===team&&(!filled.has(d.id)||(filled.get(d.id)!.preference==="D"&&(d.priority==="P0"||d.priority==="P1"||d.protectsCore))));
  const floor = (d: Department) => { const xs=liveTargets(d).filter(t=>t.preference!=="D"); return xs.length ? Math.min(...xs.map(t=>t.player.reserveLakh)) : config.minBidLakh; };
  const protectedFunds = (code: string, except?: string) => {
    const t=teams.get(code)!, open=openFor(code).filter(d=>d.id!==except);
    const core=open.filter(d=>d.priority==="P0"||d.priority==="P1"||d.protectsCore);
    return core.reduce((s,d)=>s+floor(d),0)+Math.max(0,config.minSquad-t.squad-(except?1:0)-core.length)*config.minBidLakh;
  };
  const demandFor = (id: number) => [...teams.keys()].filter(code => {
    const p=players.get(id)!,t=teams.get(code)!;
    return t.squad<25&&(!p.overseas||t.overseas<8)&&t.purseLakh>=p.reserveLakh&&openFor(code).some(d=>credible(d).some(x=>x.id===id));
  });
  const missedFor = (code: string) => openFor(code).filter(d=> {const a=d.targets.find(x=>x.preference==="A");return a&&!available(a.id);}).length;
  const nomination = (id: number) => {
    const s=status.get(id),p=players.get(id)!;
    if(s==="sold"||s==="withdrawn") return s;
    if(s==="unsold") return nominated.has(id)?"recall candidate (nominated)":"unsold / recall not confirmed";
    if(nominated.has(id)) return "nominated";
    if(s==="skipped")return "skipped / nomination uncertain";
    if(p.id<=config.regularCutoff && phase==="regular" && p.setNo>closedSet)return "scheduled initial window";
    const demand=demandFor(id).length;
    return demand>=2?"common-pool candidate (model)":demand===1?"franchise-specific candidate (model)":"nomination uncertain";
  };
  const team=teams.get(selected)!, departments=input.departments.filter(d=>d.team===selected);
  const essential=departments.filter(d=>d.priority==="P0"||d.priority==="P1");
  const covered=essential.filter(d=>filled.has(d.id)&&filled.get(d.id)!.preference!=="D");
  const aSecured=covered.filter(d=>filled.get(d.id)!.preference==="A").length;
  const rows=departments.map(d=>{
    const acquired=filled.get(d.id), live=credible(d), a=d.targets.find(x=>x.preference==="A"), originalA=a?players.get(a.id):null;
    const early=live.filter(x=>x.id<=config.regularCutoff&&x.player.setNo>closedSet);
    const best=live[0], later=live.filter(x=>x.id>config.regularCutoff&&(!best||x.quality>=best.quality-config.comparableGap));
    const confirmedLater=later.filter(x=>nominated.has(x.id));
    const needsUpgrade=!!acquired&&acquired.preference==="D"&&(d.priority==="P0"||d.priority==="P1"||d.protectsCore);
    const risk=acquired&&!needsUpgrade?"fulfilled":!live.length?"critical":later.length&&!confirmedLater.length?"high":live.length<2?"high":"moderate";
    const otherProtection=protectedFunds(selected,d.id);
    const aggressive=!!best && (d.priority==="P0"||d.priority==="P1") && (later.length===0 || risk==="high" || (missedFor(selected)>=2 && !confirmedLater.length && live.length<3));
    const recommendations=live.slice(0,8).map(x=>{
      const premium=aggressive&&(x.preference==="A"||(x.id===best?.id&&live.length<2))?config.scarcityPremium:0;
      const ceiling=Math.max(0,Math.floor(Math.min(team.purseLakh-otherProtection,x.ceilingLakh??Infinity,x.player.expectedLakh*(1+premium))));
      const actualBid=nominatedId===x.id&&bidLakh!=null?bidLakh:x.player.reserveLakh;
      const can=team.squad<25&&(!x.player.overseas||team.overseas<8)&&actualBid<=ceiling&&ceiling>=x.player.reserveLakh;
      const action=(status.get(x.id)==="unsold"||status.get(x.id)==="skipped")&&!nominated.has(x.id)?"Nominate first: recall/presentation unconfirmed":!can?"Withdraw: protect other requirements":aggressive&&x.id===best?.id?(x.preference==="A"?(premium?"Secure Plan A / bounded scarcity premium":"Secure Plan A"):"Secure best remaining Plan "+x.preference+" within ceiling"):confirmedLater.some(l=>l.id!==x.id&&l.quality>=x.quality-config.comparableGap)?"Wait: comparable nominated alternative":"Selective bid within ceiling";
      return {id:x.id,name:x.player.name,set:x.player.set,setNo:x.player.setNo,preference:x.preference,quality:x.quality,ceilingLakh:ceiling,premiumLakh:Math.max(0,ceiling-x.player.expectedLakh),action,nomination:nomination(x.id)};
    });
    return {needsUpgrade,preferenceLadder:targets(d).map(x=>({id:x.id,name:x.player.name,preference:x.preference,quality:x.quality,evidence:x.evidence,status:status.get(x.id)})),id:d.id,role:d.role,priority:d.priority,protectsCore:d.protectsCore,overseas:d.overseas,
      originalPlanA:originalA?{id:originalA.id,name:originalA.name}:null,
      acquired:acquired?{...acquired,name:players.get(acquired.id)!.name}:null,
      earlyTargets:early.map(x=>({id:x.id,name:x.player.name,set:x.player.set,preference:x.preference})),
      laterComparable:later.map(x=>({id:x.id,name:x.player.name,nomination:nomination(x.id)})),
      risk,missedPlanA:!!a&&!available(a.id)&&!acquired,
      waitingCost:!best?null:{qualityGapIfBestLost:Math.max(0,best.quality-(later[0]?.quality??0)),laterNominationConfirmed:confirmedLater.length>0},
      recommendations,action:needsUpgrade?"Upgrade emergency fallback: essential gap remains":acquired?"Secured":!live.length?"Pivot: no evidenced target":aggressive&&early.length?"Target early":confirmedLater.length?"Can wait within ceiling":"Keep alternatives; nomination unconfirmed"};
  });
  // A feasible early portfolio: one player per department, no reused slots or money.
  const planned=new Set<number>(), plannedDepartments=new Set<string>(); let spend=0,os=0,slots=0;
  const execution=rows.filter(r=>!r.acquired||r.needsUpgrade).sort((a,b)=>weight[b.priority]-weight[a.priority]||Number(b.missedPlanA)-Number(a.missedPlanA)).map(r=>{
    const pick=r.recommendations.find(x=>x.id<=config.regularCutoff&&!planned.has(x.id)&&x.setNo>closedSet&&x.ceilingLakh>=players.get(x.id)!.reserveLakh);
    if(!pick)return {department:r.role,priority:r.priority,target:null,set:null,commitLakh:0,action:r.action};
    const p=players.get(pick.id)!, price=Math.min(p.expectedLakh,pick.ceilingLakh);
    const remaining=openFor(selected).filter(d=>d.id!==r.id&&!plannedDepartments.has(d.id)&&(d.priority==="P0"||d.priority==="P1"||d.protectsCore));
    const protection=remaining.reduce((n,d)=>n+floor(d),0)+Math.max(0,config.minSquad-team.squad-slots-1-remaining.length)*config.minBidLakh;
    const fits=price>=p.reserveLakh&&spend+price+protection<=team.purseLakh&&team.squad+slots<25&&(!p.overseas||team.overseas+os<8);
    if(!fits)return {department:r.role,priority:r.priority,target:null,set:null,commitLakh:0,action:"Portfolio conflict: pivot or lower ceiling"};
    planned.add(p.id);plannedDepartments.add(r.id);spend+=price;slots++;if(p.overseas)os++;
    return {department:r.role,priority:r.priority,target:p.name,set:p.set,commitLakh:price,action:pick.action};
  });
  const coveragePct=pct(covered.length,essential.length),planAPct=pct(aSecured,covered.length);
  const protection=departments.filter(d=>d.protectsCore), coreCoverage=pct(protection.filter(d=>filled.has(d.id)&&filled.get(d.id)!.preference!=="D").length,protection.length);
  const reserved=protectedFunds(selected), noOptions=rows.some(r=>(!r.acquired||r.needsUpgrade)&&r.priority==="P0"&&!r.recommendations.some(x=>x.ceilingLakh>=players.get(x.id)!.reserveLakh));
  const flags:string[]=[];
  if(noOptions)flags.push("Critical recruitment risk");
  if(team.purseLakh<reserved)flags.push("Excessive expenditure");
  if(missedFor(selected)>=2&&covered.length&&((planAPct??0)<config.planATarget*100))flags.push("Strategic pivot required");
  if(covered.length&&(planAPct??0)<config.planATarget*100)flags.push("Overdependent on alternatives");
  if((phase!=="regular"||presented>=config.regularCutoff||closedSet>=Math.max(0,...input.players.filter(p=>p.id<=config.regularCutoff).map(p=>p.setNo)))&&(coveragePct??100)<config.essentialTarget*100)flags.push("Recruitment window narrowing");
  if(coveragePct!=null&&coveragePct>=config.essentialTarget*100&&planAPct!=null&&planAPct>=config.planATarget*100)flags.push("First-choice recruitment secured");
  if(!flags.length)flags.push("On track");
  const rivals=[...teams.values()].filter(t=>t.code!==selected).map(t=>({team:t.code,purseLakh:t.purseLakh,protectedLakh:protectedFunds(t.code),effectiveLakh:Math.max(0,t.purseLakh-protectedFunds(t.code)),slots:25-t.squad,overseasSlots:8-t.overseas,openEssential:openFor(t.code).filter(d=>d.priority==="P0"||d.priority==="P1").length,missedPlanA:missedFor(t.code),urgency:missedFor(t.code)>=2?"Elevated after missed first choices":"Normal",currentBidPowerLakh:nominatedId?Math.max(0,t.purseLakh-protectedFunds(t.code,openFor(t.code).find(d=>credible(d).some(x=>x.id===nominatedId))?.id)):null,competesFor:nominatedId?demandFor(nominatedId).includes(t.code):null}));
  const radar=input.players.filter(p=>available(p.id)&&(p.id>config.regularCutoff||status.get(p.id)==="unsold"||status.get(p.id)==="skipped")).map(p=>({id:p.id,name:p.name,set:p.set,status:nomination(p.id),interestedTeams:demandFor(p.id),reserveLakh:p.reserveLakh,overseas:p.overseas})).sort((a,b)=>b.interestedTeams.length-a.interestedTeams.length||a.id-b.id);
  const setInvestment=[...new Set(execution.filter(e=>e.set).map(e=>e.set!))].map(set=>({set,actions:[...new Set(execution.filter(e=>e.set===set).map(e=>e.action))],commitLakh:execution.filter(e=>e.set===set).reduce((s,e)=>s+e.commitLakh,0),departments:execution.filter(e=>e.set===set).map(e=>e.department)}));
  return {version:input.version,config,rules:input.rules,team:selected,scenario:scenario.length>0,phase,closedSet,
    summary:{essential:essential.length,covered:covered.length,coveragePct,planASecured:aSecured,planASuccessPct:planAPct,planB:covered.filter(d=>filled.get(d.id)!.preference==="B").length,planC:covered.filter(d=>filled.get(d.id)!.preference==="C").length,coreProtectionPct:coreCoverage,spentLakh:team.spent,purseLakh:team.purseLakh,purseUtilizationPct:pct(team.spent,team.initialPurse),slots:25-team.squad,overseasSlots:8-team.overseas,protectedLakh:reserved,earlyCommitmentLakh:spend,protectedSlots:Math.min(25-team.squad,Math.max(0,config.minSquad-team.squad-slots)),protectedOverseasSlots:Math.min(8-team.overseas,rows.filter(r=>(!r.acquired||r.needsUpgrade)&&r.overseas&&!r.earlyTargets.length).length),firstXiGain:covered.some(d=>filled.get(d.id)!.xiGain!=null)?covered.reduce((s,d)=>s+(filled.get(d.id)!.xiGain??0),0):null,firstXiNote:"Sum of standalone optimizer increments; not a recomputed combined XI"},
    status:flags[0],flags,departments:rows,execution,setInvestment,rivals,radar,
    pivots:rows.filter(r=>!r.acquired||r.needsUpgrade).map(r=>({role:r.role,priority:r.priority,action:r.action,reason:r.missedPlanA?"Original Plan A has gone; switch portfolio without relabelling the acquisition":"Keep quality, affordability and nomination certainty separate"}))};
}
export type Report = ReturnType<typeof evaluate>;
