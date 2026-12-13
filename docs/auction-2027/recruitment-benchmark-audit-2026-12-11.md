# Recruitment benchmark: engine vs owner benchmark

Built 2026-12-11. Source: `external/expert-benchmark/recruitment-benchmark-2026-12-11.json` (owner's pre-auction preference order, 138 players, all matched to the official list).

How it is used: a bounded sort bonus on top of the evidence fit (first choice +6, #2 +4, #3 +3, later +2), only for a player already eligible for the role. Credibility lines (fit 50 credible, 45 listed) use the fit alone, and prices ignore it. Role corrections marked "not preferred" remove that role. Navigator skill lists now take all-rounders in bowling positions too.

**Agreement:** the engine's first choice matches the benchmark's in 22 of 37 role lists.

## 1. First choices by role (Navigator, within the cohort)

| Cohort · role | Benchmark first choice | Engine first choice | Benchmark names: engine place, fit |
|---|---|---|---|
| Overseas capped · opener | Pathum Nissanka | Pathum Nissanka (89) | Pathum Nissanka: #1, 89; Rachin Ravindra: #5, 64; Kusal Mendis: #4, 70; Jake Fraser-McGurk: #2, 75; Shai Hope: #3, 74 |
| Overseas capped · top | Kusal Mendis | Pathum Nissanka (77) | Kusal Mendis: #2, 70; Rachin Ravindra: #5, 64; Shai Hope: #4, 69; Pathum Nissanka: #1, 77 |
| Overseas capped · middle | Daryl Mitchell | Shimron Hetmyer (89) | Daryl Mitchell: #2, 79; Shimron Hetmyer: #1, 89; Dan Lawrence: #10, 49; Bevon Jacobs: #3, 69 |
| Overseas capped · finisher | Shimron Hetmyer | Shimron Hetmyer (78) | Shimron Hetmyer: #1, 78; Bevon Jacobs: #3, 64; Michael Bracewell: #4, 61; Dian Forrester: #6, 59; Tom Curran: #2, 68 |
| Overseas capped · keeper | Kusal Mendis | Kusal Mendis (73) | Kusal Mendis: #1, 73; Shai Hope: #2, 70; Connor Esterhuizen: #3, 49 |
| Overseas capped · pace-pp | Trent Boult | Blessing Muzarabani (75) | Trent Boult: #3, 63; Blessing Muzarabani: #1, 75; Fazalhaq Farooqi: #2, 68; Spencer Johnson: #5, 64 |
| Overseas capped · pace-mid | Anrich Nortje | Anrich Nortje (63) | Anrich Nortje: #1, 63; Gerald Coetzee: #11, 48; Shamar Joseph: #15, 48; Ottneil Baartman: #2, 58 |
| Overseas capped · pace-death | Matheesha Pathirana | Matheesha Pathirana (66) | Matheesha Pathirana: #1, 66; Ottneil Baartman: #2, 64; Anrich Nortje: #5, 61; Fazalhaq Farooqi: #3, 65 |
| Overseas capped · left-pace | Trent Boult | Fazalhaq Farooqi (57) | Trent Boult: under 45; Fazalhaq Farooqi: #1, 57; Spencer Johnson: #2, 53; Reece Topley: under 45 |
| Overseas capped · wrist | Wanindu Hasaranga | Wanindu Hasaranga (71) | Wanindu Hasaranga: #1, 71; Arab Gul: #2, 58 |
| Overseas capped · off | Allah Mohammad Ghazanfar / Mujeeb Ur Rahman | Mohammad Nabi (78) | Allah Mohammad Ghazanfar: #6, 58; Mujeeb Ur Rahman: #2, 70; Maheesh Theekshana: #3, 69; Chris Green: #4, 67 |
| Overseas capped · left-spin | Dunith Wellalage | Rachin Ravindra (67) | Dunith Wellalage: #2, 60; Rachin Ravindra: #1, 67; James Coles: #3, 50 |
| Overseas capped · pace-ar | Ben Stokes | Ben Stokes (58) | Ben Stokes: #1, 58; Will Sutherland: #2, 50; Tom Curran: under 45; Daniel Sams: under 45; Dian Forrester: #3, 50; Matthew Forde: under 45 |
| Overseas capped · spin-ar | Rachin Ravindra / Wanindu Hasaranga | Mohammad Nabi (78) | Rachin Ravindra: #3, 65; Wanindu Hasaranga: #2, 72; Michael Bracewell: #7, 57; James Coles: #9, 52; Dunith Wellalage: #6, 60; Mohammad Nabi: #1, 78 |
| Indian uncapped · opener | Abishek Porel | Abishek Porel (65) | Abishek Porel: #1, 65; Atharva Taide: #2, 61; Tushar Raheja: #5, 56; Rohan Kunnummal: #3, 62; Mohammed Azharuddeen: #8, 54 |
| Indian uncapped · top | Yash Dhull | Yash Dhull (68) | Yash Dhull: #1, 68; Nitish Rana: #2, 68; Aman Mokhade: #7, 54; Atharva Taide: #4, 65; Ankit Kumar: #6, 56 |
| Indian uncapped · middle | Nehal Wadhera / Nitish Rana | Nehal Wadhera (62) | Nehal Wadhera: #1, 62; Nitish Rana: under 45; Yash Rathod: #7, 54; Himmat Singh: under 45; Jonty Sidhu: #14, 52; Mahipal Lomror: #5, 59 |
| Indian uncapped · finisher | Ravi Singh / Tejasvi Dahiya | Mahipal Lomror (60) | Ravi Singh: under 45; Tejasvi Dahiya: #3, 52; Abhinav Manohar: #4, 52; Shahrukh Khan: #2, 55; Mahipal Lomror: #1, 60; Robin Minz: #20, 47 |
| Indian uncapped · keeper (top) | Abishek Porel | Abishek Porel (75) | Abishek Porel: #1, 75; Tushar Raheja: #6, 53; Mohammed Azharuddeen: #4, 62; Harvik Desai: #9, 52; Aryan Juyal: #8, 54 |
| Indian uncapped · keeper (middle) | Tejasvi Dahiya | Abishek Porel (75) | Tejasvi Dahiya: #2, 65; Ravi Singh: #3, 65; Kunal Singh Rathore: #5, 55; Robin Minz: under 45; Siddharth Joon: #7, 53 |
| Indian uncapped · pace-pp | Chetan Sakariya | Chetan Sakariya (55) | Chetan Sakariya: #1, 55; Vidwath Kaverappa: #2, 54; Raj Limbani: #11, 49; Simarjeet Singh: #17, 48; Safvan Patel: #12, 50 |
| Indian uncapped · pace-mid | M Nidheesh | Raj Limbani (57) | M Nidheesh: #2, 48; Sukhdeep Singh Bajwa: under 45; Raj Limbani: #1, 57; Satyanarayana Raju: #8, 47 |
| Indian uncapped · pace-death | Sayan Ghosh | Sayan Ghosh (55) | Sayan Ghosh: #1, 55; Chetan Sakariya: #2, 55; Vivek Shelar: #3, 52; KM Asif: #13, 46; Sukhdeep Singh Bajwa: #15, 45 |
| Indian uncapped · left-pace | Chetan Sakariya | Chetan Sakariya (54) | Chetan Sakariya: #1, 54; Safvan Patel: #3, 53; Abhilash Shetty: #2, 54; Naman Tiwari: #4, 48; Mohammed Izhar: #5, 47 |
| Indian uncapped · wrist (right-arm) | Mayank Markande | Bailapudi Yeswanth (64) | Mayank Markande: #8, 45; Shivam Shukla: #2, 56; Jhathavedh Subramanyan: #3, 57; Bailapudi Yeswanth: #1, 64; Mohit Rathee: #9, 48 |
| Indian uncapped · wrist (left-arm) | Vignesh Puthur | Bailapudi Yeswanth (64) | Vignesh Puthur: #4, 53; Badal Rawat: #5, 54; Satvik Deswal: #12, 45; Aniket Rahal: #11, 47 |
| Indian uncapped · off | Hrithik Shokeen | Yash Kadam (61) | Hrithik Shokeen: #4, 49; Tanush Kotian: #2, 53; Karan Lal: #3, 52; Maxwell Swaminathan: #5, 48 |
| Indian uncapped · left-spin | Kumar Kartikeya | Kumar Kartikeya (58) | Kumar Kartikeya: #1, 58; Swapnil Singh: #4, 52; Ajay Mandal: #6, 48; Shubhang Hegde: #3, 55; Atharva Ankolekar: #2, 56 |
| Indian uncapped · pace-ar | Manvanth Kumar / Aman Khan | Rohit Kumar (51) | Manvanth Kumar: #2, 45; Aman Khan: under 45; Rohit Kumar: #1, 51; Sukhdeep Singh Bajwa: under 45; Atit Sheth: under 45; Yudhvir Singh: under 45 |
| Indian uncapped · spin-ar | Yash Kadam / Prashant Veer | Yash Kadam (60) | Yash Kadam: #1, 60; Prashant Veer: #3, 50; Tanush Kotian: #4, 50; Shubhang Hegde: #2, 55; Swapnil Singh: #7, 49; Karan Lal: #6, 49 |
| Indian capped · opener | Karun Nair | Karun Nair (54) | Karun Nair: #1, 54; Rahul Tripathi: #2, 48 |
| Indian capped · top | Karun Nair | Karun Nair (60) | Karun Nair: #1, 60; Rahul Tripathi: #2, 53 |
| Indian capped · middle | Deepak Hooda | Deepak Hooda (49) | Deepak Hooda: #1, 49; Karun Nair: under 45; Rahul Tripathi: under 45 |
| Indian capped · pace-pp | Deepak Chahar | Deepak Chahar (64) | Deepak Chahar: #1, 64; Jaydev Unadkat: #2, 60; Akash Deep: #3, 51 |
| Indian capped · pace-mid | Avesh Khan | Jaydev Unadkat (56) | Avesh Khan: under 45; Kuldeep Sen: #2, 52; Umran Malik: #3, 51 |
| Indian capped · pace-death | Avesh Khan | Avesh Khan (58) | Avesh Khan: #1, 58; Tushar Deshpande: #3, 46; Jaydev Unadkat: #2, 51 |
| Indian capped · left-pace | Jaydev Unadkat | Jaydev Unadkat (51) | Jaydev Unadkat: #1, 51 |

## 2. Benchmark names the engine still keeps under 45, and why

These are eligible for the role, but their own record there scores under 45. The benchmark can reorder close calls; it does not lift a weak record.

- **Trent Boult** (Overseas capped left-pace): listed elsewhere: pace-pp 63, pace-death 47 · IPL: 125 matches
- **Reece Topley** (Overseas capped left-pace): listed elsewhere: pace-pp 61, pace-death 45 · IPL: 6 matches
- **Tom Curran** (Overseas capped pace-ar): listed elsewhere: finisher 68, pace-pp 54, pace-mid 51 · IPL: 13 matches
- **Daniel Sams** (Overseas capped pace-ar): listed elsewhere: finisher 57, pace-pp 46, pace-mid 49, pace-death 55 · IPL: 17 matches
- **Matthew Forde** (Overseas capped pace-ar): listed elsewhere: finisher 52, pace-pp 61
- **Nitish Rana** (Indian uncapped middle): listed elsewhere: opener 58, top 68 · IPL: 129 matches
- **Himmat Singh** (Indian uncapped middle): listed elsewhere: finisher 53 · IPL: 9 matches
- **Ravi Singh** (Indian uncapped finisher): listed elsewhere: middle 65, keeper 65 · IPL: 1 matches, called 2026 (sold)
- **Robin Minz** (Indian uncapped keeper): listed elsewhere: finisher 47 · IPL: 4 matches
- **Sukhdeep Singh Bajwa** (Indian uncapped pace-mid): listed elsewhere: pace-pp 54, pace-death 45
- **Aman Khan** (Indian uncapped pace-ar): listed elsewhere: middle 51, finisher 45, pace-pp 45, pace-mid 46, pace-death 47 · IPL: 12 matches, called 2026 (sold)
- **Sukhdeep Singh Bajwa** (Indian uncapped pace-ar): listed elsewhere: pace-pp 54, pace-death 45
- **Atit Sheth** (Indian uncapped pace-ar): listed elsewhere: middle 49, pace-pp 53, pace-mid 50, pace-death 49
- **Yudhvir Singh** (Indian uncapped pace-ar): listed elsewhere: pace-pp 47, pace-mid 46, pace-death 48 · IPL: 9 matches
- **Karun Nair** (Indian capped middle): listed elsewhere: opener 54, top 60 · IPL: 86 matches
- **Rahul Tripathi** (Indian capped middle): listed elsewhere: opener 48, top 53, keeper 50 · IPL: 102 matches, called 2026 (sold)
- **Avesh Khan** (Indian capped pace-mid): listed elsewhere: pace-death 58 · IPL: 83 matches

## 3. Team roles whose first choice changed

25 of 67 team roles have a new Plan A.

- CSK-03 Overseas death-over specialist: Dushmantha Chameera (71) → Matheesha Pathirana (66)
- CSK-06 Overseas pace all-rounder: Nathan Smith (51) → Will Sutherland (50)
- MI-02 Overseas pace-bowling finishing all-rounder: Ben Stokes (58) → Dian Forrester (57)
- MI-04 Overseas powerplay specialist pacer: Reece Topley (69) → Fazalhaq Farooqi (68)
- MI-06 Indian death / all-phase pacer: Chetan Sakariya (56) → Sayan Ghosh (55)
- MI-07 Indian middle-order WK-batter: Ravi Singh (65) → Tejasvi Dahiya (65)
- SRH-04 Overseas finishing pace AR: Dian Forrester (57) → Wiaan Mulder (56)
- SRH-06 Indian middle-order batter: Ravi Singh (65) → Nehal Wadhera (62)
- KKR-01 Overseas specialist death-over pacer: Dushmantha Chameera (71) → Fazalhaq Farooqi (70)
- KKR-04 Indian death or all-phase pacer: Chetan Sakariya (56) → Sayan Ghosh (55)
- KKR-07 Indian No. 4–6 middle-order batter: Ashwin Hebbar (63) → Ravi Singh (65)
- RCB-03 Indian left-arm fast bowler: Abhilash Shetty (54) → Chetan Sakariya (54)
- RR-01 Overseas finishing pace all-rounder: Ben Stokes (58) → Dian Forrester (57)
- RR-06 Overseas death / multi-phase pacer: Anrich Nortje (66) → Dushmantha Chameera (71)
- DC-04 Overseas death-over specialist pacer: Anrich Nortje (66) → Matheesha Pathirana (66)
- DC-06 Indian specialist spinner: Jhathavedh Subramanyan (57) → Shivam Shukla (57)
- DC-09 Indian middle-order batter: Ashwin Hebbar (63) → Ravi Singh (65)
- GT-01 Overseas pace-bowling AR / finisher: Dian Forrester (55) → Will Sutherland (51)
- GT-02 Indian specialist finisher: Himmat Singh (55) → Abhinav Manohar (52)
- LSG-01 Indian starting XI middle-order batter: Tejasvi Dahiya (65) → Nehal Wadhera (62)
- LSG-05 Overseas pace-bowling all-rounder: Duan Jansen (52) → Ben Stokes (58)
- PBKS-01 Overseas bowling-first pace all-rounder: Duan Jansen (52) → Ben Stokes (58)
- PBKS-04 Overseas specialist bowler (death pacer preferred): Richard Gleeson (69) → Dushmantha Chameera (71)
- PBKS-05 Indian specialist finisher: Himmat Singh (55) → Abhinav Manohar (52)
- PBKS-07 Indian specialist spinner: Jhathavedh Subramanyan (57) → Shivam Shukla (57)

## 4. Players the owner flagged as undervalued: team lists before → after

- **Will Sutherland**: 15 → 15 team lists (CSK-06 Plan A, MI-02 Plan B, SRH-04 Plan C, RR-01 Plan C, GT-01 Plan A, LSG-05 Plan B, PBKS-01 Plan B)
- **James Coles**: 6 → 6 team lists
- **Tanush Kotian**: 7 → 7 team lists (KKR-08 Plan A, LSG-07 Plan A)
- **Yash Rathod**: 4 → 4 team lists
- **Prashant Veer**: 13 → 13 team lists (CSK-01 Plan C, SRH-03 Plan C, RCB-01 Plan C, RR-03 Plan C)
- **Chris Green**: 2 → 2 team lists
- **Dan Lawrence**: 6 → 6 team lists
- **Wiaan Mulder**: 9 → 9 team lists (MI-02 Plan C, SRH-04 Plan A, RR-01 Plan B)
- **Connor Esterhuizen**: 2 → 2 team lists
- **Manvanth Kumar**: 18 → 18 team lists
- **Vignesh Puthur**: 3 → 3 team lists
- **Rohit Kumar**: 14 → 14 team lists (CSK-05 Plan A, MI-05 Plan A, KKR-05 Plan A, LSG-04 Plan A)
- **Yash Kadam**: 14 → 14 team lists (CSK-01 Plan A, SRH-03 Plan A, KKR-08 Plan B, RCB-01 Plan B, RR-03 Plan B, DC-08 Plan B, LSG-07 Plan B)
- **M Nidheesh**: 7 → 7 team lists
- **Aman Mokhade**: 10 → 10 team lists

## 5. Role corrections

Applied as role exclusions where the owner says "not a preferred" role; the rest are recorded on the benchmark file as assessments.

- **Shimron Hetmyer**: Middle-order power hitter and finisher, not a preferred opener (removed from: opener, top)
- **Pathum Nissanka**: Specialist opener, not a preferred No. 5 (removed from: middle, finisher)
- **Ben Stokes**: Batting-first pace all-rounder, not automatically a proven death-over finisher (removed from: finisher)
- **Rachin Ravindra**: Top-order batting-first spin all-rounder
- **Wanindu Hasaranga**: Bowling-first wrist-spin all-rounder
- **Yash Rathod**: Specialist middle-order batter
- **Praveen Dubey**: Leg-spinner with secondary batting utility
- **Ajay Mandal**: Left-arm orthodox spin all-rounder
- **Vignesh Puthur**: Left-arm wrist-spinner
- **Will Sutherland**: Seam-bowling all-rounder
- **Paul Walter**: Power-hitting batter with left-arm seam utility
- **Rohit Kumar**: Bowling-first pace all-rounder
- **Yudhvir Singh**: Bowling-first pace all-rounder, not a specialist finisher (removed from: finisher)
- **Mohammed Azharuddeen**: Top-order wicketkeeper-batter
- **Abishek Porel**: Top-order wicketkeeper-batter

## 6. IPL pedigree

`ipl-pedigree.json`: 127 of 282 have IPL pedigree (IPL matches, a past auction purchase, or called at the 2026 auction, sold or unsold). Shown on Navigator rows; it is context, not a fit input.
