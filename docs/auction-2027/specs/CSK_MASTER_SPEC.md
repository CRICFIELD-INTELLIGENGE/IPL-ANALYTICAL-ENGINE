# CRICFIELD IPL 2027 — CSK FRANCHISE AUCTION INTELLIGENCE MASTER SPECIFICATION

## 1. Objective

Build Chennai Super Kings' complete franchise-specific auction intelligence within CricField Auction Nexus.

The strategy must replicate how a real IPL franchise management think tank evaluates squad construction, player suitability, scouting preferences, market competition, acquisition prices, alternative recruitment pathways and accelerated-round uncertainty.

Do not build a static player recommendation list. Build a dynamic, conditional recruitment engine that responds to every auction event.

Use the following sources:

- `CricField_Tactical_Master_282_TACTICAL_COMPLETE(1).xlsx`
- Existing CricField player performance database.
- Existing franchise squad and retention data.
- Previous CSK tactical discussions.
- Supplied CSK scouting and trials graphic containing 32 reported entries.
- Updated auction availability and franchise purse information.
- Existing auction forecasting and set-wise recruitment discussions.

The latest tactical workbook must supersede older generic role classifications. Do not overwrite measured performance metrics with subjective tactical classifications.

---

## 2. Revised auction baseline

Use the following agreed working auction state:

| Franchise | Purse (Cr) | Vacancies | Maximum overseas vacancies |
|---|---:|---:|---:|
| CSK | 28.05 | 6 | 2 |
| DC | 39.50 | 9 | 4 |
| GT | 8.75 | 3 | 2 |
| KKR | 41.65 | 8 | 3 |
| LSG | 50.85 | 8 | 4 |
| MI | 30.25 | 9 | 2 |
| PBKS | 25.60 | 7 | 3 |
| RCB | 14.15 | 5 | 1 |
| RR | 27.05 | 6 | 3 |
| SRH | 40.15 | 7 | 3 |
| Total | 306.00 | 68 | 27 |

Auction player availability:

- Original registry: 282 players.
- Jake Fraser-McGurk: unavailable.
- Kusal Mendis: available under our revised working baseline.
- Active working pool: 281 players.
- Preserve all 282 original player identities and official lot numbers.
- Original regular window: Lots 1–87, Sets 1–12.
- Working available regular pool: 86 players.
- Accelerated fresh pool: 195 players, Sets 13–39.

Treat the regular-window cutoff and revised purse information as configurable working inputs. Verify official updates separately.

Assume that accelerated rounds may restrict each franchise to approximately four to six own nomination requests. Do not hardcode this as an official rule.

---

## 3. CSK squad construction

CSK enters the auction with:

- Purse: ₹28.05 Cr.
- Squad size: 19.
- Maximum remaining vacancies: 6.
- Maximum overseas vacancies: 2.
- Preferred recruitment composition: four Indians and two overseas players.

### Preferred playing XII

1. Ruturaj Gaikwad
2. Sanju Samson
3. Ayush Mhatre
4. Dewald Brevis
5. Kartik Sharma
6. Shivam Dube
7. New Indian spin all-rounder
8. Jamie Overton
9. Noor Ahmad
10. Anshul Kamboj
11. New Indian frontline pacer
12. New overseas frontline pacer

The playing XII must maintain a maximum of four overseas players and comply with applicable Impact Player rules.

CSK already possesses substantial batting resources and specialist spin depth, including Noor Ahmad, Akeal Hosein, Rahul Chahar and Shreyas Gopal. Existing all-rounders and alternative batting combinations must be considered before assigning new recruitment demand.

Shivam Dube provides left-handed batting in the preferred top six, but the combination remains predominantly right-handed. Therefore, a left-handed batting option at No. 7 is preferred.

Do not recommend additional specialist spinners simply because they have strong individual statistics.

The primary objective is:

**Build a complementary bowling attack while maintaining batting depth through No. 8 and ensuring at least six credible bowling options.**

---

## 4. Six recruitment departments

| Department | Priority | Nationality | Tactical requirements |
|---|---|---|---|
| Frontline Indian pacer | P0 | IND | PP, death or genuine dual-phase, depending on overseas partner |
| Frontline overseas pacer | P0 | OS | Must complement Indian acquisition |
| Primary spin AR | P0 | IND | Prefer LHB + LA orthodox, batting at No. 6–7, credible 2–4 overs |
| Secondary spin AR | P1 | IND | Complement primary AR through batting or bowling orientation |
| Flexible Indian resource | P2 | IND | Pace AR, young specialist pacer or batting backup |
| Flexible overseas resource | P2 | OS | Pace AR or specialist bowling insurance |

The first three departments are essential to the preferred XII.

The secondary spin AR is important for squad flexibility and protecting the preferred No. 7 role.

The final two vacancies must remain adaptable.

Do not automatically assign six independent, rigid player targets.

---

## 5. Tactical eligibility rules

Every player must be evaluated using:

- Primary and alternative batting positions.
- Batting handedness.
- Bowling arm.
- Bowling style.
- Primary bowling phases.
- Alternative bowling phases.
- All-rounder orientation.
- Recent T20 performance.
- Career experience.
- Additional cross-format evidence.
- Sample reliability.
- Scouting and trial signals.
- Fitness and availability.
- Conditions suitability.
- Market price.
- Franchise-specific fit.

Maintain seven separate pace classifications:

1. Powerplay specialist.
2. Middle-over specialist.
3. Death specialist.
4. Powerplay + middle.
5. Powerplay + death.
6. Middle + death.
7. All-phase pacer.

Maintain separate classifications for:

- Batting-first pace all-rounder.
- Bowling-first pace all-rounder.
- Genuine dual-skill pace all-rounder.
- Batting-first spin all-rounder.
- Bowling-first spin all-rounder.
- Genuine dual-skill spin all-rounder.

Never assume that a primary death bowler is a frontline powerplay solution.

Never treat occasional bowling as a guaranteed two-over contribution.

Primary tactical suitability, alternative usability and measured phase effectiveness must remain distinct.

---

## 6. CSK reported scouting and trial intelligence

The supplied scouting graphic contains 32 reported entries:

- 11 pacers.
- 7 batters.
- 7 all-rounders.
- 5 spinners.
- 2 wicketkeepers.

### Pacers

- Mibom Mosu
- Pratyush Kumar Yadav
- Ishant Bhardwaj
- Umran Malik
- Mohammed Izhar
- Sunil Lachit
- Tripuresh Singh
- Atif Mushtaq
- Raj Limbani
- Ajay Yadav
- Jamshed Alam

### Batters

- Sahil Parakh
- B Sachin
- Shikhar Mohan
- Jay Jain
- Musaif Ajaz
- Krishna Devan
- Aman Mokhade

### All-rounders

- Emanjot Singh Chahal
- Ayush Vartak
- Vikalp Tiwari
- Dev Lakra
- Md Kounain Quraishi
- Sagar Solanki
- Akash Parkar

### Spinners

- Jishan Adil
- Rahul Bhutra
- Vanshaj Sharma
- Ashwanth Valthapa
- Rahul Mahutra

### Wicketkeepers

- Siddharth Joon
- Ravi Singh

Reconcile every name against the canonical auction registry.

Do not create new auction player records for unmatched scouting entries.

Do not use the graphic's broad role labels to override the detailed tactical workbook.

Store this information as a separate `reported_scouting_interest` signal, including its source and verification status.

Trial attendance does not establish a confirmed shortlist, bidding intention or purchase probability.

### Important CSK scouting pathways

Prioritise detailed assessment of:

- Raj Limbani — reported interest; dual-phase Indian pace.
- Mohammed Izhar — reported interest; left-arm dual-phase pace.
- Pratyush Kumar Yadav — reported interest; middle/death bowling.
- Umran Malik — middle-over pace with death flexibility.
- Emanjot Singh Chahal — secondary spin AR.
- Vikalp Tiwari — batting-led left-arm spin option.
- Md Kounain Quraishi — batting utility with off-spin.
- Dev Lakra — batting-led pace AR.
- Vanshaj Sharma — left-handed spin AR depth.

These are recruitment pathways, not automatically ranked first-choice players.

---

## 7. Primary recruitment window: Set 4

Set 4 is CSK's first major acquisition opportunity.

Evaluate all major frontline pace options.

| Player | Primary tactical profile | Initial estimated hammer-price scenario |
|---|---|---:|
| Avesh Khan | Indian death specialist | ₹8–13 Cr |
| Deepak Chahar | Indian powerplay specialist | ₹7–11 Cr |
| Trent Boult | Overseas powerplay specialist | ₹7–12 Cr |
| Matheesha Pathirana | Overseas death specialist | ₹10–16 Cr |
| Tushar Deshpande | Indian PP + death | ₹4–8 Cr |
| Anrich Nortje | Overseas PP + death | ₹2–5 Cr |
| Akash Deep | Indian PP | ₹1.5–4 Cr |
| Jaydev Unadkat | Indian PP + middle | ₹1–2.5 Cr |

These price ranges are provisional analyst estimates, not calibrated predictions.

Recalculate each player's expected price based on:

- Number of genuine competing franchises.
- Their remaining budgets.
- Their overseas vacancies.
- Previous acquisitions.
- Alternative player supply.
- Relative preference within their recruitment department.
- Expected nomination risk.
- Actual player availability and fitness.

CSK should not pursue two premium pace acquisitions if this compromises its primary spin AR requirement.

---

## 8. Complete pace recruitment pathways

Use the latest workbook to validate every classification and set number below before production import.

These are major shortlisted pathways from our strategic assessment, not exhaustive verified player rankings.

### Indian powerplay

Regular window:

- S4: Deepak Chahar, Akash Deep, Jaydev Unadkat.
- S7: Sukhdeep Singh Bajwa — bowling-first AR.
- S9: Abhilash Shetty, Naman Tiwari, Money Grewal, Onkar Tarmale.
- S12: Shivam Mavi.

Accelerated window:

- S16: Simarjeet Singh, Ishant Sharma, MD Nidheesh, Harsh Raj.
- S19: Umesh Yadav.
- S23: Kuldip Yadav, Navpreet Singh.
- S29: Vidwath Kaverappa, Rakshan Readdi, Atif Mushtaq.
- S33–36: Jitender Rana, Lalit Yadav, Harsh Tanna, Irfan Umair, Sunil Kumar.

Separate PP-primary players from PP/middle players and limited-evidence projections.

### Indian death

Regular window:

- S4: Avesh Khan.
- S7: Manvanth Kumar, Krish Bhagat — bowling-led AR alternatives.
- S9: Pratyush Kumar Yadav — middle/death.

Accelerated window:

- S14: Mangesh Yadav.
- S16: Vivek Shelar.
- S23: Sahil Bhaskar.
- S29: Ishant Bhardwaj.
- S33: Divansh Rawat.

### Indian PP + death

Regular window:

- S4: Tushar Deshpande.
- S9: Satyanarayana Raju, Raj Limbani, Mohammed Izhar.

Accelerated window:

- S16: Chetan Sakariya.
- S21: Deepesh Devendran — AR alternative.
- S23: Sayan Ghosh, KM Asif.
- S33: Parush Mandal.
- S36: Ajay Yadav, subject to identity and evidence reconciliation.

### Overseas powerplay

Regular window:

- S2: Duan Jansen — bowling-first pace AR.
- S4: Trent Boult.
- S12: Sonny Baker, Riley Meredith.

Accelerated window:

- S18: Matthew Forde.
- S19: Adam Milne, Blessing Muzarabani, Dilshan Madushanka, Will O'Rourke.
- S25: Zak Foulkes, Eathan Bosch.
- S26: Kwena Maphaka, Billy Stanlake, Matthew Fisher.
- S30: Reece Topley, Jayden Seales, Blair Tickner.

### Overseas death

Regular window:

- S2: Shamar Springer — middle/death bowling AR.
- S4: Matheesha Pathirana.
- S12: Shamar Joseph — middle/death.

Accelerated window:

- S18: Daniel Sams.
- S23: Tom Balkin.
- S32: Jordan Thompson.

### Overseas PP + death / multi-phase

Regular window:

- S2: Nathan Smith.
- S4: Anrich Nortje.
- S12: Spencer Johnson.

Accelerated window:

- S18: David Wiese, Nqobani Mokoena.
- S19: Fazalhaq Farooqi, Gerald Coetzee, Ottneil Baartman.
- S26: Dushmantha Chameera, Lizaad Williams.
- S30: Matthew Potts, Richard Gleeson.

Baartman is mapped as an all-phase candidate in our latest assessment. Verify measured phase performance independently.

### Important role distinctions

- Boult, Baker and Meredith are PP-led.
- Pathirana is death-led.
- Beardman is middle-over-led.
- Umran Malik is middle-over-led, with death flexibility.
- Shamar Joseph is middle/death.
- Spencer Johnson is a PP/death candidate.
- Pace all-rounders should only substitute for specialist bowlers when they provide credible required bowling quality and workload.

---

## 9. Conditional pace-pair strategy

Do not permanently assign Indian PP and overseas death as the only feasible construction.

### Route A — Avesh Khan acquired

- Indian death requirement addressed.
- Promote overseas PP or genuine dual-phase recruitment.
- Immediate alternative: Boult, if still available.
- Set 12: Baker, Meredith, Spencer Johnson.
- Set 19: Muzarabani, Farooqi, Milne, Baartman.
- Do not prioritise a second death-only specialist unnecessarily.

### Route B — Deepak Chahar acquired

- Indian PP requirement addressed.
- Promote overseas death or genuine dual-phase recruitment.
- Set 4: Pathirana or Nortje, if still available.
- Set 12: Spencer Johnson or Shamar Joseph.
- Set 19: Baartman, Farooqi, Coetzee.
- Do not automatically promote Baker or Meredith.

### Route C — Trent Boult acquired

- Overseas PP requirement addressed.
- Promote Indian death or dual-phase pace.
- Set 4: Tushar or Avesh, only if still available.
- Set 9: Raju, Limbani, Izhar, Pratyush.
- Later: Sakariya, Vivek Shelar, Sayan Ghosh, Sahil Bhaskar.

### Route D — Matheesha Pathirana acquired

- Overseas death requirement addressed.
- Promote Indian PP or dual-phase pace.
- Set 4: Tushar, Chahar, Akash Deep, if available.
- Set 9: Naman, Abhilash, Limbani, Izhar, Raju.
- Set 12: Mavi.
- Later: Simarjeet and other credible PP specialists.

### Route E — Tushar Deshpande acquired

- Indian dual-phase flexibility secured.
- Promote the best affordable overseas frontline pacer.
- Determine whether PP, death or additional dual-phase quality is most valuable.
- Preserve flexibility to pursue Johnson, Baker, Meredith, Farooqi or Baartman.

### Route F — Anrich Nortje acquired

- Overseas dual-phase option secured, subject to fitness.
- Promote a dependable Indian frontline pacer.
- Do not assume Nortje's availability or bowling effectiveness without evidence.
- Use genuine savings to strengthen spin AR recruitment.

### Route G — All premium Set 4 targets missed

Do not panic-buy irrelevant players.

- Preserve necessary pace recovery budget.
- Promote Set 6 batting-led spin AR opportunity.
- Aggressively assess Veer and Khilan in Set 7.
- Promote scouted Indian pace options in Set 9.
- Target overseas pace in Set 12.
- Preserve accelerated nomination capacity for unresolved pace requirements.

Same-set alternatives must be evaluated using actual presentation order and remaining availability.

A player already sold or unavailable cannot be treated as an immediately actionable alternative.

---

## 10. Primary Indian spin AR recruitment

CSK's No. 7 requirement is more specific than a generic spin all-rounder.

Preferred:

- Left-handed batting.
- Left-arm orthodox spin.
- Primary or credible alternative batting position at No. 6–7.
- Genuine ability to contribute at least two overs.
- Capacity to finish or accelerate.
- Complementary value alongside Noor Ahmad.

This is a preference, not an absolute exclusion of other bowling styles or batting hands.

### Primary regular-window options

| Player | Set | Profile | Estimated price scenario |
|---|---:|---|---:|
| Mahipal Lomror | 6 | LHB, batting-first, supplementary LA spin | ₹1.5–4 Cr |
| Prashant Veer | 7 | LHB, bowling-led LA spin, No. 6–7 | ₹4–9 Cr |
| Khilan Patel | 7 | LHB, bowling-led LA spin, No. 5–6 | ₹2–6 Cr |
| Vikalp Tiwari | 7 | LHB, batting-led LA spin, primarily No. 3–4 | ₹0.30–2 Cr |
| Nitish Rana | 6 | LHB, supplementary off-spin, No. 3–4 | ₹3–7 Cr |
| Shahrukh Khan | 6 | RHB, supplementary off-spin, No. 5–7 | ₹0.75–3 Cr |

Veer and Khilan should receive greater consideration for the genuine bowling contribution.

Lomror should receive greater consideration for batting utility.

Do not treat Rana and Vikalp as natural No. 7 finishers merely because they can bowl spin.

### Accelerated left-arm spin AR options

| Player | Set | Batting profile |
|---|---:|---|
| Emanjot Singh Chahal | 14 | RHB, No. 5 |
| Ajay Mandal | 20 | LHB, No. 5 |
| Kartik Yadav | 21 | LHB, No. 8–9 |
| Aman Bhadoriya | 28 | RHB, No. 4–5 |
| Aryaman Singh | 28 | RHB, No. 8 |
| Atharva Ankolekar | 32 | LHB, No. 6 |
| Madhav Singh Pathania | 32 | LHB, No. 7–8 |
| Swapnil Singh | 32 | RHB, No. 8 |
| Shubhang Hegde | 37 | LHB, No. 5–6 |
| Sammar Gajjar | 37 | LHB, No. 5–6 |
| Vanshaj Sharma | 37 | LHB, No. 7–8 |
| Harsh Tyagi | 38 | LHB, No. 7–8 |

Resolve Ajay Mandal's registration versus tactical bowling-style discrepancy before using exact specialist filters.

### Other complementary spin AR options

Consider:

- Karan Lal — S14.
- Md Kounain Quraishi — S14.
- Yash Kadam — S28.
- Mayank Rawat — S35.
- Ankit Dabas — S39.

These players must be classified according to actual batting positions, bowling styles and all-rounder orientation.

### Critical strategic implication

Several attractive left-arm spin AR alternatives appear very late in Sets 32–38.

Their auction presentation is nomination-dependent.

Therefore, CSK cannot automatically defer Set 7 recruitment simply because later options exist.

The engine must quantify the risk of waiting.

---

## 11. Secondary spin AR pairing logic

The second spin AR must complement the first.

If Veer or Khilan is acquired:

- Evaluate a batting-first spin AR.
- Consider Lomror if available, or later batting-led options.
- Consider complementary off-spin when useful.
- Evaluate Emanjot as a reported scouting target, subject to role fit.

If Lomror is acquired:

- Prioritise a bowling-led spin AR.
- Do not assume Lomror alone solves the sixth-bowler requirement.
- Promote Veer, Khilan or credible later bowling-led options.

If both primary early targets are missed:

- Preserve budget for accelerated spin AR recruitment.
- Allocate nomination insurance.
- Assess whether the preferred XII needs structural adjustment.

Two spin all-rounder acquisitions must not automatically duplicate the same limited skillset.

---

## 12. Set-wise regular-window roadmap

| Set | Strategic instruction | Urgency |
|---|---|---|
| S1 | Preserve purse; existing batting core is strong | Low |
| S2 | Evaluate Jansen, Springer, Nathan Smith and Forrester only where strategically justified | Conditional |
| S3 | No compulsory WK recruitment | Low |
| S4 | Secure at least one frontline pacer | Critical |
| S5 | Avoid redundant overseas specialist spin | Low |
| S6 | Evaluate Lomror and relevant batting-led spin opportunities | Conditional |
| S7 | Secure genuine Indian spin AR | Critical |
| S8 | Consider scouted batting/WK depth only at value | Low |
| S9 | Recover missing Indian pace; prioritise exact-fit scouting options | High |
| S10 | Specialist spin only if genuine requirement remains | Low |
| S11 | Overseas pace AR contingency | Conditional |
| S12 | Recover unresolved overseas pace or Indian pace depth | High |

Four primary strategic windows:

- Set 4.
- Set 7.
- Set 9.
- Set 12.

Conditional fifth window:

- Set 6.

The roadmap must dynamically change when a recruitment department is fulfilled.

---

## 13. Initial budget architecture

Starting purse: ₹28.05 Cr.

| Budget department | Initial allocation |
|---|---:|
| Premium frontline pacer | ₹10 Cr |
| Complementary frontline pacer | ₹6 Cr |
| Primary Indian spin AR | ₹6 Cr |
| Secondary Indian spin AR | ₹2 Cr |
| Flexible Indian resource | ₹2 Cr |
| Flexible overseas resource | ₹2 Cr |
| General reserve | ₹0.05 Cr |
| Total | ₹28.05 Cr |

Shared allocations:

- Pace pair: ₹16 Cr.
- Spin AR pair: ₹8 Cr.
- Flexible recruitment: ₹4 Cr.
- General reserve: ₹0.05 Cr.

Preferred regular-window envelope: ₹22 Cr.

Preferred accelerated reserve: ₹6.05 Cr.

Budget ratio: approximately 78:22.

This is an initial policy, not a rigid restriction.

The system may stretch the pace pair beyond ₹16 Cr if a complete, viable six-player recruitment portfolio remains affordable.

It must never justify a premium acquisition using the total remaining purse without protecting unresolved essential roles.

---

## 14. Dynamic budget transfer logic

A successful cheap acquisition creates genuine savings.

A missed acquisition does not create equivalent savings because the requirement remains unresolved.

For each transaction, calculate:

- Remaining purse.
- Remaining squad vacancies.
- Remaining overseas capacity.
- Fulfilled recruitment departments.
- Unresolved essential departments.
- Estimated minimum credible replacement cost.
- Preferred replacement cost.
- Available portfolio combinations.
- Actual transferable budget.
- Maximum strategically justified bid.

Use:

`Maximum affordable current bid = Remaining purse − Protected completion cost`

Protected completion cost must represent a feasible combination of remaining players, not an arbitrary fixed reserve.

It must account for player uniqueness, nationality, slot constraints, tactical coverage and probable availability.

### Example

If Avesh costs ₹11 Cr:

- Remaining purse: ₹17.05 Cr.
- Remaining shared pace allocation: ₹5 Cr.
- Primary and secondary spin AR allocation: ₹8 Cr.
- Flexible recruitment: ₹4 Cr.
- General reserve: ₹0.05 Cr.

If the remaining preferred overseas PP bowler costs ₹7 Cr, test whether the extra ₹2 Cr can be transferred from another department without sacrificing essential coverage.

If no viable portfolio remains, recommend withdrawal or alternative pace recruitment.

---

## 15. Hypothetical portfolio scenarios

| Scenario | Acquisitions before acceleration | Spend | Remaining purse |
|---|---|---:|---:|
| A | Avesh ₹11 + Baker ₹4 + Veer ₹7 | ₹22 Cr | ₹6.05 Cr |
| B | Boult ₹10 + Limbani ₹4 + Khilan ₹5 | ₹19 Cr | ₹9.05 Cr |
| C | Pathirana ₹12 + Naman ₹2 + Veer ₹6 | ₹20 Cr | ₹8.05 Cr |
| D | Tushar ₹6 + Johnson ₹5 + Veer ₹7 + Lomror ₹2 | ₹20 Cr | ₹8.05 Cr |
| E | Lomror ₹3 + Khilan ₹5 + Izhar ₹4 + Meredith ₹3 | ₹15 Cr | ₹13.05 Cr |

These are illustrative scenarios used to evaluate portfolio feasibility.

They must not be committed as confirmed auction transactions.

Scenario D is particularly attractive if available because it potentially covers four important departments while leaving sufficient financial flexibility.

Validate every proposed combination against tactical suitability and remaining roster needs.

---

## 16. Cross-franchise competition intelligence

Initial projected competition:

| CSK department | Major potential competing franchises |
|---|---|
| Indian death pace | DC, KKR, MI conditionally |
| Indian PP pace | SRH, DC, MI, RR |
| Overseas PP pace | KKR, DC, SRH, LSG, PBKS |
| Overseas death pace | KKR, DC, LSG, PBKS, RR |
| Indian spin AR | RCB, RR, LSG, SRH |
| Indian pace AR | MI, LSG, KKR, PBKS |
| Overseas pace AR | MI, RR, LSG, PBKS |

Do not treat all listed franchises as equally probable bidders.

For every player, evaluate:

- Whether the franchise has a genuine unresolved requirement.
- Whether the player fits its preferred or alternative XII.
- Whether the franchise has sufficient purse.
- Whether it has the required overseas capacity.
- Whether it prefers alternative players appearing later.
- Whether it already acquired an equivalent player.
- Whether it is likely to nominate the player during acceleration.
- Whether it could participate only at a bargain price.

The additional LSG and PBKS purses must be reflected in the competition model.

If KKR acquires Avesh, reduce its demand for redundant Indian death specialists and evaluate its new complementary pace requirements.

Apply similar event-driven adjustments to all ten franchises.

---

## 17. Recruitment assurance before acceleration

CSK should target:

- At least three meaningful acquisitions before acceleration.
- Ideally four important acquisitions if prices permit.
- Preferably both complementary frontline pacers and one genuine spin AR.
- At least 60% coverage of essential recruitment departments.
- At least 50% of covered essential departments fulfilled through genuine first-choice players.

These percentages are configurable strategic targets, not compulsory reasons to overpay.

| Early acquisitions | Remaining vacancies | Buffer with 4 nominations | Buffer with 5 | Buffer with 6 |
|---:|---:|---:|---:|---:|
| 1 | 5 | -1 | 0 | 1 |
| 2 | 4 | 0 | 1 | 2 |
| 3 | 3 | 1 | 2 | 3 |
| 4 | 2 | 2 | 3 | 4 |
| 5 | 1 | 3 | 4 | 5 |

Nomination buffer is the difference between assumed own requests and unresolved vacancies, under a simplified one-request-per-vacancy model.

It does not represent guaranteed acquisitions.

Do not overestimate recruitment assurance merely because multiple players can theoretically fill a role.

---

## 18. Accelerated nomination strategy

At the end of Set 12, dynamically classify remaining options into:

1. Own priority nominations.
2. Probable nominations by rival franchises.
3. Common-demand players.
4. Previously unsold recall candidates.
5. Fresh nomination-dependent players.
6. Insurance alternatives.
7. Redundant or eliminated options.

### If both pace requirements are secured

Prioritise:

- Secondary spin AR.
- Indian flexible resource.
- Overseas bowling or AR insurance.

### If Indian pace remains unresolved

Prioritise:

- Two or three credible Indian pace alternatives.
- Exact required phase coverage.
- Relevant reported scouting targets.
- Earlier unsold players when recall-eligible.

### If overseas pace remains unresolved

Prioritise:

- Overseas candidates who complement the acquired Indian pacer.
- Compare Set 19 alternatives against eligible Set 4 and Set 12 recalls.
- Protect sufficient overseas and financial capacity.

### If primary spin AR remains unresolved

Prioritise:

- Genuine No. 6–7 batting fit.
- Credible bowling contribution.
- Left-handed and left-arm spin preferences.
- Multiple nomination alternatives where possible.

### If both pace and spin AR remain unresolved

Treat the state as high recruitment risk.

Do not waste own nominations on developmental batting or redundant specialist spin.

Optimise limited nomination requests against:

- Exact-fit player supply.
- Expected nomination by other franchises.
- Winning probability.
- Alternative-player availability.
- Replacement cost.
- Required squad combinations.
- Common demand.
- Insurance coverage.

---

## 19. Player ranking methodology

Maintain separate rankings:

1. Universal cricketing quality.
2. Tactical category ranking.
3. Nationality-specific recruitment ranking.
4. CSK tactical fit.
5. CSK management preference estimate.
6. Market-adjusted acquisition preference.
7. Live conditional recruitment priority.

Do not combine every dimension into one unexplained fit score.

A player may rank highly in cricketing quality while having low CSK recruitment priority.

A reported trial player may have elevated management preference while still having uncertain performance evidence.

Expected auction price must remain separate from franchise-specific maximum bid.

---

## 20. Recruitment Navigator requirements

When CSK selects a recruitment department, Navigator must automatically inherit:

- Franchise: CSK.
- Recruitment department.
- Nationality.
- Primary batting position.
- Alternative batting position.
- Batting hand.
- Bowling style.
- Required primary phase.
- Permitted alternative phases.
- All-rounder orientation.
- Budget ceiling.
- Remaining set window.
- Auction availability.
- Reported scouting preference.

Examples:

If Avesh is acquired:

`CSK → Overseas pace → Primary PP / genuine dual-phase → Available players → Remaining budget`

If Deepak is acquired:

`CSK → Overseas pace → Primary death / genuine dual-phase → Available players → Remaining budget`

If Veer is acquired:

`CSK → Indian spin AR → Batting-first or complementary profile → Remaining budget`

Do not recommend players who merely share the same broad registration category.

---

## 21. Auction Nexus tab integration

### Player Pool

Display canonical player identities, current availability, exact tactical skills, evidence and scouting signals.

### Role Matrix

Display primary and alternative tactical eligibility, including handedness, phases and spin variations.

### Franchises

Display the current squad, valid playing XII permutations, recruitment gaps and available resources.

### Auction Strategy

Display graphical recruitment windows, conditional routes, transferable budget brackets, recruitment assurance and nomination readiness.

### Playbook

Display set-wise acquisition instructions, alternative routes and gain/miss consequences.

### Navigator

Display ranked, filtered, feasible recruitment options for the selected requirement.

### Competition

Display genuine competing franchises, overlapping demand, remaining rival budgets and competing preferred targets.

### Market

Display scarcity, available alternatives, role demand and waiting risk.

### Sets

Display exact-fit player availability in regular and accelerated windows, plus recall eligibility.

### Price Lab

Display expected hammer-price scenarios, franchise allocations, maximum bids and withdrawal prices.

### Live Room

Display the current player, tactical relevance, actual bid, expected competition, acquisition consequences and live buy/wait/withdraw recommendations.

All 11 tabs must consume the same shared backend intelligence.

Do not create independent conflicting calculations for each page.

---

## 22. Auction Strategy UI/UX requirements

Redesign only the Auction Strategy sub-tab using the approved CricField reference design.

Retain existing:

- Font family.
- Dark colour palette.
- Yellow accents.
- Global navigation.
- Auction Nexus navigation.
- Franchise selector.
- Header and footer.
- Other tab designs.

New Auction Strategy content should include:

- KPI strip.
- Auction window timeline.
- Conditional strategy engine.
- Dynamic budget allocation bars.
- Pace-pair matrix.
- Primary and secondary spin AR compatibility.
- Recruitment assurance.
- Nomination readiness.
- Competition warnings.
- Contextual Navigator links.

Do not repeat detailed player rankings inside Auction Strategy.

Do not apply the redesign globally.

---

## 23. Backend implementation requirements

Create shared, versioned intelligence services for:

- Canonical player registry.
- Tactical player intelligence.
- Scouting interest signals.
- Franchise state.
- Recruitment mandates.
- Player eligibility.
- Franchise preference rankings.
- Competition modelling.
- Market valuation.
- Budget allocation.
- Feasible portfolio optimisation.
- Nomination and recall intelligence.
- Auction event processing.

Separate:

- Confirmed auction state.
- Hypothetical scenario state.
- Historical reference data.
- Analyst assumptions.
- Verified player statistics.

Precompute static player classifications and indexes.

Recompute only affected franchise and market calculations after relevant auction events.

Use caching, compact API payloads and lazy loading to maintain smooth page performance.

Do not run full auction simulations on every page request.

Do not overwrite existing verified performance statistics with estimated scouting information.

---

## 24. Validation and acceptance criteria

Test the following scenarios:

- Avesh acquired cheaply.
- Avesh acquired at premium.
- Deepak acquired.
- Boult acquired.
- Pathirana acquired.
- Tushar acquired.
- Nortje acquired subject to availability.
- All Set 4 targets missed.
- Lomror acquired.
- Veer acquired.
- Khilan acquired.
- All early spin AR targets missed.
- Indian pace missed until Set 9.
- Overseas pace missed until Set 12.
- Four, five and six nomination limits.
- Rival franchise acquires a common target.
- Overseas capacity exhausted.
- Budget exceeds feasible completion cost.
- Player withdrawal.
- Earlier unsold player becomes recall-eligible.
- Hypothetical scenario reset.

Ensure that:

- Budgets always reconcile.
- No player is purchased twice.
- No unavailable player is recommended as available.
- Primary phase requirements are respected.
- Alternative phases are clearly distinguished.
- Overseas limits are respected.
- All displayed XII combinations are valid.
- Fulfilled roles reduce corresponding demand.
- Missed targets trigger valid recovery routes.
- Trial interest remains an unverified signal unless confirmed.
- All tabs update consistently.
- No unrelated UI is altered.

---

## 25. Final CSK strategic conclusion

CSK should adopt an adaptive bowling-first strategy.

The primary objective is:

**One premium frontline pacer + one complementary pacer + one genuine Indian spin all-rounder.**

Preferred early recruitment windows: Sets 4, 7, 9 and 12.

Conditional opportunity: Set 6.

Starting regular-window allocation: ₹22 Cr.

Starting accelerated reserve: ₹6.05 Cr.

Minimum preferred early acquisitions: three.

Ideal early acquisitions: four.

Do not compulsorily acquire two premium pacers in Set 4.

Do not wait excessively for late-set spin all-rounders.

Use reported scouting preferences to identify management interest and credible value alternatives, without confusing them with confirmed purchases or proven performance.

The entire strategy must dynamically respond to actual prices, rival acquisitions, player availability, tactical constraints and nomination uncertainty.

Preserve this specification as the CSK franchise strategy reference for subsequent integration into the collective ten-franchise Auction Nexus intelligence engine.

