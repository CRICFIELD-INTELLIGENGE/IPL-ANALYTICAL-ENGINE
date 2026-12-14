# CRICFIELD IPL 2027 — MI FRANCHISE AUCTION INTELLIGENCE MASTER SPECIFICATION

## 1. Objective and data sources

Build Mumbai Indians' complete conditional auction intelligence within CricField Auction Nexus.

Use:

- `CricField_Tactical_Master_282_TACTICAL_COMPLETE(1).xlsx`.
- Existing CricField player performance databases.
- MI squad, retention and trade scenario.
- Supplied MI scouting graphic containing 42 reported entries.
- Previous MI recruitment discussions.
- Revised auction availability and franchise purse information.
- Shared architecture defined in the CSK, SRH and KKR specifications.

Build a dynamic franchise recruitment engine, not a static shortlist.

Maintain independent assessments of player quality, tactical eligibility, management preference, reported scouting interest, expected market price and maximum feasible franchise bid.

## 2. Starting auction state

MI:

- Purse: ₹30.25 Cr.
- Vacancies: nine.
- Overseas capacity: two.
- Preferred recruitment composition: seven Indians and two overseas players.
- Average available purse per vacancy: approximately ₹3.36 Cr.

Shared working baseline:

- 282 original player identities.
- 281 active players.
- Jake Fraser-McGurk unavailable.
- Kusal Mendis included.
- 86 available players in Sets 1–12.
- 195 fresh players in Sets 13–39.
- Combined franchise purse: ₹306 Cr.
- Total vacancies: 68.
- Overseas vacancies: 27.

Revised LSG and PBKS purses:

- LSG: ₹50.85 Cr, eight vacancies, four overseas vacancies.
- PBKS: ₹25.60 Cr, seven vacancies, three overseas vacancies.

Treat these as agreed forecasting inputs, not independently certified official updates.

Assume four to six own accelerated nomination requests, configurable according to actual auction procedure.

## 3. Squad construction

Use the working scenario involving Hardik Pandya's departure and Arshdeep Singh's inclusion.

### Preferred playing XII

1. Rohit Sharma
2. Ryan Rickelton / Quinton de Kock
3. Suryakumar Yadav
4. Tilak Varma
5. Sherfane Rutherford / Will Jacks
6. New overseas batting-first pace AR
7. Naman Dhir / New Indian AR
8. Mitchell Santner
9. New Indian attacking wrist-spinner
10. Arshdeep Singh
11. Jasprit Bumrah
12. Shardul Thakur / Ashwani Kumar

An Indian wicketkeeper-opener can replace the overseas wicketkeeper and unlock another overseas playing position.

Validate actual squad membership, overseas eligibility and Impact Player combinations before production use.

## 4. Hardik replacement philosophy

Prepare three distinct recruitment routes.

### Route A — Overseas batting-first pace AR

Recruit a batting-first overseas pace all-rounder, an Indian attacking spinner and supporting domestic bowling resources.

### Route B — Overseas bowling-first AR

Recruit a bowling-led overseas all-rounder and strengthen the Indian finishing department separately.

### Route C — Overseas attacking spinner

Recruit an overseas attacking spinner and compensate through Indian batting and pace AR recruitment.

Do not assume that one player must individually replace every Hardik contribution.

## 5. Nine recruitment departments

| Requirement | Priority | Nationality |
|---|---|---|
| Batting-first pace AR | P0 | OS |
| Attacking wrist-spinner | P0 | IND |
| Finishing or genuine dual-skill pace AR | P0/P1 | IND |
| Flexible specialist bowler | P1 | OS |
| Batting-capable spin AR | P1 | IND |
| PP pace depth | P1 | IND |
| Death or dual-phase pace depth | P1 | IND |
| Opening wicketkeeper | P2 | IND |
| Young batting resource | P2 | IND |

MI already possesses premium frontline pace resources through Bumrah and Arshdeep in the working scenario.

Avoid unnecessary premium specialist pace recruitment.

Unlike CSK, MI does not require its Indian spin AR to be left-handed and left-arm orthodox. Santner already fulfils that combination.

Prefer complementary off-spin or wrist-spin when suitable.

## 6. Reported MI scouting intelligence

The supplied graphic contains 42 entries.

### Pacers — 18

- Navdeep Saini
- Satyanarayana Raju
- Navpreet Singh
- Jamshed Alam
- Vivek Shelar
- Pratyush Kumar Yadav
- Rishabh Rajput
- Sahil Bhaskar
- Money Grewal
- Rudra Pratap
- Raj Limbani
- Safvan Patel
- Arsalan Shafi
- MD Nidheesh
- Rakshan Readdi
- Faizan Nisar
- Naman Tiwari
- Aneesh Joshi

### All-rounders — eight

- Karan Lal
- Arjun Rajput
- Kartik Siddhu
- Arjun Azad
- Vikalp Tiwari
- Manvanth Kumar
- Emanjot Singh Chahal
- Divyansh Joshi

### Wicketkeepers — six

- Ruchit Ahir
- Rohit Sen
- Abhigyan Kundu
- Divyansh Saxena
- Ravi Singh
- Tejasvi Dahiya

### Batters — six

- Uday Saharan
- Andre Siddharth
- Sachin Yadav
- Abhay Patel
- Balasubramaniam Sachin
- Sunny Sandhu

### Spinners — four

- Jhathavedh Subramanyan
- Kartik Chadha
- Bailapudi Yeswanth
- Shubham Gupta

Reconcile every entry against canonical player identities.

Do not add unmatched players to the active auction registry.

Store reported scouting interest with source, verification status and identity-match confidence.

Important classification corrections:

- Sunny Sandhu is a dual-skill pace AR, primarily No. 6, with death bowling.
- Ravi Singh is primarily a No. 4–5 wicketkeeper-batter.
- Arjun Azad is an opener with emergency-only bowling.
- Safvan Patel is middle-over-led pace.
- Pratyush Kumar is middle/death-led.
- Kartik Siddhu is a bowling-led leg-spin AR.
- Karan Lal is primarily an opener with off-spin.

Do not allow broad scouting-graphic labels to override the tactical workbook.

## 7. Set 2 overseas all-rounder market

| Player | Base price | Estimated market | Tactical orientation |
|---|---:|---:|---|
| Ben Stokes | ₹2 Cr | ₹9–14 Cr | Batting-first pace AR, No. 4–5 |
| Dian Forrester | ₹0.75 Cr | ₹1–4 Cr | Batting-first pace AR, No. 6–7 |
| Duan Jansen | ₹1 Cr | ₹1.5–4 Cr | Bowling-first LA PP pace |
| Nathan Smith | ₹1 Cr | ₹1–3.5 Cr | Bowling-first PP/death pace |
| Shamar Springer | ₹0.75 Cr | ₹2–5 Cr | Bowling-first middle/death pace |
| Wanindu Hasaranga | ₹2 Cr | ₹5–9 Cr | Bowling-first attacking leg-spin |
| Rachin Ravindra | ₹2 Cr | ₹2–5 Cr | Opening batting spin AR |

All market ranges are provisional analyst scenarios.

Ben Stokes should be evaluated around a ₹12 Cr central premium scenario, rather than assuming a maximum acquisition cost of ₹8 Cr.

Stokes has no recent T20 sample in the workbook. Assess reputation and historical evidence separately from current T20 readiness.

Forrester has a more natural No. 6–7 batting position. His recent workbook sample contains 511 runs at 146.84 strike rate and nine wickets across 13 bowling innings.

Do not assume his supplementary seam provides the same bowling workload as Hardik.

## 8. Conditional Set 2 strategies

### Stokes acquired around ₹12 Cr

- Remaining purse: ₹18.25 Cr.
- Remaining vacancies: eight.
- Remaining overseas capacity: one.
- Protect Indian wrist-spin and pace AR requirements.
- Restrict second overseas acquisition to strategically affordable options.
- Seek multiple domestic value acquisitions.

### Forrester acquired around ₹3 Cr

- Remaining purse: ₹27.25 Cr.
- Increase flexibility for Indian attacking spin.
- Consider a second overseas specialist spinner.
- Secure a bowling-first or dual-skill Indian pace AR.

### Springer acquired

- Strengthen Indian batting and finishing.
- Do not consider the batting-first AR requirement automatically fulfilled.

### Nathan Smith acquired

- PP/death bowling flexibility improves.
- Promote Indian finishing and spin recruitment.

### Duan Jansen acquired

- Left-arm new-ball bowling depth improves.
- Reassess overlap with Arshdeep.
- Retain middle-order batting requirements.

### Hasaranga acquired

- Overseas attacking wrist-spin secured, subject to fitness and availability.
- Reduce premium Indian specialist-spin urgency.
- Promote Indian pace AR and overseas batting AR recruitment.

### All Set 2 targets missed

- Consider Set 5 overseas spin.
- Promote Manvanth in Set 7.
- Protect Indian wrist-spin recruitment in Set 10.
- Preserve overseas capacity for Set 11 or accelerated AR alternatives.

Never treat a missed target as money saved unless its requirement is removed through a viable alternative construction.

## 9. Overseas all-rounder recovery

| Player | Set | Primary batting | Orientation | Primary bowling |
|---|---:|---|---|---|
| Wiaan Mulder | 11 | 5–6 | Dual-skill | PP + middle |
| Tom Curran | 11 | 6–7 | Bowling-first | PP + middle |
| Keemo Paul | 11 | 6–7 | Bowling-first | Middle |
| Will Sutherland | 11 | 6–7 | Bowling-first | Middle |
| Daniel Sams | 18 | 6–7 | Bowling-first | Death |
| David Wiese | 18 | 7 | Bowling-first | PP + death |
| Matthew Forde | 18 | 8 | Bowling-first | PP |
| Paul Walter | 20 | 1–2 | Batting-first | Death |
| Jason Smith | 25 | 5–6 | Batting-first | Middle |
| Zak Foulkes | 25 | 7–9 | Bowling-first | PP |
| Eathan Bosch | 25 | 8–9 | Bowling-first | PP |
| Jordan Thompson | 32 | 6–8 | Bowling-first | Death |
| Amshi de Silva | 38 | 8–9 | Bowling-first | PP + death |

Matthew de Villiers in Set 31 is a profile-based batting-first AR candidate, but primarily an opener with uncertain current seam contribution.

Jason Smith is among the more relevant later batting-led alternatives.

Paul Walter's primary opening position must remain distinct from his alternative middle-order usage.

The limited supply of batting-first overseas ARs should increase MI's Set 2 urgency.

## 10. Indian pace AR recruitment

### Early options

- Manvanth Kumar, S7: No. 6–7, bowling-first death.
- Krish Bhagat, S7: No. 8–9, bowling-first death.
- Sukhdeep Singh Bajwa, S7: No. 8–9, bowling-first PP.

### Later batting-first alternatives

- Sanvir Singh, S14.
- Ritik Tada, S28.
- Dev Lakra, S32.
- Aman Khan, S35.
- Rajandeep Singh, S37.
- Yash Dabas, S37.
- Luckyraj Vaghela, S38.

### Later genuine dual-skill alternatives

- Samant Jakhar, S14: middle/death.
- RS Ambrish, S21: PP/middle.
- Sunny Sandhu, S28: death.
- Sairaj Patil, S32: middle/death.
- R Rajkumar, S37: middle.

### Later bowling-first alternatives

- Mangesh Yadav, Nachiket Bhute, Yudhvir Singh — S14.
- Ayush Vartak, Mohit Ulva, Deepesh Devendran, Tripuresh Singh — S21.
- Eden Apple Tom — S32.
- Atit Sheth — S35.
- Divyansh Joshi — S37.
- Rohan Rana, Sumit Sharma, Irfan ul-Haq — S39.

Manvanth's initial estimated market range is ₹3–6 Cr.

Select Indian AR orientation according to the earlier overseas acquisition.

Do not automatically prefer Manvanth after acquiring a bowling-first overseas AR if the remaining gap is batting-first finishing.

## 11. Indian attacking wrist-spin

### Set 10 market

| Player | Primary style | Estimated price |
|---|---|---:|
| Bailapudi Yeswanth | Right-arm leg-spin | ₹3–8 Cr |
| Kartik Chadha | Right-arm leg-spin | ₹2–6 Cr |
| Shivam Shukla | Right-arm leg-spin | ₹1–4 Cr |
| Mayank Markande | Right-arm leg-spin | ₹0.50–2 Cr |
| Gurdeep Singh Sodhi | Right-arm leg-spin | ₹0.30–1.5 Cr |
| Badal Rawat | Left-arm wrist-spin | ₹0.30–2 Cr |
| Satvik Deswal | Left-arm wrist-spin | ₹0.30–1.5 Cr |
| Kumar Kartikeya | Registered LA orthodox; variation option | ₹0.50–2.5 Cr |

Yeswanth and Chadha feature in MI's reported scouting graphic.

Assess all credible options before fixing the first-choice ranking.

### Accelerated alternatives

- S17: Jhathavedh Subramanyan, Karthik B Nair, Vishal Nishad, Mohit Rathee, Amit Kumar, Rahul Bhutra, Rohan Bhutra.
- S17: Vignesh Puthur — left-arm wrist-spin.
- S24: Jishan Adil, Mayur Patel, Tejpreet Singh.
- S24: Aniket Rahal — left-arm wrist-spin.
- S32: Daksh Kamra — leg-spin AR.
- S35: Praveen Dubey — leg-spin AR.
- S37: Kartik Siddhu — leg-spin AR.
- S38: Mopada Ravikiran — leg-spin AR.
- S39: Pavan Shankar and Siddhant Bansal — different wrist-spin types.

Limited-evidence players must remain marked accordingly.

If Hasaranga is acquired, Indian wrist-spin becomes a secondary or insurance department rather than an automatic premium purchase.

## 12. Indian pace-depth recruitment

### Primary PP

- S4: Deepak Chahar, Akash Deep.
- S4: Jaydev Unadkat — PP/middle.
- S7: Sukhdeep Singh Bajwa — bowling-first AR.
- S9: Money Grewal, Naman Tiwari, Abhilash Shetty, Onkar Tarmale.
- S12: Shivam Mavi.
- S16: M Nidheesh, Rishabh Rajput, Harsh Raj, Ishant Sharma.
- S16: Simarjeet Singh — PP/middle.
- S19: Umesh Yadav.
- S23: Navpreet Singh, Kuldip Yadav, Pranav Ragavendra.
- S29: Rakshan Readdi, Vidwath Kaverappa, Arbind Rai, Atif Mushtaq, Vijay Kumar.
- S33–36: Jitender Rana, Lalit Yadav, Ganesh Suthar, Manit Jasrotia, Harsh Tanna, Irfan Umair, Sunil Kumar.

### Primary death / middle-death

- S4: Avesh Khan.
- S7: Manvanth, Krish Bhagat.
- S9: Pratyush Kumar.
- S14: Mangesh, Samant Jakhar.
- S16: Vivek Shelar.
- S21: Mohit Ulva.
- S23: Sahil Bhaskar.
- S29: Ishant Bhardwaj.
- S32: Sairaj Patil.
- S33: Divansh Rawat.
- S36: Sayed Irfan Aftab.

### PP + death

- S4: Tushar.
- S9: Raju, Limbani, Izhar.
- S16: Sakariya.
- S21: Deepesh Devendran.
- S23: KM Asif, Sayan Ghosh.
- S32: Eden Apple Tom.
- S33: Parush Mandal.
- S36: Ajay Yadav.

### Middle-over specialists

- S12: Umran Malik, Kuldeep Sen.
- S16: Safvan Patel.
- S29: Anshuman Hooda.

Separate specialists from AR alternatives.

Prioritise reported scouting targets when tactically suitable and affordable.

Do not recommend Safvan, Pratyush or Umran as primary PP specialists.

## 13. Second overseas recruitment slot

Keep the second overseas slot flexible.

### Specialist spin options

- Hasaranga, S2: attacking leg-spin AR.
- Ghazanfar, Theekshana, Mujeeb, S5: PP/middle off-spin.
- Arab Gul, S5: middle-over leg-spin.
- Bracewell, Nikhil Chaudhary, S11: different batting spin AR profiles.
- Nabi, S18: dual-skill off-spin.
- Chris Green, S25: bowling-first PP/middle off-spin.
- Wellalage, S25: LA orthodox spin AR.

### Specialist pace options

- PP: Boult S4; Baker and Meredith S12; Milne, Muzarabani, O'Rourke and Madushanka S19.
- Death: Pathirana S4; Joseph S12; Sams S18; Balkin S23; Thompson S32.
- PP/death: Nortje S4; Johnson S12; Farooqi and Coetzee S19; Chameera and Williams S26; Potts and Gleeson S30.
- All-phase: Baartman S19.
- Middle: Beardman S12; Gideon Peters S36.

Do not acquire another premium pacer unless it addresses a genuine remaining need.

## 14. Indian batting spin AR recruitment

### Early opportunities

- Hooda, S2: No. 3–5, off-spin.
- Rana, S6: No. 3–4, supplementary off-spin.
- Shahrukh, S6: No. 5–7, supplementary off-spin.
- Lomror, S6: No. 4–7, supplementary LA orthodox.
- Vikalp, S7: No. 3–4, LA orthodox.
- Hemanth, S7: opener, leg-spin.

### Accelerated batting-led and dual-skill

- Karan Lal and Kounain — S14.
- Arjun Rajput and Varun Bisht — S21.
- Aman Bhadoriya, Pugazhendi Akash, Yash Kadam — S28.
- Chiragvir Dhindsa, Mayank Rawat, Yuvraj Chaudhary — S35.
- Shubhang Hegde — S37.
- Ashwanth Valthapa — S38.
- Ankit Dabas — S39.

### Bowling-led alternatives

Veer, Khilan, Emanjot, Maxwell Swaminathan, Ankolekar, Kotian, Shokeen and Praveen Dubey.

Prefer exact batting positions and credible bowling contributions rather than compulsory handedness or spin style.

Varun Bisht, Mayank Rawat and Ankit Dabas are particularly relevant to lower-middle-order off-spin utility.

## 15. Indian wicketkeeping and batting succession

### Opening wicketkeepers

- S8: Abishek Porel, Mohammed Azharuddeen, Siddharth Joon, Yash Dalal.
- S15: Aryan Juyal, Harvik Desai.
- S22: Tushar Raheja, Hardik Tamore, Athish SR.

### Middle-order wicketkeepers

- S8: Ravi Singh, Tejasvi Dahiya, SDNV Prasad.
- S15: Kunal Singh Rathore, Harvansh Pangalia, Ruchit Ahir.
- S22: Dinesh Bana, Ashish Siwach.

Ruchit is listed as backup/non-specialist keeper. Do not assume full wicketkeeping equivalence.

### Batting succession

- S6: Sahil Parakh, Yash Dhull, Uday Saharan, Himmat Singh.
- S7: Hemanth, Vikalp, Wadhera.
- S13: Vihaan, Himateja, Shikhar, Balasubramaniam Sachin.
- S20: Aman Mokhade.
- S27: Sachin Yadav, Danish Malewar, Rohan Kunnummal.
- S28: Arjun Azad.

Porel can unlock an alternative overseas combination through Indian opening/wicketkeeping.

Ravi and Dahiya provide middle-order flexibility rather than primary opening.

## 16. Regular-window roadmap

| Set | Instruction |
|---|---|
| S1 | Opportunistic batting only |
| S2 | Critical overseas AR or alternative spin strategy |
| S3 | Conditional batting restructuring |
| S4 | Value pace only |
| S5 | Conditional overseas attacking spin |
| S6 | Affordable domestic batting and spin utility |
| S7 | Indian pace AR, particularly Manvanth |
| S8 | Indian wicketkeeping/batting depth |
| S9 | Scouted domestic pace |
| S10 | Critical attacking Indian wrist-spin |
| S11 | Overseas AR recovery |
| S12 | Conditional specialist pace |

Four major acquisition objectives:

1. Overseas AR.
2. Indian pace AR.
3. Attacking Indian spinner.
4. Domestic depth portfolio consisting of two or three affordable players.

Sets 2, 7 and 10 are the primary structural windows.

Sets 6, 8 and 9 are particularly important for recruitment assurance.

## 17. Initial budget architecture

| Department | Initial allocation |
|---|---:|
| Primary overseas acquisition | ₹10 Cr |
| Indian attacking spinner | ₹5 Cr |
| Indian pace AR | ₹4 Cr |
| Second overseas acquisition | ₹3 Cr |
| Indian spin AR | ₹2 Cr |
| Indian PP pacer | ₹1.50 Cr |
| Indian death/dual-phase pacer | ₹1.50 Cr |
| Indian wicketkeeper | ₹1.25 Cr |
| Indian batting depth | ₹1 Cr |
| General reserve | ₹1 Cr |
| Total | ₹30.25 Cr |

Regular-window spending envelope: ₹23 Cr.

Accelerated reserve: ₹7.25 Cr.

Approximate split: 76:24.

The timing envelope is separate from departmental allocations and must not be double-counted.

Allow a premium Stokes acquisition around ₹12 Cr only when a viable completion portfolio remains affordable.

## 18. Conditional budget portfolios

| Route | Hypothetical acquisitions | Spend | Remaining |
|---|---|---:|---:|
| A | Stokes 12 + Manvanth 3 + Chadha 5 + Azharuddeen 1 + Money 0.75 | ₹21.75 Cr | ₹8.50 Cr |
| B | Forrester 3 + Manvanth 4 + Yeswanth 6 + Porel 3 + Raju 2 | ₹18 Cr | ₹12.25 Cr |
| C | Hasaranga 7 + Mulder 4 + Manvanth 5 + Markande 1 + Joon 0.75 + Money 1 | ₹18.75 Cr | ₹11.50 Cr |
| D | Ghazanfar 4 + Manvanth 5 + Chadha 4 + Porel 3 + Mulder 4 + Raju 2 | ₹22 Cr | ₹8.25 Cr |
| E | Manvanth 4 + Yeswanth 6 + Dahiya 2 + Naman 2 + Mulder 4 + Himmat 1 | ₹19 Cr | ₹11.25 Cr |

Simulate these in actual lot order.

These are hypothetical scenarios, not forecasts of simultaneous acquisition availability.

Verify budget, overseas capacity, reserve prices, player uniqueness and complete remaining recruitment feasibility.

## 19. Competition modelling

Projected overlaps:

- Stokes: LSG, RR, PBKS conditionally.
- Forrester: RR, LSG, GT.
- Manvanth: KKR, LSG, PBKS.
- Yeswanth: SRH, RCB, DC and conditional KKR.
- Chadha: RCB, SRH, DC.
- Raju/Limbani: CSK, KKR, DC.
- Porel: DC, LSG, SRH.
- Mulder: RR, LSG, PBKS.

Recalculate after every auction event.

Do not assume all theoretical bidders will enter at premium prices.

## 20. Recruitment assurance

MI has nine vacancies and therefore significant acceleration risk.

| Own nomination allowance | Arithmetic early minimum | Preferred early purchases |
|---:|---:|---:|
| 4 | 5 | 6 |
| 5 | 4 | 5–6 |
| 6 | 3 | 5 |

The arithmetic minimum assumes one own request per remaining vacancy. It is not a guarantee.

Target five to six early acquisitions, preferably three structural acquisitions and two or three value additions.

Do not enter acceleration with six unresolved departments merely because the remaining purse appears adequate.

Maintain the configurable 60% essential department coverage and 50% first-choice recruitment targets.

## 21. Accelerated-round optimisation

Generate:

- Remaining starter and backup requirements.
- Feasible player portfolios.
- Own priority nominations.
- Probable rival nominations.
- Common-demand targets.
- Earlier unsold recalls.
- Insurance alternatives.
- Eliminated and conditional players.

If the batting-first overseas AR remains unresolved, prioritise Jason Smith, eligible earlier recalls or an alternative tactical construction.

If attacking spin remains unresolved, assess the Set 17 pool and expected rival nominations.

Domestic pace and developmental batting should be selected based on reported scouting preference, exact role eligibility, cost and likely nomination.

Do not spend nomination capacity on redundant players.

## 22. Auction Nexus integration

Inherit the existing CSK, SRH and KKR shared services.

All 11 tabs must consume the same canonical player, franchise, market and auction state.

MI Auction Strategy should display:

- Set 2 overseas acquisition decision tree.
- Hardik replacement permutations.
- Indian wrist-spin market.
- Domestic pace and scouting pathways.
- Transferable departmental budgets.
- Overseas capacity constraints.
- Five-to-six acquisition assurance.
- Nomination readiness.
- Contextual Navigator links.

Preserve existing global UI and redesign only the approved Auction Strategy section.

Maintain separate expected hammer price, maximum feasible bid and actual bidding recommendation.

## 23. Acceptance tests

Test:

- Stokes acquired at ₹12 Cr.
- Stokes acquired above the initial allocation.
- Forrester bargain acquisition.
- Springer or Nathan Smith bowling-first route.
- Hasaranga alternative construction.
- All Set 2 targets missed.
- Set 5 spinner acquisition.
- Manvanth acquired or missed.
- Indian wicketkeeper unlocks overseas flexibility.
- Wrist-spin acquired in Set 10.
- Set 11 overseas AR recovery.
- Redundant specialist pace rejected.
- Four, five and six nomination allowances.
- Both overseas slots exhausted.
- Player withdrawal.
- Rival purchases changing demand.
- Earlier unsold recall.
- Budget reconciliation and valid squad combinations.

## 24. Final MI policy

One premium overseas acquisition combined with affordable domestic scouting value.

Aggressively address the scarce overseas batting-first AR market in Set 2.

Prioritise Indian pace ARs in Set 7 and attacking wrist-spin in Set 10.

Use Sets 6, 8 and 9 to secure sufficient inexpensive Indian players before acceleration.

Target five to six early purchases.

Starting early spending envelope: ₹23 Cr.

Accelerated reserve: ₹7.25 Cr.

Never treat bowling-first and batting-first ARs as identical Hardik replacements.

All estimated prices, reported scouting preferences and competition probabilities require collective calibration before production forecasting.