import { assurance as A } from "@workspace/arcade-rules";
import { buildState, ctx, rankedFor, groupOf, marketOf, teamPlan, TEAMS, type State, type AuctionEvent } from "./plan";
import { resolveBaseline } from "./baseline";
import { officialRoom } from "../retention/official";
import { getRegistry } from "../auction-2027/registry";
let memo: { version: string; input: A.Input } | null = null;
/** Freeze preferences against the complete original pool, never the post-loss ladder. */
export function assuranceInput(): A.Input {
  const c=ctx();
  if(!memo || memo.version!==c.version) {
    const teams=codes();
    const baseline: State={
      ...buildState(),
      version:c.version,phase:"regular",baseline:resolveBaseline(),status:new Map(c.players.map(p=>[p.listSrNo,"not_presented"])),
      nominated:new Set(),events:[],discrepancies:[],
      teams:Object.fromEntries(teams.map(t=>[t.code,{purse:t.purseLakh,slots:25-t.squad,overseasSlots:8-t.overseas,bought:[],filled:{}}])) as unknown as State["teams"],
    };
    const departments:A.Department[]=[];
    for(const team of TEAMS) {
      const plan=teamPlan(team,baseline);
      for(const q of c.reqs.get(team)??[]) {
        const all=rankedFor(baseline,q), credible=all.filter(([id,s])=>s.evidence!=="profile"&&s.score>=50&&groupOf(id,q,s).group==="direct"); // record or approved owner scouting, never a bare profile
        const first=credible[0]?.[0];
        let alternatives=0;
        const ranked=[...all].sort((a,b)=>Number(b[0]===first)-Number(a[0]===first)||b[1].score-a[1].score);
        const candidates=ranked.slice(0,32).map(([id,s]):A.Target=>{
          const group=groupOf(id,q,s).group;
          const preference:A.Preference=id===first?"A":s.evidence==="record"&&s.score>=50&&(group==="direct"||group==="conditional")&&alternatives++<2?"B":s.evidence==="record"&&s.score>=35&&(group==="direct"||group==="conditional")?"C":"D";
          const known=plan.mandates.find(m=>m.req.mandateId===q.mandateId)?.plans.find(x=>x.srNo===id);
          return {id,preference,quality:s.score,evidence:s.evidence==="profile"?"profile":"record",xiGain:c.bySr.get(id)?.fit?.teams.find(t=>t.team===team)?.rawRunsPerMatch??null,ceilingLakh:known?.maxBidLakh??null};
        });
        departments.push({id:q.mandateId,team,role:q.role,priority:q.priority,overseas:q.overseas,protectsCore:/backup|cover|core|reserve|rotation/i.test(q.deployment+" "+q.role),targets:candidates});
      }
    }
    memo={version:c.version,input:{version:c.version,teams,departments,officialEvents:[],
      players:c.players.map(p=>({id:p.listSrNo,name:p.displayName,set:p.setCode,setNo:p.setNo,overseas:p.overseas,reserveLakh:p.reservePriceLakh,expectedLakh:marketOf(p).p50})),
      rules:{cutoffStatus:"Reported BCCI franchise procedure; subject to timings",cutoffSource:"https://www.cricbuzz.com/cricket-news/141156/mulder-bracewell-among-41-new-additions-to-ipl-2027-auction-list",poolSource:getRegistry()!.source.articleUrl,note:"87 is a configurable planning cutoff, not a guaranteed nomination. Later presentation and recalls require nomination; demand categories are unvalidated model signals. Plan A is the highest evidenced direct-role fit in the frozen full-pool ranking; manual franchise shortlists are not available."}}};
  }
  return {...memo.input,officialEvents:toAssuranceEvents(buildState().events)};
}
function codes(): A.Team[] {
  return TEAMS.map(code=>{
    const room=officialRoom(2027,code)!;
    if(room.purse.valueLakh==null)throw new A.AssuranceError("Published franchise purse missing");
    return {code,purseLakh:room.purse.valueLakh,squad:25-room.summary.slots,overseas:8-(room.summary.overseasSlots??0)};
  });
}
export function toAssuranceEvents(events:AuctionEvent[]):A.Event[] {
  return events.map(e=>e.type==="sold"?{type:"sold",id:e.srNo,team:e.team,priceLakh:e.priceLakh}:e.type==="nominated"?{type:"nominated",ids:e.srNos}:e.type==="phase"?e:{type:e.type==="deferred"?"skipped":e.type,id:e.srNo});
}
