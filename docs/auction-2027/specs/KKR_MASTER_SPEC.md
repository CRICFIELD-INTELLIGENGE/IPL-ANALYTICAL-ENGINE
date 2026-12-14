# CRICFIELD IPL 2027 — KKR FRANCHISE AUCTION INTELLIGENCE MASTER SPECIFICATION

## 1. Objective

Build Kolkata Knight Riders' complete conditional franchise recruitment intelligence within CricField Auction Nexus.

Use:

- Latest `CricField_Tactical_Master_282_TACTICAL_COMPLETE(1).xlsx`.
- Existing CricField performance database.
- KKR squad and retention intelligence.
- Supplied 42-entry KKR scouting graphic.
- Previous franchise strategy discussions.
- Revised auction availability and purse information.
- Shared architecture specified in the CSK and SRH master specifications.

Develop a dynamic recruitment engine, not a static shortlist.

## 2. Starting auction state

KKR:

- Purse: ₹41.65 Cr.
- Vacancies: eight.
- Overseas capacity: three.
- Preferred recruitment composition: five Indians and three overseas players.

Shared auction baseline:

- 282 original player identities.
- 281 active players.
- Jake Fraser-McGurk unavailable.
- Kusal Mendis included.
- 86 available players in the assumed regular window, Sets 1–12.
- 195 fresh players across Sets 13–39.
- Combined franchise purse: ₹306 Cr.
- Total vacancies: 68.
- Overseas vacancies: 27.

LSG has ₹50.85 Cr, eight vacancies and four overseas slots under the revised working scenario.

PBKS has ₹25.60 Cr, seven vacancies and three overseas slots.

Keep these inputs configurable and independently verify official changes.

## 3. Preferred playing XII

1. Finn Allen / Tim Seifert
2. Angkrish Raghuvanshi
3. Cameron Green
4. New Indian middle-order batter
5. Rinku Singh
6. Ramandeep Singh
7. Sunil Narine
8. Anukul Roy
9. Harshit Rana
10. New Indian frontline pacer
11. New overseas frontline pacer
12. Varun Chakravarthy

Alternative construction:

1. Allen / Seifert
2. Narine
3. Raghuvanshi
4. Green
5. Rinku
6. New Indian middle-order batter
7. Ramandeep
8. Anukul
9. Harshit
10. New Indian pacer
11. New overseas pacer
12. Varun

Existing alternative resources include Vaibhav Arora, Kartik Tyagi, Saurabh Dubey and Rovman Powell.

Maintain the maximum four-overseas restriction and valid Impact Player permutations.

When Green, Narine and Allen/Seifert play together, only one additional overseas player can enter the combination.

Do not assume all three overseas recruits can simultaneously become starters.

## 4. Recruitment departments

| Requirement | Priority | Nationality |
|---|---|---|
| Frontline overseas pacer | P0 | OS |
| Frontline complementary Indian pacer | P0 | IND |
| Starting middle-order batter | P0 | IND |
| Lower-middle-order pace AR | P1 | IND |
| Complementary overseas pacer | P1 | OS |
| Backup opener/WK | P2 | IND |
| Complementary spin AR | P2 | IND |
| Flexible overseas AR | P2 | OS |

Prioritise complementary pace coverage.

KKR already has multiple powerplay options. Do not automatically recommend additional PP specialists if the unresolved requirement is death bowling.

Indian middle-order recruitment should preferably strengthen No. 4–5 and complement Rinku's left-handed batting.

Indian spin AR recruitment should not require the same LHB/left-arm orthodox combination preferred by CSK. Consider off-spin and batting-led profiles because Anukul already offers left-arm orthodox.

## 5. Reported scouting intelligence

The supplied graphic contains 42 entries.

### Batters

- Shikhar Mohan
- Arjun Azad
- Qamran Iqbal
- Sahil Parakh
- Ankit Kumar
- Denish Das
- Uday Saharan
- Pukhraj Mann
- Himmat Singh
- Tripuresh Singh

### All-rounders

- Vikalp Tiwari
- Manvanth Kumar
- Sairaj Patil
- Ankit Dabas
- Dev Lakra
- Samant Jakhar
- Mohit Ulva
- Karan Lal
- Anirudh Singh
- Ayush Vartak

### Pacers

- Mukhtar Hussain
- Mohammed Izhar
- Sunil Kumar
- Anshuman Hooda
- Irfan Umair
- Ajay Yadav
- Lalit Yadav
- Kanishk Seth
- Money Grewal
- Abhilash Shetty
- Jamshed Alam
- Satyanarayana Raju

### Wicketkeepers

- Bipin Saurabh
- Ayush Loharuka
- Yashvardhan Dalal
- Siddharth Joon
- Ravi Singh

### Spinners

- Shubham Gupta
- Bailapudi Yeswanth
- Kartik Sidhu
- Jishan Adil
- Jikku Bright

Reconcile identities against the auction workbook.

Tripuresh Singh must be classified using his actual bowling-led pace AR profile, not the graphic's batter label.

Kartik Sidhu/Siddhu spelling variants must be reconciled.

Do not insert unmatched names into the official auction registry.

Store scouting signals separately from player quality and tactical suitability.

Important reported-interest pathways:

- Izhar and Raju: Indian dual-phase pace.
- Manvanth: lower-middle-order batting with death bowling.
- Ravi, Himmat and Pukhraj: middle-order batting.
- Samant, Dev, Sairaj and Mohit: pace AR alternatives.
- Karan Lal and Ankit Dabas: supplementary or genuine spin utility.
- Yeswanth: attacking wrist-spin opportunity.

## 6. Set 4 premium pace recruitment

| Player | Primary phase | Initial market range |
|---|---|---:|
| Avesh Khan | Death | ₹8–13 Cr |
| Trent Boult | PP | ₹7–12 Cr |
| Matheesha Pathirana | Death | ₹10–16 Cr |
| Tushar Deshpande | PP + death | ₹4–8 Cr |
| Anrich Nortje | PP + death | ₹2–5 Cr |
| Deepak Chahar | PP | ₹7–11 Cr |
| Akash Deep | PP | ₹1.5–4 Cr |
| Jaydev Unadkat | PP + middle | ₹1–2.5 Cr |

Give significant initial preference to Boult and Avesh.

Their combined acquisition would provide complementary new-ball and death-bowling resources.

However, do not compulsorily purchase both if the combined price compromises remaining requirements.

Market ranges are provisional estimates. Apply official reserve prices as minimum values.

## 7. Conditional pace acquisition routes

### Avesh acquired

- Indian death requirement addressed.
- Promote overseas PP or genuine dual-phase options.
- Boult if still available.
- Baker, Meredith or Johnson in Set 12.
- Farooqi, Muzarabani, Milne or Baartman in Set 19.

### Boult acquired

- Overseas PP requirement addressed.
- Promote Indian death or dual-phase options.
- Tushar if available.
- Raju, Izhar, Limbani and Pratyush in Set 9.
- Later: Vivek Shelar, Sakariya, Sayan Ghosh, Sahil Bhaskar.

### Pathirana acquired

- Overseas death requirement addressed.
- Reassess Indian pace coverage.
- Promote Tushar or an affordable complementary PP/dual-phase pacer.
- Existing Indian PP resources may permit a cheaper backup rather than another premium purchase.

### Tushar acquired

- Indian dual-phase option secured.
- Promote overseas frontline quality according to remaining PP and death coverage.

### Nortje acquired

- Overseas dual-phase resource secured, subject to fitness.
- Prioritise dependable Indian pace.
- Preserve availability insurance.

### Set 4 entirely missed

- Preserve unresolved pace recruitment budgets.
- Promote Indian batting in Sets 6–8.
- Recover Indian pace in Set 9.
- Recover overseas pace in Set 12.
- Protect Set 19 nomination pathways.

All same-set alternatives must respect the original lot order and actual availability.

## 8. Complete pace recruitment supply

### Indian death and middle/death

Regular:

- S4: Avesh.
- S7: Manvanth, Krish Bhagat — bowling AR profiles.
- S9: Pratyush.

Accelerated:

- S14: Mangesh, Samant Jakhar.
- S16: Vivek Shelar.
- S21: Mohit Ulva.
- S23: Sahil Bhaskar.
- S29: Ishant Bhardwaj.
- S32: Sairaj Patil.
- S33: Divansh Rawat.
- Other exact-fit prospects from the workbook.

### Indian PP + death

- S4: Tushar.
- S9: Raju, Izhar, Limbani.
- S16: Sakariya.
- S21: Deepesh Devendran.
- S23: Sayan Ghosh, KM Asif.
- S32: Eden Apple Tom.
- S33: Parush Mandal.
- S36: Ajay Yadav, subject to identity/evidence validation.

### Overseas PP

- S4: Boult.
- S12: Baker, Meredith.
- S19: Milne, Muzarabani, Madushanka, O'Rourke.
- S26: Maphaka, Stanlake, Fisher.
- S30: Seales, Topley, Tickner.

### Overseas death

- S4: Pathirana.
- S12: Shamar Joseph — middle/death.
- S18: Daniel Sams — bowling AR.
- S23: Tom Balkin.
- S32: Jordan Thompson — bowling AR.

### Overseas dual/all-phase

- S4: Nortje.
- S12: Spencer Johnson.
- S19: Farooqi, Coetzee, Baartman.
- S26: Chameera, Lizaad Williams.
- S30: Potts, Gleeson.

Use exact primary and alternative phase classifications from the latest workbook.

Beardman and Umran are middle-over-led. Do not rank them as primary PP specialists.

## 9. Indian middle-order recruitment

| Player | Set | Position | Initial market estimate |
|---|---:|---|---:|
| Karun Nair | 1 | 3, alternative 4 | ₹0.75–2 Cr |
| Deepak Hooda | 2 | 3–5 | ₹0.75–2 Cr |
| Rahul Tripathi | 3 | 3, alternative 4–5 | ₹0.75–3 Cr |
| Nitish Rana | 6 | 3–4 | ₹3–7 Cr |
| Mahipal Lomror | 6 | 4–7 | ₹1.5–4 Cr |
| Himmat Singh | 6 | 5–6 | ₹0.30–1.5 Cr |
| Pukhraj Mann | 6 | 4 | ₹0.30–2 Cr |
| Shahrukh Khan | 6 | 5–7 | ₹0.75–3 Cr |
| Nehal Wadhera | 7 | 4–5 | ₹3–7 Cr |
| Vikalp Tiwari | 7 | 3–4 | ₹0.30–2 Cr |
| Ravi Singh | 8 | 4–5 | ₹1–4 Cr |
| Tejasvi Dahiya | 8 | 4–5 | ₹1–4 Cr |
| SDNV Prasad | 8 | 6 | ₹0.30–2 Cr |

Reported scouting interest in Himmat, Pukhraj and Ravi should influence management preference estimates.

Do not classify every top-order player as an exact No. 4 replacement.

Later alternatives include Hebbar, Kounain, Rathore, Harvansh Pangalia, Rahul Kumar, Jay Jain, Varun Bisht, Salman Nizar, Adarsh Singh, Dheeraj Kumar, Aman Khan, Shubhang Hegde, Yash Rathod and Jonty Sidhu.

Filter their actual positions and role evidence before promotion.

## 10. Indian pace AR recruitment

| Player | Set | Batting | Orientation |
|---|---:|---|---|
| Manvanth Kumar | 7 | 6–7 | Bowling-first, death |
| Samant Jakhar | 14 | 6 | Dual-skill, middle/death |
| Sanvir Singh | 14 | 6 | Batting-first |
| Nachiket Bhute | 14 | 6 | Bowling-first, PP |
| RS Ambrish | 21 | 6–7 | Dual-skill, PP/middle |
| Mohit Ulva | 21 | 7–8 | Bowling-first, middle/death |
| Sunny Sandhu | 28 | 6 | Dual-skill, death |
| Dev Lakra | 32 | 5–6 | Batting-first |
| Sairaj Patil | 32 | 7 | Dual-skill, middle/death |
| Aman Khan | 35 | 5–6 | Batting-first |
| Divyansh Joshi | 37 | 7–8 | Bowling-first |
| R Rajkumar | 37 | 6 | Dual-skill |
| Yash Dabas | 37 | 4–5 | Batting-first |

Manvanth should be assessed aggressively in Set 7 if the frontline pace portfolio is progressing.

Estimated market: ₹3–6 Cr, subject to competing MI, LSG and PBKS demand.

## 11. Other recruitment requirements

### Backup opener / WK

Regular: Sahil, Dhull, Hemanth, Joon, Porel, Azharuddeen, Yash Dalal.

Accelerated: Shikhar, Taide, Vihaan, Harvik, Juyal, Ankit Kumar, Raheja.

### Indian spin AR

Batting-led: Hooda, Rana, Lomror, Vikalp, Karan Lal, Kounain, Varun Bisht, Mayank Rawat.

Dual-skill: Yash Kadam, Pugazhendi Akash, Ankit Dabas.

Bowling-led: Veer, Khilan, Emanjot, Maxwell Swaminathan, Ankolekar, Kotian, Kartik Siddhu.

### Overseas flexible AR

Early: Stokes, Forrester, Mulder, Bracewell, Hasaranga.

Later: Walter, Jason Smith, Nabi, Chase, Chris Green, Wellalage.

Do not prioritise Stokes at a premium merely because he is a marquee all-rounder. Cameron Green already fulfils a major batting/pace AR role.

Narine contingencies must distinguish specialist spin quality from batting depth. No single alternative is automatically an exact replacement.

## 12. Regular-window roadmap

| Set | Instruction |
|---|---|
| S1 | Opportunistic batting |
| S2 | Overseas AR only if exceptional value |
| S3 | Conditional Indian batting |
| S4 | Critical frontline pace |
| S5 | Low-priority specialist OS spin |
| S6 | High-priority Indian middle order |
| S7 | Manvanth, Wadhera or Vikalp |
| S8 | Batting and WK recovery |
| S9 | Complementary Indian pace |
| S10 | Selective attacking spin |
| S11 | Overseas AR contingency |
| S12 | Frontline overseas pace recovery |

Four main windows: S4, S6–8, S9 and S12.

## 13. Initial budget policy

| Department | Allocation |
|---|---:|
| Premium frontline pacer | ₹12 Cr |
| Complementary frontline pacer | ₹8 Cr |
| Indian middle order | ₹8 Cr |
| Fourth major acquisition | ₹4 Cr |
| Four remaining flexible acquisitions | ₹9 Cr |
| General reserve | ₹0.65 Cr |
| Total | ₹41.65 Cr |

Initial shared pace bracket: ₹20 Cr.

Conditional stretch: approximately ₹24 Cr, only when the remaining portfolio is feasible.

Regular-window envelope: ₹32 Cr.

Accelerated reserve: ₹9.65 Cr.

The fourth early acquisition can be an Indian pace AR, additional batter, overseas bowling insurance or another high-value resource.

Do not hardcode its identity or nationality.

## 14. Example conditional portfolios

| Route | Purchases | Spend | Remaining |
|---|---|---:|---:|
| A | Avesh 12 + Boult 11 + Ravi 3 + Manvanth 4 | ₹30 Cr | ₹11.65 Cr |
| B | Pathirana 14 + Tushar 6 + Rana 6 + Joon 1 | ₹27 Cr | ₹14.65 Cr |
| C | Boult 10 + Raju 4 + Himmat 1 + Manvanth 5 + Dahiya 2 | ₹22 Cr | ₹19.65 Cr |
| D | Nortje 4 + Tushar 6 + Lomror 3 + Manvanth 5 | ₹18 Cr | ₹23.65 Cr |
| E | Ravi 3 + Manvanth 4 + Izhar 4 + Johnson 6 | ₹17 Cr | ₹24.65 Cr |

All purchases are hypothetical.

Simulate them in actual lot order. Evaluate availability, price floors, role overlap and protected completion cost.

## 15. Competition intelligence

Major projected overlaps:

- Indian death: CSK, DC.
- Overseas PP: CSK, SRH, DC.
- Overseas death: CSK, DC, LSG, PBKS, RR.
- Indian middle order: LSG, SRH, DC, RCB.
- Manvanth and other Indian pace ARs: MI, LSG, PBKS.
- Izhar/Raju: CSK, MI, DC.
- Yeswanth: SRH, MI, RCB, DC.

Do not treat all these teams as equal bidders.

Recalculate demand following each successful purchase, lost bid, withdrawal or deliberate pass.

## 16. Recruitment assurance

Preferred early acquisitions: four to five.

With only four own nominations, five early acquisitions leave one simplified insurance request.

With five or six nominations, four early acquisitions leave one or two insurance requests.

Three early acquisitions leave five vacancies and greater dependence on rival nominations and recalls.

Prioritise essential recruitment coverage rather than purchase count alone.

Maintain configurable targets of:

- At least 60% essential department coverage.
- At least 50% first-choice recruitment among covered departments.

## 17. Accelerated nomination policy

Recompute:

- Unresolved starter and backup requirements.
- Remaining purse and nationality capacity.
- Own nominations.
- Probable rival nominations.
- Common-demand targets.
- Earlier unsold recalls.
- Fresh nomination-dependent options.
- Alternative portfolios.
- Insurance requests.

If pace remains unresolved, prioritise exact-fit bowlers over developmental batting.

If the pace pair is complete, promote batting depth, pace ARs and complementary spin or wicketkeeping resources.

Use reported scouting preferences to identify likely value targets without treating those signals as confirmed nominations.

## 18. Implementation requirements

Inherit the common CSK/SRH architecture.

All 11 Auction Nexus tabs must share one canonical auction and recruitment state.

Auction Strategy should display:

- KKR recruitment timeline.
- Set 4 conditional pace-pair engine.
- Indian middle-order recruitment recovery.
- Transferable budget brackets.
- Scouting-interest signals.
- Recruitment assurance.
- Nomination readiness.
- Contextual Navigator links.

Do not redesign unrelated pages.

Maintain separate expected market price, team willingness to pay and feasible maximum bid.

## 19. Acceptance tests

Test:

- Avesh/Boult complementary pair.
- Pathirana alternative construction.
- Tushar value route.
- Nortje fitness contingency.
- All Set 4 targets missed.
- Indian MO acquired cheaply or missed.
- Manvanth acquired.
- Indian pace recovery in Set 9.
- Overseas pace recovery in Set 12.
- Four, five and six nomination allowances.
- Overseas capacity exhaustion.
- Rival acquisitions changing demand.
- Reported scouting identity conflicts.
- Withdrawal and recall events.
- Budget reconciliation.
- Valid playing XII combinations.

## 20. Final KKR policy

Aggressively pursue one premium frontline pacer and one complementary pace acquisition.

Secure Indian middle-order batting through Sets 6–8.

Use reported scouting intelligence to identify domestic value and development pathways.

Target four to five early acquisitions, with an initial ₹32 Cr regular-window envelope and ₹9.65 Cr accelerated reserve.

Never recommend overlapping bowling roles merely because players belong to the same broad category.

Treat all market estimates and reported franchise interests as provisional until collective ten-team calibration.