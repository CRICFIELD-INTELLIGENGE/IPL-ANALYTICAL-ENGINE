// Compares rule/model combinations on the gold set. Usage: node scripts/fielding-gold-combos.mjs <sqlite.db>
import { DatabaseSync } from "node:sqlite"; import fs from "node:fs";
const S = fs.readFileSync("data/fielding-gold/sample-v1.jsonl","utf8").trim().split("\n").map(JSON.parse);
const lab=[]; for (const l of fs.readFileSync("data/fielding-gold/labels-draft.txt","utf8").trim().split(/\r?\n/)) { const [a,s]=l.split(":"); [...s.trim()].forEach((c,i)=>lab[+a+i]=c); }
const P=(f)=>new Map(fs.readFileSync(f,"utf8").trim().split("\n").map(l=>{const o=JSON.parse(l);return[o.id,o.c]}));
const big=P("data/fielding-gold/llm-openai_gpt-oss-120b.jsonl"), small=P("data/fielding-gold/llm-openai_gpt-oss-20b.jsonl");
const db=new DatabaseSync(process.argv[2],{readOnly:true}); const st=db.prepare("select 1 from fielding_events where delivery_id=? and is_error=1 and verification_status='commentary_derived'");
const cnt={}; for(const r of S){const k=r.stratum==="other"?"other":r.season+r.stratum; cnt[k]=(cnt[k]||0)+1}
const rules=S.map(r=>!!st.get(r.id));
const combos={ rules:(i)=>rules[i], big:(i)=>big.get(S[i].id)!=="N", both:(i)=>big.get(S[i].id)!=="N"&&small.get(S[i].id)!=="N",
  "rules|big&strong":(i)=>rules[i]||(big.get(S[i].id)!=="N"&&S[i].stratum==="strong"),
  "rules|both":(i)=>rules[i]||(big.get(S[i].id)!=="N"&&small.get(S[i].id)!=="N"),
  "rules|both&strong":(i)=>rules[i]||(big.get(S[i].id)!=="N"&&small.get(S[i].id)!=="N"&&S[i].stratum==="strong") };
for (const [name,f] of Object.entries(combos)) { let t=0,fd=0,fl=0,tp=0; S.forEach((r,i)=>{const w=r.stratumSize/cnt[r.stratum==="other"?"other":r.season+r.stratum]; const y=lab[i]!=="N", p=f(i); if(y){t+=w; if(p) fd+=w} if(p){fl+=w; if(y) tp+=w}});
  console.log(name.padEnd(20),"recall",Math.round(100*fd/t)+"%","precision",Math.round(100*tp/fl)+"%","flagged",Math.round(fl),"true est",Math.round(t)); }
