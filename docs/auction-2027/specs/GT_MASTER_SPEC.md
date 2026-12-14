# CRICFIELD IPL 2027 — GT FRANCHISE AUCTION INTELLIGENCE MASTER SPECIFICATION

## 1. Objective

Build Gujarat Titans' complete conditional franchise recruitment intelligence within CricField Auction Nexus.

Inherit the shared architecture established in the CSK, SRH, KKR, MI, RCB, DC, LSG, RR and PBKS master specifications.

GT must have a fundamentally different recruitment philosophy from franchises with seven to ten vacancies.

The objective is selective squad improvement, not extensive reconstruction.

Use:

- CricField_Tactical_Master_282_TACTICAL_COMPLETE(1).xlsx.
- Existing CricField performance database.
- Previous GT squad and recruitment discussions.
- Existing set-wise auction analysis.
- Updated franchise purses and player availability.
- Collective ten-franchise recruitment strategies.

No GT-specific scouting graphic has been supplied. Do not invent franchise trials, private shortlists or confirmed management preferences.

Maintain separate assessments of cricketing quality, tactical eligibility, management preference, market valuation, maximum feasible bid and acquisition probability.

---

## 2. Revised collective auction baseline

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
| Total | ₹302.60 Cr | 67 | 26 |

### Conditional scenarios

LSG:

- Without Marsh refund: ₹47.45 Cr.
- With Marsh refund: ₹50.85 Cr.
- Seven or eight vacancies depending on roster-slot release.

DC:

- Miller available: ₹39.50 Cr.
- Miller unavailable without refund: ₹39.50 Cr.
- Hypothetical full refund: ₹41.50 Cr.
- Nine or ten vacancies depending on roster-slot release.

PBKS:

- Marco Jansen refund included.
- Locked purse: ₹25.60 Cr.
- Seven vacancies and three overseas slots.
- No alternative ₹18.60 Cr financial scenario.

### Collective purse combinations

- Confirmed PBKS refund: ₹302.60 Cr.
- PBKS + Marsh refund: ₹306 Cr.
- PBKS + hypothetical Miller refund: ₹304.60 Cr.
- All three refunds: ₹308 Cr.

Player availability, purse restoration and roster-slot release must remain independently configurable.

### Player registry

- Original player identities: 282.
- Available working pool: 281.
- Fraser-McGurk unavailable.
- Kusal Mendis included under the agreed working assumption.
- Regular window: original Lots 1–87, Sets 1–12.
- Active regular-window players: 86.
- Fresh accelerated players: 195.

Preserve original player identities, lot numbers and set memberships.

Regular-window cutoff and accelerated nomination allowances remain configurable assumptions.

---

## 3. GT starting state

- Purse: ₹8.75 Cr.
- Existing squad: 22 players.
- Maximum vacancies: three.
- Overseas capacity: two.
- Preferred recruitment composition: two Indians and one overseas player.
- Alternative composition: one Indian and two overseas players.

Do not interpret two overseas vacancies as a requirement to purchase two overseas players.

The preferred nationality distribution must depend on the strongest feasible squad construction.

Any reported trade or additional player acquisition must be independently verified before changing the starting state.

In particular, do not automatically assume Suryansh Shedge has joined GT or that a corresponding recruitment requirement has been fulfilled.

---

## 4. Existing playing XII construction

Based on our previously discussed GT squad plan:

1. Shubman Gill
2. Sai Sudharsan
3. Jos Buttler
4. Washington Sundar / Nishant Sindhu
5. Kumar Kushagra / Glenn Phillips / Tom Banton
6. Rahul Tewatia / Anuj Rawat
7. Jason Holder
8. Rashid Khan
9. Prasidh Krishna / Harshal Patel
10. Kagiso Rabada
11. Mohammed Siraj / Ashok Sharma / Arshad Khan
12. Relevant Indian Impact Player

Existing alternative resources include:

- Jayant Yadav.
- Sai Kishore.
- Manav Suthar.
- Other retained developmental batting and bowling resources.

Validate all names against the actual registered squad before production import.

### Existing structural strengths

- Established top three.
- Multiple Indian middle-order batting alternatives.
- Experienced frontline pace.
- Attacking overseas wrist-spin.
- Multiple left-arm spin resources.
- Existing Indian finishing options.
- Overseas pace all-rounder through Holder.

GT does not need to reconstruct its opening partnership, frontline pace or specialist spin attack unless an availability event creates a new requirement.

---

## 5. Preferred playing XII permutations

### Route A — Overseas finishing pace AR

1. Gill
2. Sudharsan
3. Buttler
4. Washington / Sindhu
5. Kushagra
6. Tewatia / New Indian finisher
7. New overseas finishing pace AR / Holder
8. Rashid
9. Prasidh / Harshal
10. Rabada
11. Siraj
12. Indian Impact Player

### Route B — Specialist overseas power hitter

1. Gill
2. Sudharsan
3. Buttler
4. Washington / Sindhu
5. New overseas power hitter
6. Tewatia / New Indian finisher
7. Holder / Indian bowling AR
8. Rashid
9. Prasidh / Harshal
10. Rabada / Indian pacer
11. Siraj
12. Relevant Impact Player

If the new overseas power hitter, Holder, Buttler, Rashid and Rabada are all selected, the combination becomes invalid because it contains five overseas players.

The engine must rotate at least one overseas player.

### Route C — Indian finishing reinforcement

1. Gill
2. Sudharsan
3. Buttler
4. Washington / Sindhu
5. New Indian middle-order batter
6. New Indian finisher / Tewatia
7. Holder
8. Rashid
9. Prasidh / Harshal
10. Rabada
11. Siraj
12. Indian Impact Player

This construction allows GT to strengthen its batting without sacrificing existing overseas bowling quality.

### Route D — Holder availability contingency

If Holder is unavailable:

- Activate the new overseas pace AR.
- Alternatively, recruit a specialist overseas finisher and redistribute seam bowling to Indian resources.
- Validate sufficient bowling options and batting depth.

Do not assume every batting-first pace AR is capable of replacing Holder's bowling workload.

---

## 6. Three primary recruitment departments

| Requirement | Priority | Nationality |
|---|---|---|
| Overseas finishing AR / Holder insurance | P0/P1 | OS |
| Indian finishing batter | P0/P1 | IND |
| Young top-order batting resource | P2 | IND |

### Department 1 — Overseas finishing AR

Preferred:

- Primary batting at No. 5–7.
- Ability to accelerate against pace.
- Genuine seam-bowling contribution.
- Batting-first or dual-skill orientation when prioritising finishing.
- Bowling-first orientation when specifically protecting Holder's bowling workload.

### Department 2 — Indian finisher

Preferred:

- Primary batting at No. 5–7.
- Credible finishing and boundary-hitting ability.
- Ability to complement Tewatia, Washington and Kushagra.
- Right-handed batting is desirable where it improves balance, but not compulsory.
- Supplementary spin or pace is an additional advantage.

### Department 3 — Young top-order batting

Preferred:

- Genuine primary batting at No. 1–3.
- Strong long-term potential.
- Ability to develop behind Gill and Sudharsan.
- Affordable acquisition.
- No immediate starting requirement.

This third department is developmental and should generally be deferred if more important finishing requirements remain unresolved.

---

## 7. Priority 1 — Overseas middle-order batting market

### Set 1

| Player | Lot | Base price | Primary batting | Estimated market |
|---|---:|---:|---|---:|
| Bevon Jacobs | 1 | ₹2 Cr | 5–6 | ₹2–5 Cr |
| Daryl Mitchell | 2 | ₹2 Cr | 4–5 | ₹2–5 Cr |
| Shimron Hetmyer | 6 | ₹2 Cr | 3, 5–6 | ₹7–12 Cr |

### GT suitability

#### Bevon Jacobs

- Natural No. 5–6 batting.
- Right-handed power-hitting profile.
- 718 recent T20 runs.
- Strike rate: 155.41.
- 23 batting innings.

Jacobs is an attractive specialist batting alternative if GT decides Holder already provides sufficient seam-bowling depth.

Do not classify him as a genuine pace AR merely because a bowling style appears in his registration.

Proposed GT ceiling: ₹3–4 Cr.

#### Daryl Mitchell

- Established No. 4–5 batting.
- Greater middle-order stability.
- 611 recent T20 runs.
- Strike rate: 144.79.
- 23 innings.

Mitchell is less directly suited to an explosive No. 6–7 requirement.

Proposed GT ceiling: ₹2.5–3.5 Cr.

#### Shimron Hetmyer

- Established middle-order finishing quality.
- 1,250 recent T20 runs.
- Strike rate: 169.61.
- 50 innings.

Strong cricketing suitability but generally poor affordability relative to GT's full purse.

GT should normally avoid a bidding war involving RR, LSG and DC.

A premium Hetmyer acquisition would leave insufficient flexibility for multiple remaining recruitment objectives.

---

## 8. Priority 2 — Overseas finishing pace AR

### Set 2

| Player | Primary batting | Bowling phase | Orientation | Estimated market |
|---|---|---|---|---:|
| Ben Stokes | 4–5 | Middle/death | Batting-first | ₹9–14 Cr |
| Dian Forrester | 6–7 | Middle/death | Batting-first | ₹1–4 Cr |
| Duan Jansen | 7–9 | PP | Bowling-first | ₹1.5–4 Cr |
| Nathan Smith | 7–8 | PP/death | Bowling-first | ₹1–3.5 Cr |
| Shamar Springer | 7–8 | Middle/death | Bowling-first | ₹2–5 Cr |

### Dian Forrester — primary value target

Forrester is among GT's most relevant early candidates.

Workbook evidence:

- Primary batting: No. 6–7.
- Left-handed batting.
- Right-arm seam.
- 511 recent T20 runs.
- Strike rate: 146.84.
- Nine wickets across 13 bowling innings.
- Economy: 8.14.

He offers greater finishing orientation than many bowling-first overseas ARs.

However, he is not automatically a complete Holder replacement because his bowling workload and IPL-level effectiveness require validation.

Proposed normal GT bidding ceiling: ₹3.5–4.5 Cr.

### Ben Stokes

Stokes possesses established career quality and batting flexibility.

However:

- His primary batting position is No. 4–5.
- His recent T20 evidence is absent from the workbook.
- His availability and bowling workload require assessment.
- His expected market range exceeds GT's complete purse.

GT should not be treated as a realistic premium Stokes bidder under the normal starting state.

Only reconsider if the actual market price falls substantially and a viable complete recruitment portfolio remains affordable.

### Bowling-first alternatives

Duan Jansen:

- Left-arm PP.
- Lower-order batting.
- Better bowling-led insurance than specialist finishing.

Nathan Smith:

- PP/death flexibility.
- Limited recent T20 sample.
- Potential affordable Holder insurance.

Shamar Springer:

- Middle/death bowling.
- Lower-order batting.
- Useful if GT prioritises bowling contribution over batting acceleration.

### Initial GT preference

For finishing-first recruitment:

1. Forrester.
2. Jacobs through specialist batting construction.
3. Mulder or other later dual-skill candidates.
4. Relevant batting-spin AR alternatives.

For genuine Holder bowling insurance:

1. Nathan Smith / Springer according to unresolved phases.
2. Duan Jansen if PP coverage is necessary.
3. Mulder.
4. Sutherland.
5. Sams and later bowling-first ARs.

Do not combine these into one unexplained universal ranking.

---

## 9. Set 1–2 buy-now versus wait engine

### Jacobs appears at Lot 1

If Jacobs is available around ₹2–3 Cr:

- Evaluate immediate specialist finishing acquisition.
- Compare against waiting for Forrester at Lot 10.
- Protect the Indian finishing and developmental batting budgets.
- Determine whether Holder insurance would remain unresolved.

### Jacobs acquired

Do not automatically pursue Forrester afterwards.

The second overseas slot should only be used if:

- Holder insurance remains essential.
- A valid playing XII can accommodate the acquisition.
- The remaining Indian recruitment objective is affordable.
- One of the original Indian departments can be genuinely removed or merged.

### Jacobs deliberately passed

Increase the importance of Forrester in Set 2.

Do not retrospectively treat Jacobs as available unless he remains eligible for recall.

### Forrester acquired

- Activate batting-first pace AR route.
- Prioritise Indian finishing.
- Retain young Indian batting acquisition.
- Reduce subsequent overseas batting demand.
- Separately assess whether Holder's bowling requirement has been fulfilled.

### Nathan, Duan or Springer acquired

- Improve bowling insurance.
- Retain Indian finishing as a major priority.
- Do not classify batting depth as fully resolved.

### Both early windows missed

- Preserve the overseas recruitment allocation.
- Promote Indian finishing in Sets 6–8.
- Protect Set 11 overseas AR recovery.
- Maintain eligible earlier recalls.

---

## 10. Later overseas batting and AR supply

| Player | Set | Primary batting | Orientation | Proposed market |
|---|---:|---|---|---:|
| Dan Lawrence | 11 | 4–5 | Batting-first spin AR | ₹2–4 Cr |
| James Coles | 11 | 3–4 | Batting-first spin AR | ₹0.75–2.5 Cr |
| Michael Bracewell | 11 | 5–6 | Dual-skill spin AR | ₹3–6 Cr |
| Nikhil Chaudhary | 11 | 5–6 | Batting-first spin AR | ₹1–4 Cr |
| Keemo Paul | 11 | 6–7 | Bowling-first pace AR | ₹1.5–3.5 Cr |
| Tom Curran | 11 | 6–7 | Bowling-first pace AR | ₹2–4.5 Cr |
| Wiaan Mulder | 11 | 5–6 | Dual-skill pace AR | ₹2–5 Cr |
| Will Sutherland | 11 | 6–7 | Bowling-first pace AR | ₹0.75–3 Cr |
| Daniel Sams | 18 | 6–7 | Bowling-first pace AR | ₹1.5–4 Cr |
| David Wiese | 18 | 7 | Bowling-first pace AR | ₹1.5–3 Cr |
| Matthew Forde | 18 | 8 | Bowling-first pace AR | ₹1.25–3 Cr |
| Mohammad Nabi | 18 | 6–7 | Dual-skill spin AR | ₹1–2.5 Cr |
| Roston Chase | 18 | 4 | Dual-skill spin AR | ₹0.75–2.5 Cr |
| Paul Walter | 20 | 1–2 | Batting-first pace AR | ₹0.50–2.5 Cr |
| Jason Smith | 25 | 5–6 | Batting-first pace AR | ₹0.75–2.5 Cr |
| Chris Green | 25 | 7–8 | Bowling-first spin AR | ₹0.75–2.5 Cr |
| Dunith Wellalage | 25 | 7–8 | Dual-skill spin AR | ₹1–3 Cr |
| Jordan Thompson | 32 | 6–8 | Bowling-first pace AR | ₹0.50–2 Cr |

Always enforce official reserve prices.

### Important later candidates

#### Wiaan Mulder

- Genuine dual-skill pace AR.
- Primary batting at No. 5–6.
- PP/middle bowling.
- 411 recent runs.
- Batting SR: 123.80.
- 25 wickets.

Better balanced contribution than a specialist batter, but finishing acceleration must be assessed separately.

#### Michael Bracewell

- No. 5–6 batting.
- Off-spin.
- 272 recent runs.
- Strike rate: 190.21.
- Seven wickets.
- Bowling economy: 10.29.

Relevant if GT prioritises batting power and off-spin rather than Holder-equivalent seam.

#### Nikhil Chaudhary

- No. 5–6 batting.
- Leg-spin.
- 530 recent runs.
- Strike rate: 140.58.
- Eleven wickets.

Offers batting and spin flexibility but overlaps with existing spin resources.

#### Will Sutherland

- No. 6–7 batting.
- Bowling-first seam.
- Potentially affordable Holder insurance.

#### Daniel Sams

- Left-arm death bowling.
- Lower-middle-order batting.
- 358 recent runs.
- Strike rate: 157.02.
- 49 wickets.
- Economy: 8.78.

A credible later bowling-first alternative.

#### Jason Smith

- No. 5–6 batting.
- Batting-first seam profile.
- 186 recent runs.
- Strike rate: 137.78.
- Recent bowling contribution not established in the extracted snapshot.

Relevant for later batting-first recovery, but do not assume dependable seam workload.

---

## 11. Priority 3 — Indian finishing market

This department may offer GT greater overall value than purchasing another premium overseas batter.

### Regular-window candidates

| Player | Set | Hand | Primary batting | Estimated market |
|---|---:|---|---|---:|
| Himmat Singh | 6 | Right | 5–6 | ₹0.30–1.5 Cr |
| Mahipal Lomror | 6 | Left | 4–7 | ₹1.5–4 Cr |
| Shahrukh Khan | 6 | Right | 5–7 | ₹0.75–3 Cr |
| Nehal Wadhera | 7 | Left | 4–5 | ₹3–7 Cr |
| Manvanth Kumar | 7 | Left | 6–7 | ₹3–6 Cr |
| Ravi Singh | 8 | Left | 4–5 | ₹1–4 Cr |
| Tejasvi Dahiya | 8 | Right | 4–5 | ₹1–4 Cr |
| SDNV Prasad | 8 | Left | 6 | ₹0.30–2 Cr |

### Recent workbook performance

| Player | Runs | Innings | Strike rate |
|---|---:|---:|---:|
| Ravi Singh | 312 | 8 | 195.00 |
| Tejasvi Dahiya | 354 | 12 | 192.39 |
| Manvanth Kumar | 238 | 13 | 175.00 |
| Himmat Singh | 256 | 14 | 159.01 |
| Lomror | 320 | 10 | 157.64 |
| Shahrukh Khan | 161 | 11 | 129.84 |
| Wadhera | 147 | 13 | 127.83 |

These figures are aggregate batting statistics. They must not be treated as verified finishing strike rates without situation-specific analysis.

### GT management preference

Himmat:

- Direct No. 5–6 batting suitability.
- Right-handed balance.
- Potentially affordable.

Shahrukh:

- Familiar finishing profile.
- Recent returns do not justify reputation-based premium valuation.
- Evaluate approximately ₹0.75–2 Cr as a GT value opportunity.

Lomror:

- Flexible batting positions.
- Supplementary left-arm spin.
- Not a proven full bowling AR.

Ravi and Dahiya:

- Strong recent aggregate batting samples.
- Wicketkeeping flexibility.
- Primarily No. 4–5 rather than exact No. 7 finishers.

Manvanth:

- Death bowling and lower-order batting.
- Bowling-first AR.
- Relevant if GT also requires supplementary seam.
- Do not automatically bid against MI, KKR and LSG at inflated prices.

Wadhera:

- Primarily middle-order batting.
- Expensive relative to GT's purse.
- Consider only if management deliberately restructures the batting requirement.

---

## 12. Accelerated Indian finishing alternatives

GT should particularly investigate the later domestic market because many other franchises may have already completed their major batting purchases.

### Specialist batting

| Player | Set | Primary batting |
|---|---:|---|
| Abhinav Manohar | 13 | 6–7 |
| Ashwin Hebbar | 13 | 5 |
| Kunal Singh Rathore | 15 | 3, 5 |
| Rahul Kumar | 20 | 4–5 |
| Aditya Raval | 22 | 5–6 |
| Dinesh Bana | 22 | 6–7 |
| Salman Nizar | 27 | 5 |
| Dheeraj Kumar | 34 | 5–6 |

### Batting and all-rounder alternatives

| Player | Set | Primary batting | Additional skill |
|---|---:|---|---|
| Samant Jakhar | 14 | 6 | Dual-skill middle/death pace |
| Sanvir Singh | 14 | 6 | Batting-first pace AR |
| RS Ambrish | 21 | 6–7 | Dual-skill PP/middle pace |
| Varun Bisht | 21 | 5–6 | Batting-first off-spin |
| Aman Bhadoriya | 28 | 4–5 | Batting-first LA spin |
| Pugazhendi Akash | 28 | 5–6 | Dual-skill off-spin |
| Ritik Tada | 28 | 6 | Batting-first pace |
| Sunny Sandhu | 28 | 6 | Dual-skill death pace |
| Yash Kadam | 28 | 5 | Dual-skill off-spin |
| Daksh Kamra | 32 | 5–6 | Dual-skill leg-spin |
| Dev Lakra | 32 | 5–6 | Batting-first pace |
| Sairaj Patil | 32 | 7 | Dual-skill middle/death pace |
| Aman Khan | 35 | 5–6 | Batting-first pace |
| Mayank Rawat | 35 | 6–7 | Batting-first off-spin |
| R Rajkumar | 37 | 6 | Dual-skill pace |
| Shubhang Hegde | 37 | 5–6 | Dual-skill LA spin |
| Ashwanth Valthapa | 38 | 5–6 | Batting-first off-spin |
| Ankit Dabas | 39 | 6–7 | Dual-skill off-spin |

### Particularly important candidates

Ashwin Hebbar:

- 305 recent runs.
- Strike rate: 176.30.
- Nine innings.
- Primary No. 5.
- Alternative No. 4 or 6.

Hebbar should receive serious consideration as an affordable middle-order/finishing acquisition.

Yash Kadam:

- 454 runs.
- Strike rate: 165.70.
- 29 wickets.
- Economy: 7.48.

Strong aggregate dual-skill evidence, subject to competition and evidence-quality adjustments.

Samant Jakhar:

- 225 runs.
- Strike rate: 187.50.
- 14 wickets.
- Primary No. 6.
- Bowling economy: 11.11.

Interesting batting and seam profile, but bowling effectiveness requires scrutiny.

Pugazhendi Akash:

- 146 runs.
- Strike rate: 214.70.
- Seven batting innings.
- Three wickets.

High-upside small-sample prospect.

Abhinav Manohar:

- Natural No. 6–7 positional fit.
- Previous franchise familiarity.
- Recent workbook sample is limited and independently unreconciled.

Do not assume historical reputation establishes current form.

---

## 13. Priority 4 — Young Indian batting succession

GT's opening partnership is already strong.

The third acquisition should be a long-term batting investment rather than an expensive immediate starter.

### Regular-window candidates

| Player | Set | Primary position | Estimated market |
|---|---:|---|---:|
| Sahil Parakh | 6 | 1–3 | ₹1–4 Cr |
| Yash Dhull | 6 | 1–3 | ₹2–5 Cr |
| Uday Saharan | 6 | 3 | ₹0.30–1.5 Cr |
| M Hemanth Reddy | 7 | 1–2 | ₹0.30–2 Cr |
| Vikalp Tiwari | 7 | 3–4 | ₹0.30–2 Cr |
| Siddharth Joon | 8 | 1–2 | ₹0.30–1.5 Cr |
| Yash Dalal | 8 | 1–2 | ₹0.30–1.5 Cr |

Vikalp provides alternative opening eligibility but should remain primarily classified as a No. 3–4 batting spin AR.

Porel and Azharuddeen are conditional wicketkeeping acquisitions rather than automatic developmental priorities.

### Accelerated candidates

- S13: Aaryavir Sehwag, Atharva Taide, Balasubramaniam Sachin, Kodimela Himateja, Shikhar Mohan, Vihaan Malhotra.
- S14: Karan Lal, Md Kounain Quraishi.
- S15: Harvik Desai, Aryan Juyal.
- S20: Aman Mokhade, Ankit Kumar, Manan Vohra.
- S22: Athish SR, Tushar Raheja, Hardik Tamore.
- S27: Aarya Desai, Parth Choudhary, Rohan Kunnummal, Sachin Yadav.
- S28: Arjun Azad.
- S31: Anmol Sharma, Musaif Ajaz, Rahul Raj Namala.
- S34: Shubham Khajuria, Sumeir Zaveri.
- S35: Yuvraj Chaudhary.

Distinguish genuine developmental prospects from experienced domestic batting alternatives.

### Important evidence

| Player | Recent runs | Innings | SR |
|---|---:|---:|---:|
| Kodimela Himateja | 776 | 14 | 170.90 |
| Shikhar Mohan | 506 | 16 | 162.00 |
| Yash Dhull | 447 | 10 | 178.09 |
| Sahil Parakh | 300 | 11 | 189.87 |
| Hemanth Reddy | 296 | 11 | 170.11 |
| Vihaan Malhotra | 242 | 7 | 154.14 |
| Karan Lal | 219 | 7 | 180.99 |

Some records come from limited or independently unreconciled archives.

Evaluate age, competition strength, sample coverage, batting position, broader-format evidence and long-term development.

### GT preference

Investigate Himateja, Vihaan, Shikhar, Aaryavir and other credible young batters rather than compulsorily chasing Sahil or Dhull at premium prices.

GT has greater freedom to wait because its opening positions are already protected.

---

## 14. Optional second overseas acquisition

GT has two overseas vacancies, but the preferred strategy uses only one.

Allow a second overseas acquisition only when it creates a stronger overall portfolio.

### Valid situations

- A specialist overseas power hitter is acquired cheaply, but Holder insurance remains essential.
- A bowling-first overseas AR is acquired cheaply and an additional batting resource becomes exceptional value.
- The existing Indian finishing requirement is addressed through a retained or newly verified resource.
- Another valid roster or playing-combination change reduces the necessity of one Indian recruitment department.

### Invalid situations

- Buying two overseas ARs simply because two slots exist.
- Purchasing an additional specialist spinner despite Rashid and adequate Indian spin coverage.
- Acquiring another overseas opener without a genuine availability problem.
- Purchasing a premium frontline pacer without a corresponding unresolved requirement.
- Sacrificing both Indian batting recruitment needs for redundant overseas depth.

If the model selects two overseas players, explicitly state which original Indian mandate has been removed, merged or deferred.

---

## 15. Regular-window recruitment roadmap

| Set | Strategic instruction | Initial urgency |
|---|---|---|
| S1 | Jacobs or Mitchell at value | Major |
| S2 | Forrester or Holder insurance | Critical |
| S3 | Overseas batting/WK contingency | Low |
| S4 | Specialist pace only if genuine new requirement | Low |
| S5 | Specialist spin only under structural change | Low |
| S6 | Indian finisher or developmental batting | Major |
| S7 | Indian AR or young batting value | Conditional |
| S8 | Ravi, Dahiya or SDNV Prasad | Major |
| S9 | Indian pace only if availability changes | Low |
| S10 | Specialist spinner generally unnecessary | Low |
| S11 | Overseas batting/pace AR recovery | Critical if unresolved |
| S12 | Overseas specialist pace contingency | Low |

### Primary recruitment windows

1. Sets 1–2: Overseas finishing and AR opportunity.
2. Sets 6–8: Indian finishing value.
3. Set 11: Overseas AR recovery.
4. Sets 13–39: Indian finishing and developmental batting alternatives.

GT should not remain artificially active in every auction set.

---

## 16. Initial budget architecture

### Preferred nationality route

| Department | Initial allocation |
|---|---:|
| Overseas finishing AR / Holder insurance | ₹4.50 Cr |
| Indian finishing batter | ₹2.50 Cr |
| Young Indian batter | ₹1 Cr |
| General reserve | ₹0.75 Cr |
| Total | ₹8.75 Cr |

### Alternative overseas-heavy route

| Department | Initial allocation |
|---|---:|
| Overseas batting resource | ₹3 Cr |
| Overseas pace AR | ₹2.75 Cr |
| Indian finisher or flexible batter | ₹2.25 Cr |
| General reserve | ₹0.75 Cr |
| Total | ₹8.75 Cr |

The second route requires a valid explanation for dropping or merging the developmental Indian batting department.

### Timing allocation

- Regular-window envelope: ₹5.50 Cr.
- Accelerated reserve: ₹3.25 Cr.
- Approximate ratio: 63:37.

Allow greater patience when early market prices exceed GT-specific willingness to pay.

Do not force spending to achieve the timing ratio.

Budget allocations and timing envelopes must not be added together.

---

## 17. Dynamic budget transfer rules

### Forrester acquired for ₹3 Cr

Remaining purse: ₹5.75 Cr.

Promote:

- Indian finishing.
- Young Indian batting.
- Additional quality within the Indian batting bracket.

Reduce subsequent overseas batting demand.

### Jacobs acquired for ₹2.50 Cr

Remaining purse: ₹6.25 Cr.

Evaluate:

- Affordable Holder insurance.
- Indian finishing priority.
- Whether the second overseas position creates a stronger complete portfolio.

### Overseas AR acquired for ₹5 Cr

Remaining purse: ₹3.75 Cr.

Prioritise one strong Indian finishing acquisition and one affordable developmental batter.

Avoid premium domestic bidding wars.

### Himmat acquired cheaply

Transfer genuine savings towards overseas AR quality or young batting.

### Indian finishing acquired at a premium

Reduce overseas spending or defer the developmental acquisition only if the remaining squad remains viable.

### All early overseas targets missed

Retain the overseas budget.

Do not classify the missed bids as savings unless the original requirement is removed through a valid tactical restructuring.

### Maximum feasible bid

Maximum feasible bid = Remaining purse − Protected completion cost.

Protected completion cost must represent a feasible remaining recruitment portfolio rather than an arbitrary minimum reserve.

---

## 18. Illustrative acquisition portfolios

| Route | Hypothetical acquisitions | Spend | Unspent purse |
|---|---|---:|---:|
| A — Preferred value | Forrester 3.5 + Himmat 1 + Himateja 0.75 | ₹5.25 Cr | ₹3.50 Cr |
| B — Indian finishing priority | Forrester 3 + Ravi 2.5 + Vihaan 1 | ₹6.50 Cr | ₹2.25 Cr |
| C — Overseas AR recovery | Mulder 3.5 + Hebbar 1.5 + Shikhar 0.75 | ₹5.75 Cr | ₹3 Cr |
| D — Bowling insurance | Sutherland 2 + Shahrukh 1.5 + Hemanth 1 | ₹4.50 Cr | ₹4.25 Cr |
| E — Alternative spin AR | Bracewell 3.5 + Himmat 1 + Himateja 0.75 | ₹5.25 Cr | ₹3.50 Cr |
| F — Two overseas | Jacobs 2.5 + Nathan Smith 2 + Hebbar 1.5 | ₹6 Cr | ₹2.75 Cr |
| G — Accelerated value | Sams 2.5 + Yash Kadam 1.5 + Vihaan 0.75 | ₹4.75 Cr | ₹4 Cr |

### Route-specific restrictions

Route A:

- Strong batting-first overseas and domestic value construction.
- Verify Forrester's bowling workload.

Route B:

- Ravi provides No. 4–5 and wicketkeeping rather than exact No. 7 finishing.

Route C:

- Mulder provides dual-skill seam.
- Assess actual finishing effectiveness.

Route D:

- Sutherland protects bowling more directly than batting.

Route E:

- Bracewell provides spin rather than Holder-equivalent seam.
- Only viable with sufficient retained pace.

Route F:

- Fills two overseas positions.
- Removes the dedicated young Indian batting acquisition.
- Requires explicit portfolio justification.

Route G:

- Depends on accelerated nomination and acquisition availability.
- Do not assume all three prospects will be presented.

All prices are hypothetical hammer prices.

Unspent purse is acceptable if every meaningful recruitment requirement is fulfilled.

Do not force GT to spend all ₹8.75 Cr.

---

## 19. Recruitment assurance

GT has the lowest nomination pressure of all ten franchises.

| Assumed own nominations | Arithmetic early minimum | Preferred early acquisitions |
|---|---:|---:|
| 4 | 0 | 1–2 |
| 5 | 0 | 1–2 |
| 6 | 0 | 1–2 |

GT could theoretically enter acceleration with all three vacancies remaining and retain at least one additional own nomination request under the four-request assumption.

However, nomination does not guarantee acquisition.

The engine must prioritise department coverage rather than purchase count alone.

Apply shared configurable targets:

- At least 60% essential department coverage where feasible.
- At least 50% first-choice recruitment among covered essential departments.
- Retained-core protection.
- Financial and nomination feasibility.

GT can accept lower early coverage if credible later acquisition pathways and sufficient nomination insurance remain available.

---

## 20. Accelerated nomination optimisation

### Unresolved overseas batting-first AR

Major options:

- Jason Smith.
- Eligible Forrester recall.
- Other eligible batting-led AR recalls.
- Paul Walter through alternative batting construction.

### Unresolved Holder bowling insurance

Major options:

- Daniel Sams.
- Matthew Forde.
- David Wiese.
- Jordan Thompson.
- Zak Foulkes.
- Eligible earlier bowling AR recalls.

### Unresolved Indian finisher

Major options:

- Ashwin Hebbar.
- Abhinav Manohar.
- Samant Jakhar.
- Sunny Sandhu.
- Yash Kadam.
- Aman Khan.
- Mayank Rawat.
- Ankit Dabas.

### Unresolved developmental batting

Major options:

- Vihaan Malhotra.
- Kodimela Himateja.
- Shikhar Mohan.
- Aaryavir Sehwag.
- Other verified young top-order prospects.

### Example post-Set-12 scenario

GT purchases only Forrester for ₹3.50 Cr.

Remaining state:

- Purse: ₹5.25 Cr.
- Vacancies: two.
- Overseas capacity: one.
- Preferred remaining acquisitions: two Indians.

Five-request illustration:

1. Ashwin Hebbar — Indian finishing.
2. Vihaan Malhotra — developmental batting.
3. Kodimela Himateja — batting succession insurance.
4. Sunny Sandhu — finishing and pace alternative.
5. Yash Kadam — batting and spin alternative.

Do not nominate additional overseas players unless the portfolio requirements change.

### Example if no early acquisitions occur

Potential own requests:

1. Daniel Sams or Jason Smith, depending on AR orientation.
2. Ashwin Hebbar.
3. Vihaan Malhotra.
4. Himateja or another developmental alternative.
5. Eligible Forrester recall.
6. Indian finishing insurance.

Optimise the nomination requests jointly with probable rival nominations.

---

## 21. Cross-franchise competition intelligence

| GT target | Major projected competitors |
|---|---|
| Jacobs | RR, RCB, LSG, conditional DC |
| Forrester | MI, RR, LSG, conditional PBKS |
| Nathan Smith | PBKS, LSG, MI |
| Springer | PBKS, LSG, RR, MI |
| Mulder | MI, RR, LSG, PBKS |
| Bracewell | SRH, RR, LSG, PBKS, RCB |
| Himmat | RCB, SRH, LSG, KKR |
| Ravi/Dahiya | RR, KKR, MI, DC, LSG |
| Sahil/Dhull | DC, LSG, SRH, RCB |
| Manvanth | MI, KKR, LSG, PBKS |
| Hebbar | RR, PBKS, LSG, DC conditionally |
| Sams | PBKS, RR, MI, LSG |
| Vihaan/Himateja | Domestic succession-oriented franchises |

### GT's competitive advantage

GT may face significant competition during early marquee recruitment.

However, if other teams:

- Fill their overseas slots.
- Spend heavily on premium acquisitions.
- Complete their Indian batting requirements.
- Enter acceleration with limited purse.

GT can become a strong value bidder despite its comparatively small starting purse.

A remaining ₹5–6 Cr for two vacancies can provide more practical bidding flexibility than a franchise with ₹15 Cr and six unresolved requirements.

The engine must consider available purse relative to remaining protected requirements, not just total purse.

---

## 22. Dynamic player elimination

After every auction event, remove or demote candidates according to:

- Completed recruitment department.
- Remaining purse.
- Remaining vacancies.
- Overseas capacity.
- Playing XII compatibility.
- Retained-player availability.
- Duplicate tactical roles.
- Price exceeding feasible ceiling.
- Player sold to another franchise.
- Recall eligibility.
- Nomination feasibility.

Examples:

- Forrester acquired: demote redundant overseas batting ARs.
- Indian finisher acquired: remove equivalent finishing targets unless a second requirement genuinely exists.
- Both Indian batting requirements fulfilled: promote only the unresolved overseas department.
- Two overseas players acquired: eliminate all remaining overseas candidates.
- Three vacancies filled: terminate active acquisition recommendations.
- Existing player becomes unavailable: create a new conditional requirement only after validating roster rules.

GT should not continue recommending players merely because they have high universal quality scores.

---

## 23. Recruitment Navigator requirements

### Overseas finishing filter

- Nationality: OS.
- Primary batting: No. 5–7.
- Batting-first or dual-skill preference.
- Genuine bowling contribution where required.
- Market price.
- GT-specific willingness to pay.
- Remaining overseas capacity.

### Holder insurance filter

- Nationality: OS.
- Pace AR.
- Bowling-first or genuine dual-skill.
- Primary or acceptable alternative lower-order batting.
- Relevant PP, middle or death phase.
- Dependable bowling workload.
- Availability and fitness.

### Indian finishing filter

- Nationality: IND.
- Primary batting: No. 5–7.
- Alternative No. 4 or 8 where credible.
- Situation-specific batting acceleration.
- Supplementary bowling as an optional advantage.

### Young Indian batting filter

- Nationality: IND.
- Genuine primary top-order batting.
- Developmental potential.
- Age and career trajectory.
- Competition-adjusted evidence.
- Affordable acquisition.

All rankings must respond to current squad requirements.

---

## 24. Auction Nexus integration

### Player Pool

Display canonical player identity, availability, tactical profile, evidence quality and registered reserve price.

### Role Matrix

Separate primary and alternative batting positions, bowling phases, handedness and AR orientation.

### Franchises

Display GT's retained-core strength, three vacancies and alternative playing combinations.

### Auction Strategy

Display:

- Selective recruitment philosophy.
- Forrester versus specialist batting decision.
- Holder insurance.
- Indian finishing depth.
- Young batting succession.
- Two-overseas alternative construction.
- Flexible budget allocation.
- Deliberate waiting opportunities.
- Nomination insurance.

### Playbook

Display set-wise buy, wait, pass, missed-target and recovery instructions.

### Navigator

Display exact-fit players under the unresolved recruitment department.

### Competition

Identify genuine competing franchises and changing purchasing power.

### Market

Display scarce finishing profiles, abundant alternatives and waiting risk.

### Sets

Display regular-window opportunities, fresh accelerated prospects and eligible recalls.

### Price Lab

Separate:

- Expected market price.
- GT willingness to pay.
- Maximum feasible bid.
- Recommended bidding ceiling.
- Purchase probability.

### Live Room

Display:

- Current player.
- Remaining role requirements.
- Bidding recommendation.
- Competitor behaviour.
- Downstream opportunity cost.
- Portfolio feasibility.
- Buy, wait or withdraw decision.

Inherit the common eleven-tab backend architecture.

Do not redesign unrelated pages.

---

## 25. Backend implementation

Use common shared services for:

- Canonical player registry.
- Tactical player intelligence.
- Franchise state.
- Recruitment mandates.
- Eligibility.
- Preference ranking.
- Market valuation.
- Competition.
- Budget allocation.
- Portfolio optimisation.
- Nomination optimisation.
- Recall eligibility.
- Event processing.

GT must not have an independent or conflicting market state.

Maintain separate confirmed, hypothetical and historical reference scenarios.

Use compact payloads, cached tactical classifications and incremental event-driven recalculation.

Avoid exhaustive simulations on every page request.

---

## 26. Validation and acceptance tests

Test:

- Jacobs acquired at bargain price.
- Jacobs deliberately passed for Forrester.
- Forrester acquired around ₹3–4 Cr.
- Forrester exceeds GT's strategic ceiling.
- Stokes rejected due to financial infeasibility.
- Bowling-first overseas AR acquired.
- Holder bowling requirement remains unresolved after specialist batting purchase.
- All early overseas options missed.
- Indian finisher acquired in Set 6.
- Ravi or Dahiya acquired as MO/WK insurance.
- Hebbar nominated during acceleration.
- Mulder or Sutherland acquired in Set 11.
- Young Indian batter deferred.
- Two overseas acquisitions with valid department restructuring.
- Two overseas acquisitions without valid restructuring rejected.
- Five-overseas playing combination rejected.
- Unverified trade does not alter starting squad.
- Four, five and six own nomination allowances.
- All three vacancies filled.
- Remaining purse intentionally unspent.
- PBKS ₹25.60 Cr confirmed purse.
- Both Marsh purse scenarios.
- Miller contingency.
- Eligible earlier recalls.
- Rival purchases changing market demand.
- Budget reconciliation.

Ensure no unavailable player is recommended as purchasable.

Ensure primary roles, alternative roles and genuine role fulfilment remain distinct.

---

## 27. Final Gujarat Titans strategic policy

Auction philosophy:

**Selective finishing reinforcement, retained-core protection and value-based succession planning.**

Preferred recruitment order:

1. Overseas finishing pace AR or a strategically suitable Holder insurance option.
2. Indian No. 5–7 batting resource.
3. Affordable young Indian top-order prospect.

Preferred early acquisition count: one to two.

Regular-window envelope: ₹5.50 Cr.

Accelerated reserve: ₹3.25 Cr.

Preferred value route:

**Dian Forrester + Indian finisher such as Himmat/Hebbar + young Indian batter such as Himateja/Vihaan.**

Do not make all three acquisitions compulsory at the earliest opportunity.

Do not force full purse expenditure.

Avoid premium bidding wars against franchises with more urgent structural needs.

Use GT's low nomination pressure and retained squad strength as strategic advantages.

All market valuations, player preferences and acquisition probabilities remain provisional until collective ten-franchise calibration.

Preserve this specification as the Gujarat Titans franchise strategy reference within CricField Auction Nexus.