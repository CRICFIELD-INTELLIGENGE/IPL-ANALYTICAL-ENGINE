# CRICFIELD IPL 2027 — RR FRANCHISE AUCTION INTELLIGENCE MASTER SPECIFICATION

## 1. Objective

Build Rajasthan Royals' complete conditional franchise recruitment intelligence within CricField Auction Nexus.

The engine must replicate realistic franchise management decisions concerning player suitability, squad construction, recruitment priorities, market competition, price ceilings, alternative acquisitions and accelerated-round uncertainty.

Do not build a static player recommendation list.

Inherit the shared architecture established in the CSK, SRH, KKR, MI, RCB, DC and LSG master specifications.

### Data sources

- CricField_Tactical_Master_282_TACTICAL_COMPLETE(1).xlsx.
- Existing CricField player performance database.
- RR squad, retention and recruitment discussions.
- Previous set-wise auction analysis.
- Updated franchise purse and player availability information.
- Collective franchise recruitment strategies.

No RR-specific scouting graphic has been supplied. Do not invent reported trial participation, confirmed shortlists or private management intentions.

Maintain separate assessments of:

- Cricketing quality.
- Tactical eligibility.
- Recent form.
- Long-term potential.
- Management preference.
- Expected hammer price.
- Franchise-specific willingness to pay.
- Maximum feasible bid.
- Probability of auction presentation.
- Probability of successful acquisition.

---

## 2. Revised auction baseline

### Rajasthan Royals

- Starting purse: ₹27.05 Cr.
- Existing squad: 19 players.
- Vacancies: six.
- Overseas capacity: three.
- Preferred recruitment composition: three Indians and three overseas players.

### Shared franchise baseline

| Franchise | Purse | Vacancies | OS capacity |
|---|---:|---:|---:|
| CSK | ₹28.05 Cr | 6 | 2 |
| SRH | ₹40.15 Cr | 7 | 3 |
| KKR | ₹41.65 Cr | 8 | 3 |
| MI | ₹30.25 Cr | 9 | 2 |
| RCB | ₹14.15 Cr | 5 | 1 |
| DC | ₹39.50 Cr | 9 | 4 |
| LSG | ₹47.45 Cr | 7 | 3 |
| RR | ₹27.05 Cr | 6 | 3 |
| PBKS | ₹25.60 Cr | 7 | 3 |
| GT | ₹8.75 Cr | 3 | 2 |

PBKS's Marco Jansen refund is confirmed for our working baseline. Do not retain the previous ₹18.60 Cr scenario.

### Conditional franchise scenarios

LSG:

- Without Marsh refund: ₹47.45 Cr.
- With Marsh refund: ₹50.85 Cr.
- Seven or eight vacancies depending on roster-slot release.
- Three or four overseas vacancies.

DC:

- Miller available: ₹39.50 Cr.
- Miller unavailable without refund: ₹39.50 Cr.
- Hypothetical full ₹2 Cr refund: ₹41.50 Cr.
- Nine or ten vacancies depending on roster-slot release.

Keep availability, refund approval and roster-slot release independent.

### Collective purse scenarios

| Scenario | Total purse |
|---|---:|
| Confirmed PBKS refund | ₹302.60 Cr |
| PBKS + Marsh refund | ₹306 Cr |
| PBKS + Miller refund | ₹304.60 Cr |
| All three refunds | ₹308 Cr |

### Player availability

- Original player registry: 282.
- Active working pool: 281.
- Jake Fraser-McGurk: unavailable.
- Kusal Mendis: available under our agreed working baseline.
- Regular window: original Lots 1–87, Sets 1–12.
- Available regular-window players: 86.
- Fresh accelerated pool: 195 players across Sets 13–39.

Preserve all original player IDs and official lot numbers.

Treat the auction-window cutoff and four-to-six own nomination allowance as configurable assumptions.

---

## 3. Rajasthan Royals squad construction

### Existing preferred playing XII

1. Yashasvi Jaiswal
2. Vaibhav Sooryavanshi
3. Dhruv Jurel
4. Riyan Parag
5. Donovan Ferreira / Lhuan-dre Pretorius
6. Ravindra Jadeja
7. Dasun Shanaka
8. Mohammed Shami
9. Ravi Bishnoi / Manimaran Siddharth / Yash Punja
10. Jofra Archer / Nandre Burger
11. Sandeep Sharma / Brijesh Sharma
12. Indian Impact Player

Existing backup resources include:

- Shubham Dubey — Indian finishing.
- Sushant Mishra — Indian pace.
- Aman Rao Perala — opening batting.

Validate actual registered squad membership before production import.

### Preferred post-auction construction

1. Jaiswal
2. Sooryavanshi
3. Jurel
4. Parag
5. New overseas middle-order batter
6. Jadeja
7. New overseas finishing pace AR
8. Shami
9. Bishnoi / Siddharth / Punja
10. Archer / Burger / New overseas frontline pacer
11. Sandeep / Brijesh
12. New Indian PP pacer or relevant Impact Player

### Alternative overseas combinations

#### Batting-heavy

- New overseas middle-order batter.
- New overseas finishing AR.
- Archer.
- Fourth overseas player only where the playing XI and Impact Player rules permit.

#### Bowling-heavy

- Ferreira.
- New overseas AR.
- Archer.
- New overseas specialist pacer.

#### Existing batting construction

- Ferreira or Lhuan.
- Shanaka.
- Archer.
- New overseas pacer.

#### Injury contingency

- New overseas middle-order batter.
- New overseas finishing AR.
- Burger or newly acquired pacer.
- Additional overseas player where permitted.

Do not assume all overseas recruits must become simultaneous starters.

Validate the four-overseas restriction and applicable Impact Player rules.

---

## 4. Six recruitment departments

| Department | Priority | Nationality |
|---|---|---|
| Middle-order power hitter | P0/P1 | OS |
| Finishing pace AR | P0 | OS |
| Frontline pace insurance | P1 | OS |
| Powerplay pacer | P1 | IND |
| Jadeja succession | P1/P2 | IND |
| Middle-order wicketkeeper-batter | P2 | IND |

### Tactical requirements

#### Overseas middle-order batter

- Primary No. 4–6 batting.
- Ability to accelerate against spin and pace.
- Prefer meaningful middle/death-over batting effectiveness.
- Right-handed batting may improve the existing batting balance.
- Do not make handedness compulsory.

#### Overseas finishing pace AR

- Prefer primary batting at No. 6–7.
- Batting-first or genuine dual-skill orientation preferred.
- Credible supplementary seam.
- Do not equate bowling-first ARs with specialist finishers.

#### Overseas frontline pace

- Prefer genuine PP/death or all-phase flexibility.
- Specialist death or PP can be selected when complementary.
- Protect Archer and Burger availability.

#### Indian PP pace

- Genuine new-ball wicket-taking.
- Prefer PP-primary or credible dual-phase eligibility.
- Bowling-arm flexibility based on the retained combination.

#### Jadeja succession

- Prefer left-handed batting and left-arm orthodox spin.
- Primary or credible alternative batting at No. 5–8.
- Genuine bowling contribution.
- Developmental recruitment is acceptable because Jadeja remains available.

#### Indian wicketkeeper

- Prefer middle-order batting at No. 3–6.
- Genuine wicketkeeping ability.
- Avoid unnecessary opening-batter duplication.

---

## 5. Primary overseas batting window — Set 1

| Player | Lot | Base price | Primary batting | Estimated market |
|---|---:|---:|---|---:|
| Bevon Jacobs | 1 | ₹2 Cr | 5–6 | ₹2–5 Cr |
| Daryl Mitchell | 2 | ₹2 Cr | 4–5 | ₹2–5 Cr |
| Shimron Hetmyer | 6 | ₹2 Cr | 3, 5–6 | ₹7–12 Cr |

### Recent T20 evidence from the tactical workbook

| Player | Runs | Innings | Strike rate |
|---|---:|---:|---:|
| Hetmyer | 1250 | 50 | 169.61 |
| Jacobs | 718 | 23 | 155.41 |
| Mitchell | 611 | 23 | 144.79 |

These are aggregate recent T20 figures, not measured middle/death-over strike rates.

Adjust evaluations for batting position, competition level, opposition quality and sample reliability.

### Proposed RR-specific bidding policies

- Jacobs: ₹4–5 Cr normal ceiling.
- Mitchell: ₹3–4 Cr normal ceiling.
- Hetmyer: ₹8–10 Cr normal ceiling.

These are provisional strategic ceilings, not predicted hammer prices.

### Critical decision logic

Jacobs appears before Mitchell and Hetmyer.

If Jacobs is available around ₹2.5–3 Cr, evaluate whether the immediate value acquisition is better than waiting for Hetmyer.

The engine must compare:

- Immediate player quality.
- Probability of obtaining Hetmyer later.
- Expected additional expenditure.
- Remaining AR recruitment budget.
- Overseas capacity.
- Remaining specialist pace requirement.
- Probability of an eligible recall.

Do not assume RR can return immediately to Jacobs after missing Hetmyer.

A previously passed player must be handled according to actual sale status and recall eligibility.

---

## 6. Alternative overseas middle-order supply

| Player | Set | Primary batting | Additional skill |
|---|---:|---|---|
| Ben Stokes | 2 | 4–5 | Pace AR |
| Dian Forrester | 2 | 6–7 | Pace AR |
| Connor Esterhuizen | 3 | 1–2, 4 | Wicketkeeping |
| Dan Lawrence | 11 | 4–5 | Off-spin |
| James Coles | 11 | 3–4 | LA orthodox |
| Michael Bracewell | 11 | 5–6 | Off-spin |
| Nikhil Chaudhary | 11 | 5–6 | Leg-spin |
| Wiaan Mulder | 11 | 5–6 | Pace AR |
| Roston Chase | 18 | 4 | Off-spin |
| Mohammad Nabi | 18 | 6–7 | Off-spin |
| Jason Smith | 25 | 5–6 | Pace utility |

Conditional top-order restructuring options:

- Shai Hope — S3.
- Andries Gous — S15.
- Paul Walter — S20.

These must not be ranked identically to natural lower-middle-order power hitters.

The overseas middle-order specialist supply is concentrated in Set 1. Later alternatives are more frequently all-rounders or players requiring batting-order restructuring.

---

## 7. Primary overseas finishing AR — Set 2

| Player | Batting | Primary bowling | Orientation | Estimated market |
|---|---|---|---|---:|
| Ben Stokes | 4–5 | Middle + death | Batting-first | ₹9–14 Cr |
| Dian Forrester | 6–7 | Middle + death | Batting-first | ₹1–4 Cr |
| Shamar Springer | 7–8 | Middle + death | Bowling-first | ₹2–5 Cr |
| Nathan Smith | 7–8 | PP + death | Bowling-first | ₹1–3.5 Cr |
| Duan Jansen | 7–9 | PP | Bowling-first | ₹1.5–4 Cr |
| Rachin Ravindra | 1–3 | Middle spin | Batting-first | ₹2–5 Cr |
| Wanindu Hasaranga | 7–8 | Middle leg-spin | Bowling-first | ₹5–9 Cr |

Rachin and Hasaranga are alternative tactical constructions, not exact finishing pace AR replacements.

### Stokes assessment

Use ₹12 Cr as the central premium acquisition scenario.

Evaluate:

- Established career quality.
- Historical IPL experience.
- Batting flexibility.
- Current fitness.
- Tournament availability.
- Actual bowling workload.
- Lack of recent T20 evidence in the workbook.

Stokes is primarily a No. 4–5 batter.

If acquired, restructure Parag, Jadeja and the middle order rather than automatically placing Stokes at No. 7.

### Forrester assessment

Primary batting: No. 6–7.

Recent workbook sample:

- 511 runs.
- Strike rate: 146.84.
- Nine wickets across 13 bowling innings.
- Bowling economy: 8.14.

Forrester provides a more natural positional fit for RR's finishing requirement.

However, his IPL readiness and ability to provide dependable bowling overs require validation.

His proposed normal acquisition range is ₹2–4 Cr, with conditional stretch depending on rival competition and remaining portfolio feasibility.

---

## 8. Conditional Set 1 and Set 2 strategy

### Route A — Jacobs acquired

- Middle-order batting requirement provisionally addressed.
- Promote Stokes or Forrester according to price.
- Preserve specialist pace and Indian recruitment budgets.

### Route B — Hetmyer acquired

- Established finishing batting secured.
- Reduce premium Stokes willingness to pay.
- Prefer Forrester or a complementary bowling-led AR.
- Protect remaining overseas pace slot.

### Route C — Mitchell acquired

- Middle-order stability improves.
- Prioritise finishing acceleration.
- Prefer a natural No. 6–7 batting AR.

### Route D — All Set 1 targets missed

- Increase Set 2 batting-first AR importance.
- Retain Ferreira/Lhuan as existing batting alternatives.
- Protect Set 11 recovery pathways.

### Route E — Stokes acquired

- Reconfigure the middle order.
- Do not assume dependable four-over bowling.
- Reduce further premium overseas expenditure.
- Protect all remaining structural requirements.

### Route F — Forrester acquired

- Lower-middle-order batting improves.
- Preserve additional funds for Indian PP, Jadeja succession and overseas pace.
- Evaluate whether supplementary seam is adequate.

### Route G — Bowling-first AR acquired

- Improve specific bowling phase.
- Retain unresolved finishing requirement.
- Consider Shanaka, Ferreira, Indian finishing or further batting restructuring.

### Route H — Both batting windows missed

Do not panic-buy unsuitable players.

- Preserve Set 11 batting AR opportunities.
- Use Ferreira and Shanaka where viable.
- Reassess specialist pace in Sets 4 and 12.
- Preserve eligible overseas batting recalls.
- Increase nomination priority for later batting-led ARs.

---

## 9. Overseas pace AR recovery

| Player | Set | Batting | Orientation | Primary bowling |
|---|---:|---|---|---|
| Keemo Paul | 11 | 6–7 | Bowling-first | Middle |
| Tom Curran | 11 | 6–7 | Bowling-first | PP + middle |
| Wiaan Mulder | 11 | 5–6 | Dual-skill | PP + middle |
| Will Sutherland | 11 | 6–7 | Bowling-first | Middle |
| Daniel Sams | 18 | 6–7 | Bowling-first | Death |
| David Wiese | 18 | 7 | Bowling-first | PP + death |
| Matthew Forde | 18 | 8 | Bowling-first | PP |
| Nqobani Mokoena | 18 | 10 | Bowling-first | PP + death |
| Paul Walter | 20 | 1–2 | Batting-first | Death |
| Jason Smith | 25 | 5–6 | Batting-first | Middle |
| Eathan Bosch | 25 | 8–9 | Bowling-first | PP |
| Zak Foulkes | 25 | 7–9 | Bowling-first | PP |
| Jordan Thompson | 32 | 6–8 | Bowling-first | Death |
| Amshi de Silva | 38 | 8–9 | Bowling-first | PP + death |

### Important distinctions

- Mulder provides genuine dual-skill flexibility.
- Tom Curran and Sutherland remain bowling-led options.
- Sams offers death bowling and lower-order batting.
- Walter is primarily an opener.
- Jason Smith is among the more relevant later batting-first middle-order candidates.
- Mokoena and other limited-evidence prospects must remain appropriately flagged.

Do not treat every player in an all-rounder set as an equivalent finishing AR.

---

## 10. Overseas specialist pace recruitment

### Set 4

| Player | Primary phase | Estimated market |
|---|---|---:|
| Anrich Nortje | PP + death | ₹2–5 Cr |
| Matheesha Pathirana | Death | ₹10–16 Cr |
| Trent Boult | PP | ₹7–12 Cr |

Nortje represents a potential value opportunity, subject to fitness.

Pathirana is relevant if death bowling remains an essential gap.

Boult is relevant if new-ball bowling quality is prioritised.

Previous association with RR is a contextual preference signal, not proof of current management interest.

### Overseas PP + death / multi-phase

- S4: Anrich Nortje.
- S12: Spencer Johnson.
- S19: Fazalhaq Farooqi, Gerald Coetzee.
- S19: Ottneil Baartman — all-phase.
- S26: Dushmantha Chameera, Lizaad Williams.
- S30: Matthew Potts, Richard Gleeson.

### Overseas death / middle-death

- S4: Matheesha Pathirana.
- S12: Shamar Joseph.
- S18: Daniel Sams — bowling AR.
- S23: Tom Balkin.
- S32: Jordan Thompson — bowling AR.

### Overseas powerplay

- S4: Trent Boult.
- S12: Sonny Baker, Riley Meredith.
- S19: Adam Milne, Blessing Muzarabani, Dilshan Madushanka, Will O'Rourke.
- S23: Jakeem Pollard.
- S26: Kwena Maphaka, Billy Stanlake, Matthew Fisher.
- S29: JJ Basson.
- S30: Jayden Seales, Reece Topley, Blair Tickner.

### Middle-over pace

- S12: Mahli Beardman.
- S36: Gideon Peters.

Distinguish genuine PP specialists from PP/middle profiles and alternative-phase classifications.

Do not rank Beardman as a primary PP or death specialist.

### Preferred accelerated pace pathways

Baartman, Farooqi, Coetzee and Muzarabani should receive substantial consideration according to the remaining phase requirement.

They provide credible reasons for RR to avoid unnecessary premium Set 4 bidding wars.

---

## 11. Indian powerplay recruitment

RR requires new-ball pace insurance for Shami and Sandeep.

### Regular-window options

| Player | Set | Bowling arm | Primary phase | Estimated market |
|---|---:|---|---|---:|
| Deepak Chahar | 4 | Right | PP | ₹7–11 Cr |
| Akash Deep | 4 | Right | PP | ₹1.5–4 Cr |
| Jaydev Unadkat | 4 | Left | PP + middle | ₹1–2.5 Cr |
| Tushar Deshpande | 4 | Right | PP + death | ₹4–8 Cr |
| Sukhdeep Singh Bajwa | 7 | Right | PP | ₹0.50–2 Cr |
| Abhilash Shetty | 9 | Left | PP | ₹1–3 Cr |
| Naman Tiwari | 9 | Left | PP | ₹1–3.5 Cr |
| Money Grewal | 9 | Right | PP | ₹0.50–2 Cr |
| Onkar Tarmale | 9 | Right | PP | ₹0.30–1.5 Cr |
| Mohammed Izhar | 9 | Left | PP + death | ₹1.5–4 Cr |
| Raj Limbani | 9 | Right | PP + death | ₹2–5 Cr |
| Satyanarayana Raju | 9 | Right | PP + death | ₹2–5 Cr |
| Shivam Mavi | 12 | Right | PP | ₹0.75–2.5 Cr |

### Accelerated PP alternatives

- S14: Nachiket Bhute, Yudhvir Singh — bowling ARs.
- S16: M Nidheesh, Ishant Sharma, Harsh Raj, Rishabh Rajput, Simarjeet Singh.
- S19: Umesh Yadav.
- S21: Ayush Vartak, Tripuresh Singh, RS Ambrish.
- S23: Kuldip Yadav, Navpreet Singh, Pranav Ragavendra.
- S29: Vidwath Kaverappa, Rakshan Readdi, Arbind Rai, Atif Mushtaq, Vijay Kumar.
- S33: Lalit Yadav, Jitender Rana, Ganesh Suthar, Manit Jasrotia.
- S35: Atit Sheth.
- S36: Harsh Tanna, Irfan Umair, Sunil Kumar.
- S38–39: Aryan Pandey, Irfan ul-Haq.

### Accelerated dual-phase alternatives

- S16: Chetan Sakariya.
- S21: Deepesh Devendran.
- S23: KM Asif, Sayan Ghosh.
- S32: Eden Apple Tom.
- S33: Parush Mandal.
- S36: Ajay Yadav, subject to evidence and identity validation.

### Tactical restrictions

- Avesh is primarily death-led.
- Pratyush is middle/death-led.
- Umran is middle-led.

Do not rank these players as exact primary PP solutions.

Use measured phase effectiveness separately from tactical eligibility.

### Management preference

RR should primarily investigate Naman, Abhilash, Money Grewal, Limbani, Raju and Izhar in Set 9.

Premium Set 4 Indian pace spending is optional rather than compulsory.

---

## 12. Jadeja succession recruitment

The preferred profile is left-handed batting with left-arm orthodox spin.

Because Jadeja remains available, RR can pursue development rather than pay an immediate-starter premium.

### Regular-window options

| Player | Set | Batting | Orientation | Estimated market |
|---|---:|---|---|---:|
| Mahipal Lomror | 6 | 4–7 | Batting-led supplementary spin | ₹1.5–4 Cr |
| Khilan Patel | 7 | 5–6 | Bowling-first | ₹2–6 Cr |
| Prashant Veer | 7 | 6–7 | Bowling-first | ₹4–9 Cr |
| Vikalp Tiwari | 7 | 3–4 | Batting-first | ₹0.30–2 Cr |

Khilan appears before Veer in the working auction order.

If Khilan is available at value, evaluate the opportunity cost of waiting for Veer.

Lomror must not be treated as a dependable Jadeja-equivalent bowler solely because of supplementary left-arm spin.

Vikalp is primarily a top/middle-order batting option.

### Accelerated alternatives

| Player | Set | Hand | Primary batting | Orientation |
|---|---:|---|---|---|
| Emanjot Singh Chahal | 14 | Right | 5 | Bowling-first |
| Ajay Mandal | 20 | Left | 5 | Bowling-first |
| Kartik Yadav | 21 | Left | 8–9 | Bowling-first |
| Aman Bhadoriya | 28 | Right | 4–5 | Batting-first |
| Aryaman Singh | 28 | Right | 8 | Bowling-first |
| Atharva Ankolekar | 32 | Left | 6 | Bowling-first |
| Madhav Singh Pathania | 32 | Left | 7–8 | Bowling-first |
| Swapnil Singh | 32 | Right | 8 | Bowling-first |
| Yuvraj Chaudhary | 35 | Left | 1–2 | Batting-first |
| Sammar Gajjar | 37 | Left | 5–6 | Bowling-first |
| Shubhang Hegde | 37 | Left | 5–6 | Dual-skill |
| Vanshaj Sharma | 37 | Left | 7–8 | Bowling-first |
| Harsh Tyagi | 38 | Left | 7–8 | Bowling-first |

Ajay Mandal's registered and tactical bowling-style discrepancy must be resolved before applying exact specialist filters.

### Important developmental candidates

Shubhang Hegde:

- 275 recent runs.
- Batting SR: 137.50.
- 14 wickets.
- Economy: 7.62.
- Nine batting innings.
- Twelve bowling innings.

Atharva Ankolekar:

- 37 recent runs.
- Batting SR: 168.18.
- 13 wickets.
- Economy: 9.36.
- Six batting innings.
- Eight bowling innings.

These workbook snapshots have different sample sizes and competition contexts.

Hegde is particularly relevant because of his batting, powerplay spin and middle-over spin profile.

RR can defer Jadeja succession into acceleration more safely than CSK, but must protect credible nomination alternatives.

### Alternative spin philosophy

An additional off-spin batting AR can provide tactical variety, but does not automatically fulfil Jadeja succession.

Additional specialist wrist-spin should only be prioritised if management deliberately reallocates a planned recruitment slot.

---

## 13. Indian middle-order wicketkeeper recruitment

RR already possesses Jurel and overseas wicketkeeping resources.

Prefer middle-order wicketkeeping insurance rather than another compulsory opening wicketkeeper.

### Regular-window candidates

| Player | Set | Position | Hand | Estimated market |
|---|---:|---|---|---:|
| Bipin Saurabh | 8 | 3 | Right | ₹0.30–1.5 Cr |
| Ravi Singh | 8 | 4–5 | Left | ₹1–4 Cr |
| Tejasvi Dahiya | 8 | 4–5 | Right | ₹1–4 Cr |
| SDNV Prasad | 8 | 6 | Left | ₹0.30–2 Cr |
| Abishek Porel | 8 | 1–3 | Left | ₹2–5 Cr |
| Mohammed Azharuddeen | 8 | 1–2 | Right | ₹1–3 Cr |

Ravi and Dahiya offer greater direct middle-order fit.

Porel and Azharuddeen are conditional top-order restructuring alternatives.

### Accelerated options

| Player | Set | Primary batting |
|---|---:|---|
| Harvansh Pangalia | 15 | Middle order |
| Kunal Singh Rathore | 15 | 3, 5 |
| Robin Minz | 15 | 7 |
| Ruchit Ahir | 15 | 6–7 |
| Aryan Juyal | 15 | Top order, alternative MO |
| Ashish Siwach | 22 | 6–7 |
| Dinesh Bana | 22 | 6–7 |
| Aditya Raval | 22 | 5–6 |
| Rituraj Sharma | 22 | 3 |

Ruchit is classified as a backup/non-specialist wicketkeeper in the workbook. Do not assume full specialist keeping equivalence.

Prioritise:

- Ravi/Dahiya for No. 4–5.
- Rathore for No. 3/5 flexibility.
- SDNV Prasad, Robin Minz or Bana for lower-order keeping.
- Harvansh and Siwach for developmental middle-order depth.

This department can generally be deferred into acceleration.

---

## 14. Regular-window roadmap

| Set | Instruction | Initial urgency |
|---|---|---|
| S1 | Jacobs, Hetmyer, Mitchell | Critical |
| S2 | Stokes, Forrester, complementary AR | Critical |
| S3 | Conditional overseas WK/batting | Low |
| S4 | Value overseas specialist pace | Conditional |
| S5 | Overseas specialist spin | Low |
| S6 | Lomror or domestic batting opportunity | Selective |
| S7 | Khilan, Veer, Indian AR | Major |
| S8 | Ravi, Dahiya, SDNV Prasad | Major |
| S9 | Indian PP and dual-phase pace | High |
| S10 | Additional specialist spin | Low |
| S11 | Overseas batting/pace AR recovery | High if unresolved |
| S12 | Overseas specialist pace recovery | Major |

Four primary acquisition groups:

1. Overseas middle-order batting — S1.
2. Overseas finishing pace AR — S2/S11.
3. Indian PP pace — S9.
4. Best available Jadeja succession or specialist pace opportunity — S4/S7/S12.

Target at least one major overseas batting acquisition during Sets 1–2.

Ideally acquire both at a reasonable combined price.

If both are missed, promote Set 11 and alternative retained-player constructions.

---

## 15. Initial budget architecture

| Department | Allocation |
|---|---:|
| Overseas middle-order batter | ₹7.50 Cr |
| Overseas finishing pace AR | ₹5.50 Cr |
| Overseas frontline pace | ₹5 Cr |
| Indian PP pacer | ₹3 Cr |
| Indian Jadeja succession | ₹3 Cr |
| Indian middle-order WK | ₹2 Cr |
| General reserve | ₹1.05 Cr |
| Total | ₹27.05 Cr |

Shared brackets:

- Overseas batting and finishing AR: ₹13 Cr.
- Specialist overseas and Indian pace: ₹8 Cr.
- Jadeja succession and wicketkeeping: ₹5 Cr.
- General reserve: ₹1.05 Cr.

### Timing allocation

- Regular-window envelope: ₹20 Cr.
- Accelerated reserve: ₹7.05 Cr.
- Approximate ratio: 74:26.

Do not double-count timing budgets and role allocations.

The shared ₹13 Cr overseas batting bracket can stretch towards ₹15–16 Cr if all remaining essential roles remain affordable.

Do not automatically stretch towards ₹20–23 Cr merely because both Hetmyer and Stokes are available.

---

## 16. Dynamic budget transfer rules

### Cheap Jacobs acquisition

Transfer genuine savings towards:

- Finishing pace AR.
- Overseas frontline pace.
- Indian PP pace.
- Jadeja succession.

### Premium Hetmyer acquisition

Reduce:

- Stokes willingness to pay.
- Optional premium specialist pace.
- Expensive developmental acquisitions.

Protect genuine remaining finishing and bowling requirements.

### Cheap Forrester acquisition

Increase flexibility for:

- Overseas pace.
- Indian PP.
- Jadeja succession.
- Additional quality in the wicketkeeping department.

### Premium Stokes acquisition

Reassess:

- Batting order.
- Genuine finishing coverage.
- Bowling workload.
- Remaining specialist pace allocation.
- Completion feasibility.

### Missed overseas batting acquisition

Do not automatically treat the allocated budget as savings.

Either:

1. Protect the unresolved requirement and later replacement budget; or
2. Remove the requirement through a genuinely viable Ferreira/Shanaka construction.

### Maximum bid calculation

Maximum feasible bid = Remaining purse − Protected completion cost.

Protected completion cost must represent a viable set of remaining player acquisitions, satisfying:

- Available squad slots.
- Overseas limits.
- Primary tactical requirements.
- Genuine role coverage.
- Player uniqueness.
- Official reserve prices.
- Likely availability.
- Nomination and recall constraints.

---

## 17. Illustrative early portfolios

| Route | Hypothetical acquisitions | Spend | Remaining |
|---|---|---:|---:|
| A — Batting value | Jacobs 3 + Forrester 3 + Raju 3 + Khilan 3 | ₹12 Cr | ₹15.05 Cr |
| B — Hetmyer priority | Hetmyer 10 + Forrester 3 + Naman 2 + Dahiya 2 | ₹17 Cr | ₹10.05 Cr |
| C — Stokes premium | Jacobs 2 + Stokes 12 + Khilan 2 + Money 1 | ₹17 Cr | ₹10.05 Cr |
| D — Early batting missed | Johnson 5 + Naman 2 + Ravi 2 + Veer 5 + Bracewell 4 | ₹18 Cr | ₹9.05 Cr |
| E — Premium PP | Jacobs 3 + Forrester 3 + Boult 9 + Ravi 2 | ₹17 Cr | ₹10.05 Cr |
| F — Bowling-led AR | Jacobs 3 + Springer 3 + Dahiya 2 + Naman 2 + Khilan 2 | ₹12 Cr | ₹15.05 Cr |

### Route A remaining requirements

- Overseas specialist pace.
- Indian middle-order wicketkeeper.

### Route B remaining requirements

- Overseas specialist pace.
- Jadeja succession.

### Route C remaining requirements

- Overseas specialist pace.
- Indian middle-order wicketkeeper.
- Validate Stokes batting deployment.

### Route D remaining requirements

- One overseas squad position.
- Resolve whether batting-first pace AR remains necessary.
- Bracewell provides spin, not pace.
- A valid retained-player restructuring may be required.

### Route E remaining requirements

- Indian Jadeja succession.
- Indian PP pace.
- All three overseas vacancies filled.

### Route F remaining requirements

- Overseas specialist pace.
- Finishing workload may remain partially unresolved.

All portfolios are hypothetical.

Simulate each acquisition in actual presentation order and reject combinations that fail tactical, financial or nationality constraints.

Do not assume simultaneous player availability merely because a portfolio reconciles arithmetically.

---

## 18. Cross-franchise competition intelligence

| RR target | Major projected competitors |
|---|---|
| Jacobs | DC, LSG, RCB |
| Hetmyer | DC if Miller unavailable, LSG |
| Stokes | MI, LSG, PBKS conditionally |
| Forrester | MI, LSG, GT |
| Pathirana | CSK, KKR, DC, LSG, PBKS |
| Nortje | CSK, KKR, DC, LSG |
| Veer / Khilan | CSK, RCB, LSG |
| Ravi / Dahiya | KKR, MI, DC, LSG |
| Naman / Abhilash | CSK, MI, SRH, RCB |
| Raju / Limbani | CSK, KKR, MI, DC, RCB |
| Mulder / Bracewell | MI, LSG, SRH, PBKS |
| Baartman / Farooqi | CSK, KKR, DC, LSG, PBKS |

### DC Miller contingency

If Miller remains available:

- Reduce DC's compulsory overseas finishing demand.
- RR may face less competition for Hetmyer and Jacobs.

If Miller becomes unavailable:

- Increase projected DC demand for overseas middle-order batting.
- Recalculate RR's buy-now versus wait decision before Jacobs.
- Increase the opportunity cost of deliberately waiting for Hetmyer.

### LSG Marsh contingency

Evaluate both ₹47.45 Cr and ₹50.85 Cr scenarios.

Do not treat LSG as a permanent bidder for every overseas batter and AR.

Recalculate its actual opening, batting and pace requirements following each acquisition.

### PBKS confirmed Jansen refund

Use ₹25.60 Cr, seven vacancies and three overseas slots.

Increase PBKS's potential competition for:

- Bowling-first overseas pace ARs.
- Genuine dual-skill overseas ARs.
- Multi-phase frontline pace.
- Indian bowling resources.

Do not retain a no-refund PBKS financial branch.

### MI dependency

MI's chosen Hardik replacement construction significantly affects competition for Stokes, Forrester and Mulder.

If MI acquires a batting-first overseas pace AR, reduce subsequent redundant demand.

---

## 19. Recruitment assurance

RR has six vacancies and three overseas positions.

Preferred early acquisition count: three to four.

| Own nomination allowance | Arithmetic early minimum | Preferred early acquisitions |
|---:|---:|---:|
| 4 | 2 | 3–4 |
| 5 | 1 | 3 |
| 6 | 0 | 2–3 |

Arithmetic minimum assumes one own nomination per unresolved vacancy.

It does not guarantee acquisition.

Apply the shared configurable strategic targets:

- At least 60% coverage of essential recruitment departments.
- At least 50% of covered essential departments fulfilled by genuine first-choice targets.
- Adequate retained-core protection.
- Financial capacity for unresolved roles.

RR should prioritise the quality of its overseas batting coverage rather than simply maximising early purchase count.

Three acquisitions covering the correct departments can be more valuable than four purchases that leave finishing unresolved.

---

## 20. Accelerated nomination optimisation

At the end of Set 12, dynamically identify:

1. Remaining starting requirements.
2. Remaining backup requirements.
3. Own priority nominations.
4. Probable rival nominations.
5. Common-demand players.
6. Previously unsold recall candidates.
7. Fresh nomination-dependent players.
8. Insurance alternatives.
9. Eliminated or redundant players.
10. Feasible remaining portfolios.

### Unresolved overseas middle-order batting

Prioritise:

- Roston Chase.
- Mohammad Nabi.
- Jason Smith.
- Eligible earlier batting recalls.
- Viable retained-player restructuring.

### Unresolved overseas batting-first pace AR

Prioritise:

- Jason Smith.
- Paul Walter through alternative batting construction.
- Eligible Stokes or Forrester recalls.
- Other validated workbook candidates.

### Unresolved bowling-first overseas AR

Prioritise:

- Daniel Sams.
- David Wiese.
- Matthew Forde.
- Zak Foulkes.
- Jordan Thompson.

### Unresolved overseas frontline pace

Prioritise exact-fit profiles among:

- Ottneil Baartman.
- Fazalhaq Farooqi.
- Gerald Coetzee.
- Blessing Muzarabani.
- Dushmantha Chameera.
- Other eligible phase-specific alternatives.

### Unresolved Indian PP

- M Nidheesh.
- Chetan Sakariya.
- Simarjeet Singh.
- Vidwath Kaverappa.
- Rakshan Readdi.
- Other exact-fit alternatives.

### Unresolved Jadeja succession

- Atharva Ankolekar.
- Shubhang Hegde.
- Sammar Gajjar.
- Vanshaj Sharma.
- Madhav Singh Pathania.
- Other credible left-arm spin ARs.

### Unresolved Indian middle-order WK

- Kunal Singh Rathore.
- Harvansh Pangalia.
- Robin Minz.
- Dinesh Bana.
- Ashish Siwach.

Do not prioritise later-set prospects without accounting for their probability of being nominated.

---

## 21. Example accelerated nomination scenario

Assume RR purchases:

- Jacobs: ₹3 Cr.
- Forrester: ₹3 Cr.
- Naman: ₹2 Cr.

Remaining state:

- Purse: ₹19.05 Cr.
- Vacancies: three.
- Overseas vacancies: one.

Remaining departments:

- Overseas specialist pace.
- Jadeja succession.
- Indian middle-order WK.

### Five-request illustration

| Request | Player | Purpose |
|---:|---|---|
| 1 | Kunal Singh Rathore | Indian MO/WK |
| 2 | Ottneil Baartman | Overseas multi-phase pace |
| 3 | Shubhang Hegde | Jadeja succession |
| 4 | Atharva Ankolekar | Spin AR insurance |
| 5 | Farooqi or eligible earlier pace recall | Overseas pace insurance |

If Baartman or Farooqi is likely to be nominated by multiple rival franchises, consider protecting another Indian option through RR's own request.

Do not assume rival nominations are guaranteed.

Evaluate own nomination insurance, acquisition probability and protected completion cost jointly.

---

## 22. Player ranking methodology

Maintain separate rankings for:

1. Universal cricketing quality.
2. Primary tactical category.
3. Alternative tactical category.
4. Nationality-specific role ranking.
5. RR tactical suitability.
6. RR management preference estimate.
7. Market-adjusted recruitment preference.
8. Live conditional priority.
9. Nomination urgency.
10. Portfolio contribution.

A higher-quality player may be a lower-priority RR acquisition because of price, role overlap or overseas limitations.

A cheaper player may have higher acquisition preference because they preserve a stronger complete squad portfolio.

Do not hide these distinctions inside one unexplained aggregate fit score.

---

## 23. Recruitment Navigator requirements

Navigator must inherit RR's actual live unresolved recruitment state.

### Overseas middle-order filter

- Franchise: RR.
- Nationality: OS.
- Primary or acceptable alternative position: 4–6.
- Batting acceleration requirements.
- Market price.
- Team-specific bid ceiling.
- Remaining overseas capacity.

### Overseas finishing pace AR filter

- Nationality: OS.
- Primary batting: 6–7.
- Batting-first or genuine dual-skill.
- Bowling style: pace.
- Credible bowling contribution.
- Remaining auction window.

### Indian PP filter

- Nationality: IND.
- Primary bowling phase: PP.
- Genuine dual-phase alternatives allowed.
- Bowling-arm preference.
- Current budget.
- Available players only.

### Jadeja succession filter

- Nationality: IND.
- Spin AR.
- Prefer LHB + LA orthodox.
- Batting position: 5–8.
- Separate batting-first and bowling-first classifications.
- Evidence confidence.
- Nomination and recall eligibility.

### Indian middle-order WK filter

- Nationality: IND.
- Genuine WK ability.
- Primary or credible alternative batting: 3–6.
- Available auction window.
- Remaining budget.

These filters must update after every successful acquisition, failed bid, rival purchase, pass or withdrawal.

---

## 24. Auction Nexus integration

Inherit the shared eleven-tab architecture.

### Player Pool

Display canonical identity, availability, performance, tactical profile and evidence status.

### Role Matrix

Display exact batting positions, bowling phases, handedness, styles and AR orientation.

### Franchises

Display RR squad construction, playing XII permutations, vacancies and unresolved requirements.

### Auction Strategy

Display:

- Overseas batting acquisition decision tree.
- Set 1 Jacobs versus Hetmyer opportunity cost.
- Set 2 Stokes versus Forrester allocation.
- Shared overseas batting budget.
- Conditional pace requirements.
- Jadeja succession pathways.
- Domestic wicketkeeping needs.
- Recruitment assurance.
- Nomination readiness.
- Rival franchise contingency impact.

### Playbook

Display actual set-wise gain, miss, pass and recovery instructions.

### Navigator

Display exact-fit player rankings under the selected requirement.

### Competition

Display genuine competing franchises and their changing budget constraints.

### Market

Display scarcity, alternative supply, likely auction presentation and waiting risk.

### Sets

Display regular-window availability, fresh accelerated prospects and recall eligibility.

### Price Lab

Display expected market price, RR willingness to pay and maximum feasible bid separately.

### Live Room

Display the current player, tactical relevance, bidding state, competing teams, downstream consequences and buy/wait/withdraw recommendations.

All tabs must share one canonical backend state.

Do not redesign unrelated pages.

---

## 25. Backend implementation requirements

Use the shared services already defined for the previous franchises:

- Canonical player registry.
- Tactical player intelligence.
- Franchise state and availability.
- Recruitment mandates.
- Tactical eligibility.
- Preference rankings.
- Competition intelligence.
- Market valuation.
- Dynamic budget allocation.
- Portfolio optimisation.
- Nomination optimisation.
- Recall eligibility.
- Auction event processing.

Maintain separate states for:

- Confirmed auction outcomes.
- Hypothetical portfolios.
- Historical reference scenarios.
- Verified statistics.
- Analyst assumptions.
- Unconfirmed player availability reports.

Precompute static classifications and player indexes.

Recompute only affected franchise and market services following relevant events.

Use caching and compact payloads.

Do not run exhaustive full-auction simulations on every page request.

---

## 26. Validation and acceptance tests

Test:

- Jacobs acquired at bargain price.
- Jacobs deliberately passed.
- Hetmyer acquired at premium.
- DC competes for Hetmyer following Miller unavailability.
- Stokes acquired at ₹12 Cr.
- Hetmyer and Stokes combined spending becomes excessive.
- Forrester acquired cheaply.
- Springer or Nathan Smith acquired.
- Both early overseas batting targets missed.
- Ferreira/Shanaka alternative construction.
- Nortje acquired subject to fitness.
- Pathirana acquired at premium.
- Overseas PP and death requirements distinguished.
- Naman or Abhilash acquired.
- Raju or Limbani acquired.
- Khilan acquired before Veer.
- Jadeja succession deferred.
- Indian middle-order WK acquired.
- All three overseas slots exhausted.
- Four, five and six nomination allowances.
- PBKS ₹25.60 Cr confirmed purse.
- Both LSG Marsh purse scenarios.
- DC Miller availability and hypothetical refund.
- Rival acquisitions reducing demand.
- Player withdrawal.
- Earlier unsold recall.
- Hypothetical scenario reset.

Ensure:

- All purse calculations reconcile.
- No player is purchased twice.
- Original lot order is respected.
- No unavailable player is recommended as available.
- All playing combinations respect overseas and Impact Player restrictions.
- Primary and alternative roles remain distinct.
- Failed bids trigger valid recovery routes.
- Genuine savings are separated from unresolved requirement budgets.
- All eleven tabs update consistently.

---

## 27. Final Rajasthan Royals strategic policy

Auction philosophy:

**Overseas batting-first recruitment with selective specialist bowling insurance and long-term Indian succession planning.**

Primary strategy:

1. Secure an overseas middle-order batter during Set 1 where value is available.
2. Secure a batting-first finishing pace AR during Set 2 or through Set 11 recovery.
3. Protect a genuine overseas specialist pace option.
4. Target Indian new-ball bowling in Set 9.
5. Acquire Jadeja succession at value, either in Set 7 or acceleration.
6. Recruit a suitable Indian middle-order wicketkeeper.

Preferred early acquisition count: three to four.

Starting regular-window envelope: ₹20 Cr.

Accelerated reserve: ₹7.05 Cr.

Shared overseas batting bracket: ₹13 Cr, transferable when the remaining portfolio remains feasible.

Preferred value scenario:

**Jacobs + Forrester + Indian PP pacer + affordable Jadeja succession.**

Do not make Hetmyer and Stokes compulsory premium purchases.

Use retained resources to preserve tactical flexibility if early overseas targets become excessively expensive.

All market valuations and estimated management preferences must remain provisional until the final ten-franchise collective calibration is completed.

Preserve this specification as the Rajasthan Royals franchise strategy reference within CricField Auction Nexus.