# CricField Auction Nexus Master Handoff

Text extracted from the owner-supplied 43-page document. Original numbers and wording are retained. Tables retain the source's extracted text alignment.

CRICFIELD / PRODUCT & ENGINEERING


Auction Nexus
Decision intelligence handoff
IPL 2027 | Sets 1–12 research and evolution | Sets 13–39 implementation framework
87 assessed players • 10 franchise think tanks • 282-player canonical pool

Purpose
Transfer the cricketing reasoning, decisions, numerical snapshots, scenario dependencies and implementation
requirements into a durable specification for Claude or Codex. Build the intelligence underneath the existing CricField
experience, not another generic ranking dashboard.

Read this first
    This is a consolidated engineering handoff, not a verbatim export of every message. Earliest Set 1–5 complete
     matrices and some original intermediate revisions were not recoverable. Null means unknown, not zero.
    All auction sales, prices, probabilities and projected squads in this document are hypothetical forecasts unless
     explicitly labelled historical. Do not write them into actual/live state.
    Prior source claims are inherited research notes; exact public evidence and current roster/fitness must be verified
     before production. Several earlier assistant citations could not be independently recovered.
    Six names per franchise per accelerated round is a configurable restrictive scenario, not an announced 2027 AR1
     rule.
    No UI/UX redesign. Reuse existing services, tabs, registry, components and visual identity.

Reading map
Part I: decision evolution, operating rules, historical calibration. Part II: ten franchise handbooks and scenario states.
Part III: all 87 regular lots with forecast snapshots and player reasoning. Part IV: nomination and recall architecture,
remaining supply, integration and tests. Appendices: numerical matrices and original source ledger.
Prepared 12 December 2026 • Research checkpoint 12.9 • Set 13 not yet deliberated

01 | How our thinking evolved
    Checkpoint               Decision / change
                             Player-by-player official list order; preserve original positional preferences, evaluate genuine XII and
    Initial specification    alternative roles, then assess rival competition and price. Published order is not guaranteed live
                             order.
                             Early marquee opportunity vs preserving purse. Stokes/Forrester/Jansen/Nathan Smith sequence
    Set 1–2                  matters; teams may wait and early ARs may go unsold. SRH/DC opening and RR batting, MI Hardik
                             route.
                             Overseas WK/opener alternatives depend on earlier bats; complementary pace pairs replace rigid
    Set 3–4                  independent mandates. CSK hybrid pair budget ₹15–16 Cr, ₹12 Cr single conditional. KKR death
                             priority over PP overlap.
                             OS specialist spin often base/unsold; avoid automatic premium. MI/DC/PBKS demand varies with
    Set 5
                             earlier purchases.
                             Major calibration: last auction showed very few uncapped sales, big winners and cheap/unsold
    Sets 6–8 / 8.9
                             comparables. Talent ≠ bid. Reduce inflated forecasts; retain zero-bid, one-bid, multi-bid states.
                             Indian pace alternatives revise prior FA1 bids. Phase reliability and injury matter; do not force like-for-
    Set 9 / 9.8
                             like substitutions.
                             MI/DC/RCB spin needs differ; existing CSK spin means batting-capable AR is distinct. Plan A–D are full
    Set 10 / 10.8
                             reconstructed routes, not player lists.
                             Historical accelerated audit; six-request stress test; provisional shortlists generated then explicitly
    10.9–10.10
                             deferred until completing Sets 11–12 and detailed later scouting.
                             Overseas AR role scarcity vs remaining OS slots. Buying now saves nomination requests; selective
    Set 11 / 11.8
                             market, many unsold.
                             Fitness and phase evidence dominate capped pace. Compare fresh specialists and earlier recalls. 87
    Set 12 / 12.8
                             regular players assessed.
                             Post-regular route/state manager; department priority, franchise-specific recall proximity; compare
    12.9 and latest spec
                             eligible earlier unsold and fresh nominations; alternate role matrix; no premature final six names.


User corrections that must survive
      Shahrukh at ₹9 Cr after poor form is unjustified. Ben Stokes cannot be ranked only by a thin T20 sample; evaluate
       talent across formats and actual readiness. Ashwin Hebbar is a strong finishing candidate; Sukhdeep Singh Bajwa
       primarily a bowler.
      Preserve role and set-order differences: Vihaan ahead of Shikhar due to nomination context; Porel/Azhar in Set 8
       vs Juyal/Desai Set 15 vs Raheja Set 22. Early DC may buy Indian opener; LSG can act as price increaser.
      Never transfer all losing-bid money to the next player. Compare the entire acquisition portfolio and remaining
       alternative supply.

02 | Operating rules and data discipline
Canonical data
282 players, 39 sets; 208 Indian and 74 overseas per the 3 December register. 66 maximum vacancies, 25 maximum
overseas vacancies in the working baseline. Use auction serial as primary join key; normalize names and categories
without deleting official data. Official schedule expected 16 December 2026 in Goa; planned regular window through
lot 87 subject to timing. Never hardcode live presentation order.

Evidence and role integrity
   Use CricInsights scouting biographies where available, source-level match logs and official profiles; validate
    trial/net-bowling, sister-franchise, coach and management links rather than inferring bids. Separate verified facts,
    reported claims, projected roles, hypotheses and missing evidence.
   Recent T20 form should use defined last 5/10, 90-day, season and longer windows; cross-format evidence helps
    talent judgment but does not prove IPL phase readiness. No fabricated rates for missing samples.
   Role categories: opener, No.3, MO, finisher, WK, pace PP/middle/death, left-arm pace, wrist-spin, off-spin, left-arm
    spin, pace AR, spin AR. Counts cited by user: 32/25/36/40/14/39/19/26/8/11/3/15/6; spin AR count not recorded;
    categories overlap.
   Evidence audits: 17 no-data, 10 batting-position pending, 29 pace-phase pending, 2 identity/type decisions, 73
    unrated and 92 small-sample cases in earlier user audit. Other rankings artifact counts (189 ranked, 93 unranked)
    use a different definition; do not conflate.
   Candidate scorecards marked HOLD must not be automatically promoted to verified. Preserve provenance and
    reconcile registry discrepancies. Do not mark unverified player roles as factual.

Decision and budget rules
   P0 essential structural requirement; P1 high priority; P2 backup/rotation; P3 development/opportunity. Aim for
    ≥60% essential-department coverage and ≥50% of covered departments via genuine first choices; configurable,
    never justification for overpaying.
   70/30, 80/20, 90/10 primary/secondary spend allocations; Plan A–D route philosophies independent of player
    preference tiers. Example spin AR budget ladders ₹4/2/.5/.3 Cr are examples, not universal rules. Shared marquee
    budget and separate buy-now priority.
   Evaluate whether starter, rotation, or developmental acquisition actually covers the required contribution.
    Optimise XI/XII and marginal improvement, not rank or purse exhaustion.
   Dynamic maximum = current available purse minus minimum feasible cost of still-essential recruitment. Separate
    legal/financial feasibility, competitive recoverability, worthwhile valuation. Respect minimum squad size, max 25
    and overseas limits. If actual hammer exceeds recommendation, accept confirmed outcome and re-solve. No
    inventing cheap alternatives.

Original scoring ideas versus final direction
Earlier FFI and pressure/fit indices were possible inputs, not a replacement for tactical judgment. Original FFI sketch:
gap 30%, role form 25%, XI fit 15%, pressure 15%, venue/matchup 10%, value 5%. User later explicitly rejected another
arbitrary universal weighted formula. Reuse existing data and services; implement cricketing decision logic and
explainability.

03 | Historical calibration and acceleration
Historical discussion audit (IPL 2026 mini-auction, 16 December 2025). The figures below are inherited reconstructed
event counts, not independently certified in this document; reconcile against official register and timestamped live
event log before production ingestion.
 Phase                               Fresh                Regular recall           Later recall           Calls             Sales
 Regular                             70                   0                        0                      70                25
 AR1                                 66                   0                        0                      66                23
 AR2                                 13                   18                       12                     43                18
 AR3                                 7                    5                        5                      17                10
 Additional call                     0                    0                        1                      1                 1
 Total                               156                  23                       18                     197               77
Reported 369 final listed (original 350), 156 distinct called, 77 sold, 79 final unsold, 213 never presented. 86 of 299 later
players called (28.8%); 45 initial regular unsold, 18 distinct recalled, 8 sold on recall. 19 total recall acquisitions (~24.7%
of 77). Earlier later sets 11–22: 53/101 ever called, 46 in AR1; deeper sets 23–42: 33/198 ever called, 20 in AR1. Use as a
prior, not a fixed multiplier. Exact counts need independent replay.

What the market taught us
 Historical example                                           Implementation consequence
 Set 6: 0/6 initial sales                                     Do not force Indian batting sales.
 Set 7: 3/10, ₹22.9 Cr (Auqib 8.4, Veer 14.2, other .3)       One or two scouting convictions drive the set.
 Set 8: 3/6, ₹19.8 Cr (Kartik 14.2, Mukul 2.6, Dahiya         Comparable keepers can go unsold; Salil 1.5 and Ravi .95 were later, not same
 3)                                                           regular set.
 Set 9: 4/7, ₹3.1 Cr                                          Ashok .9, Tyagi .3, Naman 1, Sushant .9; others unsold.
 Set 10: 3/7, all .3 Cr                                       Punja, Solanki, Puthur; Shukla/Kartikeya unsold.
 Rahul Chahar: unsold then ₹5.2 Cr                            Need and competition change during recalls.
 Livingstone ₹13 Cr; Holder ₹7 Cr; Mustafizur ₹9.2 Cr         Acceleration can be premium, not only depth.
                                                              Repeated unsold status does not mean permanently rejected. Extra final call is
 Prithvi Shaw and Kyle Jamieson repeated calls
                                                              possible, not guaranteed.


Procedure to simulate
2026 AR2 reported allowance 4–6 names/team, consolidated 43 names; AR1 exact quota not verified and 66 fresh calls
exceed a six-per-team ceiling. For 2027, use six as a stress-test maximum across all categories, not per set/capped class.
AR1 fresh lots 88–282 only under planned rules; later rounds combine unpresented and unsold, including earlier lots.
Grouping/order may follow original sets loosely; skip whole sets. A single request may suffice; non-requesting teams
can bid if eligible. No guaranteed extra final round.

04 | Franchise baseline and reference states
 Team        Opening ₹Cr        Slots/OS           Post 10 ₹Cr     Post 12 ₹Cr        % left        Slots/OS
 CSK         28.05              6/2                9.80            9.80               35%           3/1
 DC          39.50              9/4                25.90           23.90              61%           5/3
 GT          8.75               3/2                7.25            7.25               83%           2/2
 KKR         41.65              8/3                25.15           24.40              59%           4/2
 LSG         47.45              7/3                37.70           35.20              74%           3/1
 MI          30.25              9/2                19.00           16.00              53%           5/0
 PBKS        18.60              6/2                12.10           12.10              65%           4/1
 RCB         14.15              5/1                7.15            5.65               40%           1/0
 RR          27.05              6/3                19.30           18.05              67%           2/1
 SRH         40.15              7/3                27.65           27.65              69%           4/1
Opening total ₹295.60 Cr; 66 slots / 25 OS. Reference after Set 10 ₹191.00 Cr. After Set 12 ₹180.00 Cr; 33 vacancies / up
to 12 OS, 33 hypothetical purchases, 54 regular unsold. OS vacancies are maximum; Indian-only positions = total minus
OS capacity, not compulsory nationality allocation.
 Team         Reference acquisitions through Set 12
 CSK          Chahar, Pathirana, Khilan
 DC           Avesh, Porel, Yeswanth, Meredith
 GT           Lomror
 KKR          Boult, Tushar, Dahiya, Kuldeep Sen
 LSG          Dhull, Rana, Nortje, Tom Curran
 MI           Stokes, Chadha, Raju, Johnson
 PBKS         Hasaranga, Akash Deep
 RCB          Naman, Veer, Markande, Chaudhary
 RR           Hetmyer, Limbani, Prasad, Sutherland
 SRH          Hope, Springer, Ravi
Balanced AL2: Chaudhary RCB 1.50, Curran LSG 2.50, Sutherland RR 1.25. Selective FA2: Kuldeep Sen KKR .75, Meredith
DC 2, Johnson MI 3. Earlier 27 purchases are only team aggregate spend in recovered branch; do not invent individual
hammer prices. Alternative earlier checkpoint 10.10 used Paul PBKS 1.75, Curran LSG 3.25, Sutherland GT 2.25 and
same FA2 (₹178 Cr), superseded by this reference. No transactions committed.

Roster and purse corrections
MI was briefly changed to ₹32.60 Cr using earlier retention release, then reverted to ₹30.25 Cr on latest auction
overview. PBKS earlier 7/3 scenario conflicts with displayed 6/2; use 6/2 until official updates. Reported Jansen
withdrawal/retirement and any refund unconfirmed; recheck. Dec 9 trade reportedly Shedge → GT, Gurnoor Brar →
PBKS: reduce GT finisher urgency and PBKS domestic pace urgency, increase PBKS batting depth need. Verify before
using changed purse. CSK retains Noor, Akeal, Rahul Chahar, Gopal; KKR Solanki; DC Axar/Vipraj/Zeeshan/Tripurana;
RCB Vicky/Kanishk. Distinguish official from scenario.

05 | Franchise handbook: CSK and DC
CSK — Hybrid complementary construction
Chepauk: control and wickets with complementary pace, reliable death and batting at seven. Core Ruturaj, Samson,
Mhatre, Kartik, Brevis, Dube, Overton, Noor, Kamboj; add Indian spin AR, Indian PP and OS death as needed.
Sarfaraz/Urvil and domestic pacers cover alternatives. Retained specialist spin means another spinner is optional.
 Route         Construction / trigger
               Chahar + Pathirana; batting-capable Indian spin AR (Veer/Khilan). ₹15–16 Cr pair normal aggressive protection, ~₹12 Cr
 A
               one conditional.
 B             Boult + Avesh; switch nationality of PP/death.
 C             Tushar + Nortje; or one premium and value domestic complement.
 D             If premium misses/overspend, preserve XI, Indian pace and AR recovery; reduce depth, not essential coverage.
Early AR only if pace reserves safe: Stokes low preference, Jansen conditional, no automatic
Mitchell/Karun/Rachin/Hasaranga. Hooda recall for batting utility only. Set 7 secure spin AR rather than assume
Hegde/Kotian later. Chahar PP only, Avesh death, Tushar multi-phase, Pathirana/Nortje risk. Actual bid must compare
pair totals and future supply.
Reference XII: Ruturaj, Samson, Mhatre, Brevis, Kartik, Dube, Khilan, Overton, Noor, Chahar, Kamboj, Pathirana (4 OS).
Khilan readiness unresolved. Requests 5/6: Indian spin AR 2 (Emanjot/Shubhang/Ankolekar/Swapnil); complementary
pace 2 (Yudhvir/Shelar/Simarjeet/Sakariya); flexible AR 1 (Ambrish/Aman Khan/Forde). Recall Money/Mavi/Abhilash,
Manvanth/Jansen, Vikalp only if fit. If pace pair missed: 4 pace + 2 AR.

DC — Bowling-first rebuilding
Scenario departures Starc/Kuldeep. Core Rahul, Pant, Rizvi, Miller, Stubbs, Axar, Vipraj, Mukesh, Ngidi; backups
Jamieson, Auqib, Tripurana, Madhav, Ashutosh, Shaw, Zeeshan. Original nine slots: two openers, two death fast, one
OS all-phase fast, two spinners, Indian spin AR, Indian MO; these overlap, not nine mandatory separate buys.
 Route         Construction / trigger
 A             Indian opener + premium Indian/OS complementary bowling; protect Miller/Stubbs/Ngidi.
 B             If domestic opener missed, overseas Hope/Nissanka/Mendis + Indian bowling; adjust XII.
 C             Indian pace and OS attacking spin; distribute role coverage.
 D             Value-based reconstruction through later death specialists/recall; preserve essential bowling funds.
DC may wait for Indian opening in Sets 6–8 rather than spend early. If opener costs ₹10 Cr, ₹29.5 remains from opening
purse. Ghazanfar/Hasaranga conditional. Porel acquisition opens nationality flexibility. Meredith not a guaranteed
death solution. Reference XII: Rahul, Porel, Pant, Rizvi, Miller, Stubbs, Axar, Vipraj, Avesh, Mukesh, Ngidi, Meredith (4
OS). Requests 6/6: OS pace 2 (Baartman/Farooqi/Coetzee/Chameera), Indian pace 2 (Shelar/Safvan/Sayan/Simarjeet),
spin AR 1 (Karan/Kounain/Kotian), top order 1 (Vihaan/Juyal/Raheja/Mokhade). Recall Baker/Joseph/Beardman,
Money/Abhilash/Mavi, Parakh/Azhar; Hooda role-limited.

06 | Franchise handbook: GT and KKR
GT — Selective core protection
Gill, Sudharsan, Buttler, Sundar/Sindhu, Kushagra/Phillips/Banton, Tewatia/Rawat, Holder, Rashid, Prasidh/Harshal,
Rabada, Siraj/Ashok/Arshad. Spin bench Jayant/Kishore/Suthar. Three slots; OS finisher or Holder alternative, Indian
finisher and young batting. Shedge trade reduces finishing urgency. Only buy clear marginal upgrade.
 Route         Construction / trigger
 A             Retain core, upgrade finishing / bowling AR if genuine improvement.
 B             Indian finishing + overseas bowling AR.
 C             Young Indian top-order and flexible batting; preserve Holder.
 D             Fill only essential vacancies; never spend simply because funds remain.
Reference XII valid OS: Buttler, Holder, Rashid, Rabada. Indian positions Gill, Sudharsan, Sundar, Shedge/Lomror,
Tewatia, Prasidh, Siraj, Harshal/other Indian; Phillips rotates rather than fifth OS. Requests 4/6: OS AR 2
(Forde/Sams/Foulkes/Wellalage), Indian batting 2 (Hebbar/Vihaan/Manohar/Salman). Recall Bracewell/Coles/Paul,
Pukhraj/Shahrukh/Vikalp. One final vacancy may justify fewer than six requests. Sutherland value but not automatic
Holder upgrade.

KKR — Indian MO and premium complementary pace
Allen/Seifert opener; Green 1/3/4, Raghuvanshi 2/3/4, Rinku 5, Powell/Green, Ramandeep 7, Anukul 8, Harshit 9, Tyagi
10, Varun 11, Narine flexible; Saurabh Dubey/Vaibhav impact/rotation; Solanki retained. Eden Gardens wicket-taking
and batting depth. Leadership preference when role appropriate.
 Route         Construction / trigger
 A             Premium death specialist + Indian MO; Boult/Avesh early bids conditional, death ahead of redundant PP.
 B             OS death and domestic pace; preserve Green/Narine/keeper opener.
 C             Complementary multiple specialists (Tushar + overseas strike) and flexible batting.
 D             Domestic pace and batting; preserve retained core, avoid generic OS AR.
Reference XII: Allen/Seifert, Raghuvanshi, Green, Dahiya, Rinku, Ramandeep, Narine, Anukul, Harshit, Tushar, Boult,
Varun. Requests 5/6: OS pace 2 (Baartman/Coetzee/Farooqi), domestic specialist 1 (Shelar/Sayan/Simarjeet), MO 1
(Hebbar/Rathod/Manohar), AR 1 (Sanvir/Aman Khan/Karan). Recall Baker/Beardman/Joseph; Money/Umran/Mavi;
Wadhera/Himmat/Pukhraj; Manvanth. If early pace missed, 4–5 pace requests; if MO missed, reallocate. Kuldeep Sen
insurance not certain starter.

07 | Franchise handbook: LSG and MI
LSG — Indian batting first, high optionality
Marsh, Inglis/Markram, Badoni, Pooran, open MO position, Sam Curran, Shahbaz, Kuldeep/Digvesh, Prince/Arshin,
Mohsin/Akash, Mayank/Arjun; backups Mukul/Akshat/Samad. Seven slots, three OS. Needs Indian MO/opener/spin AR,
OS and Indian pace AR, OS pace, flexible MO. Avoid compounding injury risks. Can raise prices when genuine Indian
starter remains.
 Route         Construction / trigger
 A             Two Indian batting starters + reliable OS pace; Indian AR complement.
 B             One premium Indian batter and flexible overseas batting.
 C             Concentrate spend on selected starting roles; adjust AR nationality.
 D             Value-based batting/pace reconstruction; retain purse if preferred targets fail.
Reference XII: Marsh, Dhull, Rana, Pooran, Badoni, Sam Curran, Shahbaz, Kuldeep, Prince, Mohsin, Nortje, Mayank;
Tom Curran alternative, not fifth OS. ₹35.2 Cr/3 vacancies: highest late-market flexibility. Requests 6/6: Indian pace AR
2 (Mangesh/Sanvir/Yudhvir/Ambrish), Indian spin AR 2 (Karan/Emanjot/Kotian/Shubhang), OS specialist 2
(Baartman/Coetzee/Muzarabani/O’Rourke). Recall Manvanth/Krish/Vikalp, Baker/Joseph/Beardman; if batting missed
divert 2–3 requests to opening/MO.

MI — Replace combined Hardik contribution
Rohit, de Kock/Rickelton, SKY, Tilak, Rutherford, Jacks, Naman, Santner, Arshdeep, Bumrah, Ashwani, Shardul, Raghu
Sharma, Bawa, Bosch. Hardik traded for Arshdeep in scenario. Nine vacancies, two OS. Lead Indian wrist-spin,
additional off-spin, Indian pace AR, PP/death depth, domestic opener/WK; OS attacking spinner and pace alternatives.
 Route         Construction / trigger
 A             Distributed Hardik replacement: OS finishing AR + Indian attacking spinner.
 B             Indian pace AR (Manvanth etc.) + OS specialist spin.
 C             Indian WK-opener unlocks overseas flexibility; switch nationality of bowling/AR.
 D             Bumrah–Arshdeep core, Bawa/Bosch and value complementary domestic recruitment.
Stokes/Springer interest high conditional; Hasaranga/Ghazanfar pathway reduces OS pace AR capacity. If OS spinner
purchased, Indian AR becomes urgent. Reference XII: Rohit, de Kock, SKY, Tilak, Rutherford, Stokes, Naman, Santner,
Chadha, Bumrah, Arshdeep, Raju; Johnson rotates. Four OS in reference, zero OS squad vacancies. Requests 6/6 all
Indian: pace AR 2 (Mangesh/Ambrish/Sanvir/Sairaj), WK 1 (Raheja/Juyal/Harvik/Minz), off-spin AR 1
(Karan/Shokeen/Rawat/Kotian), wrist-spin 1 (Puthur/Karthik B Nair/Jhathavedh), pace 1 (Shelar/Safvan/Harsh). Recall
Manvanth/Krish, Joon/Azhar, Hooda, Badal/Shukla/Satvik, Money/Mavi/Abhilash. If Stokes or Johnson missed, 2 OS + 4
domestic requests.

08 | Franchise handbook: PBKS and RCB
PBKS — One major bowling investment
Prabhsimran, Priyansh, Shreyas, Connolly/Stoinis, Shashank, Hardik, open role, Omarzai, Vyshak, Bartlett, Y Thakur;
Chahal impact, Dwarshuis, Vishnu Vinod, Musheer, Harnoor, Brar. Latest working 6 slots/2 OS, earlier 7/3 scenario not
official. Jansen status/refund must be verified. Shedge out/Gurnoor in shifts domestic requirements.
 Route         Construction / trigger
 A             One premium bowling upgrade + complementary AR.
 B             Distribute Indian/OS seam; avoid duplicate marquee purchase.
 C             Strengthen spin or bowling AR instead of premium pace.
 D             Preserve retained batting and affordable Indian depth.
Reference XII: Prabhsimran, Priyansh, Shreyas, Stoinis/Connolly, Shashank, Hardik, Omarzai, Hasaranga, Gurnoor, Akash
Deep, Bartlett, Chahal. Requests 5/6: OS bowling 2 (Farooqi/Baartman/Forde/Maphaka), Indian finisher 1
(Hebbar/Manohar/Minz/Sairaj), opener 1 (Harvik/Mokhade/Taide/Juyal), domestic bowling/AR 1
(Mangesh/Safvan/Nishad). Recall Paul/Baker/Joseph, Shahrukh, Parakh/Azhar, Manvanth/Badal/Shukla. If OS cap
exhausted, domestic-only; compare Johnson at 10 Cr vs cheaper later pace + Indian depth.

RCB — Selective, exact-fit recruitment
Salt, Kohli, Devdutt/Venkatesh, Patidar, Tim David, Jitesh, Krunal, Rasikh, Hazlewood, Bhuvi, Duffy, Suyash impact; Cox,
Shepherd, Thushara, Yash Dayal, Kanishk, Vicky, Abhinandan. Five slots, one OS. Indian spin AR, left-arm pace, wrist-
spin, Indian No.3/4, OS batting AR Bethell alternative.
 Route         Construction / trigger
 A             Protect established core + Indian bowling depth.
 B             Affordable spin and left-arm pace; OS batting AR only genuine fit.
 C             Developmental replacements; maintain retained XI.
 D             Minimal exact-fit recruitment, preserve purse.
Reference XII retained; Naman, Veer, Markande and Chaudhary are rotation/alternate combinations. Only one
domestic vacancy remains. Requests 3/6: Indian No.3/4 two (Vihaan/Malewar/Himateja/Rathod), flexible batter one
(Hebbar/Mokhade/Salman). Recall Saharan/Vikalp, Pukhraj/Himmat. If Naman/Veer/Chaudhary missed, 2 pace + 2 spin
AR + 2 batting/OS AR as eligible; Naman/Abhilash/Unadkat recall hierarchy for LA pace, Khilan/Veer spin AR. Avoid
bidding on overlapping OS seam.

09 | Franchise handbook: RR and SRH
RR — Early overseas opportunity, targeted depth
Jaiswal, Sooryavanshi, Jurel, Parag, Ferreira/Lhuan de Pretorius, Jadeja, Shanaka, Shami, Bishnoi/Siddharth/Punja,
Archer/Burger, Sandeep/Brijesh; Shubham Dubey, Sushant Mishra, Aman Rao Perela. Six slots, three OS. OS pace AR
finisher, MO batter, pacer; Indian WK MO, PP pace and Jadeja backup.
 Route         Construction / trigger
 A             OS finishing power + Indian PP pace.
 B             Indian pace AR + OS MO batter.
 C             Affordable specialists; adjust Shanaka/Ferreira/Archer rotation.
 D             Protect young batting core and essential backups.
Reference XII: Jaiswal, Sooryavanshi, Jurel, Parag, Hetmyer, Jadeja, Sutherland, Shami, Bishnoi, Archer, Sandeep,
Ferreira (4 OS); rotate rather than add fifth. Requests 5/6 for two vacancies: OS pace 2
(Coetzee/Baartman/Muzarabani/Maphaka), Indian spin AR 2 (Emanjot/Shubhang/Ankolekar/Kartik Yadav), flexible
Indian depth 1 (Minz/Harvansh/Rathore). Recall Baker/Joseph/Beardman, Vikalp role-limited, Joon. If Sutherland
missed, Forde/Sams become priority. Protect Archer availability, avoid multiple fragile pace acquisitions. Curran shock
example ₹19.3 Cr available minus ₹8 Cr reserve = ₹11.3 current-route budget screen, not cap.

SRH — Early batting or deliberate late premium recovery
Abhishek, new OS opener, Ishan, Klaasen, Nitish, Aniket/Salil, Indian finishing AR, Cummins, Harsh Dubey/Shivang,
Natarajan/Sakib, Ellis/Malinga, Khaleel/Praful impact. Carse/Smaran/Fuletra bench. Seven slots, three OS. Need
opener, finishing pace AR and MO backup, Indian opener/AR/spin/MO. Pukhraj can be better value than Shahrukh;
reported Ravi/Karan trials need verify.
 Route         Construction / trigger
 A             OS opener + Indian finishing resource; OS pace balance.
 B             Indian opener + OS finishing AR.
 C             OS opener + OS finishing AR, sacrifice Ellis/Malinga for Indian seam. Ishan opening alternate.
 D             Concentrated batting investment and affordable complementary bowling.
Reference XII: Abhishek, Hope, Ishan, Klaasen, Nitish, Ravi, Springer, Cummins, Harsh Dubey, Natarajan, Khaleel, Praful.
Four OS, Ellis/Malinga rotate. Requests 6/6: Indian pace AR 2 (Mangesh/Sanvir/Aman Khan/Yudhvir), Indian batting 2
(Hebbar/Himateja/Mokhade/Rathod), spin AR 1 (Karan/Kounain/Maxwell/Mayank), flexible upgrade 1 (Forde/Mokoena
or Indian). Recall Manvanth/Krish, Pukhraj/Saharan/Shahrukh, Hooda, Bracewell/Coles. If Hope missed, opening
scarcity makes recall Nissanka/Mendis critical; if Springer missed, Curran/Sutherland or later seam AR. No automatic
premium pace with deep retained attack.

10 | Set 01 — BA1 · Capped batters
RR/SRH/DC primary early batting rivalry; LSG/KKR conditional. User's earlier OS opener preference: Hope > Nissanka >
Stokes > Mendis > JFM > Rachin > Connor > Gous > Sineth (contextual preference, not all exact openers). Avoid
spending bowling reserves. First Jacobs ledger proposal preserved in appendix.
 Lot     Player                                              Base L        Sold           Central Cr        Normal Cr              Recall*
 1       Bevon Jacobs                                        200           20%            2                 —                      —
 2       Daryl Mitchell                                      200           13%            2                 —                      —
 3       Jake Fraser-McGurk                                  200           25%            3                 —                      —
 4       Karun Nair                                          75            38%            0.75              —                      —
 5       Pathum Nissanka                                     75            46%            3.5               —                      —
 6       Shimron Hetmyer                                     200           80%            5.75              —                      —
 7       Sineth Jayawardena                                  75            2%             0.75              —                      —
Latest recovered forecast as of checkpoint 12.9; central conditional on sale. *Recall interest/request proxy conditional on unsold, not confirmed
nomination. Missing values left blank. Normal bands from earlier checkpoints may predate revised central estimates.
01 Bevon Jacobs | Middle order (4–5) — Original proposal SRH > DC > RR > LSG; ₹2–3.5 Cr, stretch 4 only with
multiple bidders. Not automatically an opener; 202* List A is talent signal, not IPL readiness. Later central ₹2 Cr.
02 Daryl Mitchell | Middle order (4–5) — RR opportunistic middle-order option; established batting but a ₹2 Cr
reserve and overseas slot overlap limit serious demand. CSK not a priority.
03 Jake Fraser-McGurk | Opener — SRH/DC opening contingency; explosive PP upside versus consistency risk. Avoid
overpaying if Indian opening route remains feasible.
04 Karun Nair | No. 3 / top order — Experienced Indian top-order insurance, Karun preferred over Tripathi in user's
earlier positional ordering; not CSK's structural need.
05 Pathum Nissanka | Opener — SRH and conditional DC opening route. Nissanka vs Hope/Mendis and Indian
openers; don't spend bowling purse just because available early.
06 Shimron Hetmyer | Finisher (6–7) — RR primary overseas middle-order/finishing possibility; strong early
opportunism, SRH/DC conditional. If bought, reduces later similar OS batting demand.
07 Sineth Jayawardena | No. 3 / top order — Developmental overseas top order, limited evidence, difficult to justify
scarce slot at reserve; no forced bid.

11 | Set 02 — AL1 · Capped all-rounders
Nomination position matters: early Forrester/Nathan may be skipped as teams wait for Stokes or Springer. Jansen
conditional. CSK Jansen 25%, Springer 15%, Stokes 8% initial; MI Stokes 60%, Hasaranga 45%, Springer 40%; RR Stokes
40%, Springer 55%; SRH Stokes 45%, Springer 35%. Initial 7/15 sales forecast for sets1–2. Later revised Stokes 77%/7.5,
Springer 69%/2.25, Jansen 41%/1.25.
 Lot     Player                                              Base L        Sold           Central Cr        Normal Cr              Recall*
 8       Ben Stokes                                          200           77%            7.5               —                      —
 9       Deepak Hooda                                        75            35%            0.75              —                      —
 10      Dian Forrester                                      75            23%            0.75              —                      —
 11      Duan Jansen                                         100           41%            1.25              —                      —
 12      Nathan Smith                                        100           20%            1                 —                      —
 13      Rachin Ravindra                                     200           35%            2.4               —                      —
 14      Shamar Springer                                     75            69%            2.25              —                      —
 15      Wanindu Hasaranga                                   200           54%            4                 —                      —
Latest recovered forecast as of checkpoint 12.9; central conditional on sale. *Recall interest/request proxy conditional on unsold, not confirmed
nomination. Missing values left blank. Normal bands from earlier checkpoints may predate revised central estimates.
08 Ben Stokes | Pace all-rounder — MI strongest initial case (Hardik contribution), SRH/RR conditional; CSK low
interest. Lack of recent professional T20 and bowling certainty must not be masked by star value. User: demand
depends on early nominations.
09 Deepak Hooda | Middle order (4–5) — Indian middle-order plus off-spin utility, not a specialist spin AR; CSK cheap
recall only if appropriate.
10 Dian Forrester | Pace all-rounder — Finishing seam AR; early nomination can go unsold while teams wait for
Stokes/Springer. Re-evaluate if alternatives fail.
11 Duan Jansen | Pace all-rounder — Left-arm pace AR; nomination-position dependent; CSK conditional, PBKS
bowling depth. Not equivalent to pure finisher.
12 Nathan Smith | Pace all-rounder — New-ball seam AR; 1–2 early AR nominations may be skipped while teams
wait for Stokes. Later recovery conditional.
13 Rachin Ravindra | Spin all-rounder — Opening spin AR; potential structure switch, not a universal fit. CSK low
priority despite familiarity; evaluate team-specific balance.
14 Shamar Springer | Pace all-rounder — High-upside pace AR; RR/MI/SRH and others conditional. Later
Curran/Sutherland reduce scarcity, not like-for-like replacements.
15 Wanindu Hasaranga | Spin all-rounder — MI/DC/PBKS conditional attacking spin route; injury and availability
important. Do not assume full season or batting replacement.

12 | Set 03 — WK1 · Capped wicketkeeper set
Hope/Mendis demand is contingent on BA1. Keep role distinction for Tripathi. DC Indian opener later may be preferred;
SRH can switch to Indian opener + overseas finishing AR. Do not assign all keepers an equivalent top-order role.
 Lot     Player                                              Base L        Sold           Central Cr        Normal Cr              Recall*
 16      Connor Esterhuizen                                  75            50%            1                 —                      —
 17      Kusal Mendis                                        100           53%            1.5               —                      —
 18      Rahul Tripathi                                      75            55%            1                 —                      —
 19      Shai Hope                                           200           64%            5.5               —                      —
Latest recovered forecast as of checkpoint 12.9; central conditional on sale. *Recall interest/request proxy conditional on unsold, not confirmed
nomination. Missing values left blank. Normal bands from earlier checkpoints may predate revised central estimates.
16 Connor Esterhuizen | Wicketkeeper-batter — Overseas WK batting; evaluate exact position and evidence rather
than using WK tag alone.
17 Kusal Mendis | Wicketkeeper-batter — Overseas WK-opener alternative; if Indian opener acquired, reduce
DC/SRH need. User's preferred overseas opener hierarchy places Hope and Nissanka ahead.
18 Rahul Tripathi | No. 3 / top order — Indian top-order batter in tactical register despite official WK set; Karun
earlier preference. Avoid automatic keeper classification.
19 Shai Hope | Wicketkeeper-batter — Strong overseas opening/WK target; SRH/DC if opening unresolved; direct
competition with Nissanka and Mendis. Scarce later fresh OS openers.

13 | Set 04 — FA1 · Capped fast bowlers
CSK pair scenarios Chahar–Pathirana, Boult–Avesh, Tushar–Nortje. Evaluate both orderings and pair portfolio caps, not
independent bids. DC bowling first; KKR death > overlapping PP; RR Shami/Archer rotation; RCB left-arm conditional.
FA2 and Set9 revise some bids, but no equivalent reliable death substitute.
 Lot     Player                                              Base L        Sold           Central Cr        Normal Cr              Recall*
 20      Akash Deep                                          100           60%            2.5               —                      —
 21      Anrich Nortje                                       200           49%            3                 —                      —
 22      Avesh Khan                                          200           90%            9                 —                      —
 23      Deepak Chahar                                       200           80%            5.5               —                      —
 24      Jaydev Unadkat                                      100           60%            1.5               —                      —
 25      Matheesha Pathirana                                 200           86%            11                —                      —
 26      Trent Boult                                         200           86%            7.75              —                      —
 27      Tushar Deshpande                                    100           82%            4.75              —                      —
Latest recovered forecast as of checkpoint 12.9; central conditional on sale. *Recall interest/request proxy conditional on unsold, not confirmed
nomination. Missing values left blank. Normal bands from earlier checkpoints may predate revised central estimates.
20 Akash Deep | Powerplay pace — Indian new-ball/middle pace; compare Limbani/Raju/Money and health.
RR/CSK/PBKS conditional; later supply reduces urgency.
21 Anrich Nortje | Middle-over pace — Overseas middle/death pace; injury uncertainty; alternate CSK pair with
Tushar. Not automatic Pathirana equivalent.
22 Avesh Khan | Death pace — Indian death pace scarcity: DC, KKR, PBKS, CSK. A premium can be justified if exact
role; protect complementary pace budget.
23 Deepak Chahar | Powerplay pace — Powerplay specialist, not death solution. CSK high preference, RR conditional.
Chahar+Pathirana is one route, not mandate.
24 Jaydev Unadkat | Powerplay pace — Experienced Indian left-arm pace; RCB relevant but Naman/Abhilash
alternatives. Could be cheap recall rather than forced premium.
25 Matheesha Pathirana | Death pace — Specialist death; injury risk. CSK/DC/KKR/PBKS/LSG depend on actual XII. If
acquired, rivals reroute to Avesh/Tushar or later death supply.
26 Trent Boult | Powerplay pace — Left-arm powerplay; KKR/DC/CSK depending on complementary partner. KKR
already has Vaibhav; death priority can trump Boult.
27 Tushar Deshpande | Powerplay pace — Indian middle/death and PP utility; pairs with Nortje as alternative.
DC/KKR/PBKS/CSK competition. Do not force same type after role solved.

14 | Set 05 — SP1 · Capped spinners
User correction: overseas specialist spinner rarely commands huge money by default. Repriced Ghazanfar
5.5→3.75→3.25; Theekshana 2.5→1.75→1.5; Mujeeb 2.75→2; Arab .75. Indian spin supply lowers urgency. Original
sold 78/12/65/45; post10 65/8/48/25. No complete revised matrix recovered.
 Lot     Player                                              Base L        Sold           Central Cr        Normal Cr              Recall*
 28      Allah Mohammad Ghazanfar                            150           65%            3.25              3–5                    —
 29      Arab Gul                                            75            8%             0.75              .75–1                  —
 30      Maheesh Theekshana                                  100           48%            1.5               2–3.5                  —
 31      Mujeeb Ur Rahman                                    200           25%            2                 2–3                    —
Latest recovered forecast as of checkpoint 12.9; central conditional on sale. *Recall interest/request proxy conditional on unsold, not confirmed
nomination. Missing values left blank. Normal bands from earlier checkpoints may predate revised central estimates.
28 Allah Mohammad Ghazanfar | Off-spin — MI/DC strongest conditional OS attacking spin; PBKS alternate.
Domestic USP1 supply reduces premium; high exceptional price is not default.
29 Arab Gul | Wrist-spin — Young wrist-spin, thin evidence, unlikely overseas slot commitment. Base/unsold
realistic.
30 Maheesh Theekshana | Off-spin — Off-spin matchup resource; MI/PBKS/DC conditional. Typical OS specialist spin
market may remain base to modest price.
31 Mujeeb Ur Rahman | Off-spin — Mystery/off-spin; ₹2 Cr reserve and competition from Theekshana/Ghazanfar.
Many teams skip entirely.

15 | Set 06 — UBA1 · Indian uncapped batters
Checkpoint 8.9 historical calibration. Original sale probabilities 65,88,93,55,85,72,70,95; revised much lower.
LSG/KKR/DC high genuine starting batting need, GT/SRH conditional. The user prefers Sahil > Uday > Yash in one earlier
opener ordering; do not confuse role preference with auction price. Many can be unsold.
 Lot     Player                                              Base L        Sold           Central Cr        Normal Cr              Recall*
 32      Himmat Singh                                        30            25%            0.5               .3–1                   25%
 33      Mahipal Lomror                                      40            45%            1.5               .4–3                   45%
 34      Nitish Rana                                         50            65%            3.5               .5–6                   55%
 35      Pukhraj Mann                                        30            40%            0.75              .3–2                   40%
 36      Sahil Parakh                                        30            48%            1.5               .3–4                   45%
 37      Shahrukh Khan                                       30            32%            0.75              .3–2.5                 35%
 38      Uday Saharan                                        30            32%            0.5               .3–1.5                 25%
 39      Yash Dhull                                          30            65%            3                 .3–6                   60%
Latest recovered forecast as of checkpoint 12.9; central conditional on sale. *Recall interest/request proxy conditional on unsold, not confirmed
nomination. Missing values left blank. Normal bands from earlier checkpoints may predate revised central estimates.
32 Himmat Singh | Finisher (6–7) — Flexible finisher/MO; selective low-cost, not every interested team bids.
33 Mahipal Lomror | Finisher (6–7) — GT/LSG/KKR/SRH flexible batting; not automatically expensive due to
familiarity.
34 Nitish Rana | No. 3 / top order — KKR/LSG high MO interest; strong competition only if both retain starting gaps.
Leadership/experience can matter.
35 Pukhraj Mann | Middle order (4–5) — SRH potential value above Shahrukh; evaluate batting position and small
sample.
36 Sahil Parakh | Opener — DC/LSG Indian opener/top-order opportunity; nomination timing and later Juyal/Desai
competition.
37 Shahrukh Khan | Finisher (6–7) — User flags unjustified ₹9 Cr valuation after poor form; reset to merit and
genuine demand; GT/SRH conditional.
38 Uday Saharan | No. 3 / top order — Developmental top order; cross-format talent, no automatic immediate T20
starter.
39 Yash Dhull | No. 3 / top order — DC/LSG/SRH demand overlaps; if early batting filled, later bidders disappear.
Compare Parakh and later openers.

16 | Set 07 — UAL1 · Indian uncapped all-rounders
Original sale probabilities 75,45,60,80,88,90,30,70; later adjusted downward. Veer/Khilan spin AR distinct from
specialist spinner. Manvanth may unlock MI nationality route. Bajwa primary bowler correction; Hemanth/Vikalp
batting-led. Historical Veer premium not guarantee.
 Lot     Player                                              Base L        Sold           Central Cr        Normal Cr              Recall*
 40      Khilan Patel                                        30            55%            1.25              .3–3                   45%
 41      Krish Bhagat                                        30            20%            0.3               .3–.75                 30%
 42      M Hemanth Reddy                                     30            32%            0.5               .3–1.5                 35%
 43      Manvanth Kumar                                      30            58%            1.5               .3–3.5                 55%
 44      Nehal Wadhera                                       30            65%            3                 .3–6                   50%
 45      Prashant Veer                                       30            75%            4.5               .3–7                   60%
 46      Sukhdeep Singh Bajwa                                30            13%            0.3               .3–.6                  20%
 47      Vikalp Tiwari                                       30            45%            1                 .3–2.5                 35%
Latest recovered forecast as of checkpoint 12.9; central conditional on sale. *Recall interest/request proxy conditional on unsold, not confirmed
nomination. Missing values left blank. Normal bands from earlier checkpoints may predate revised central estimates.
40 Khilan Patel | Spin all-rounder — CSK Indian batting-capable spin AR P0; RCB/RR alternatives. Young prospect may
not close starter gap.
41 Krish Bhagat | Pace all-rounder — Domestic seam AR thin evidence; MI/PBKS conditional and no forced bid.
42 M Hemanth Reddy | No. 3 / top order — Top-order batter more than generic AR; SRH/LSG/DC if opening route.
Bowling utility needs evidence.
43 Manvanth Kumar | Pace all-rounder — Indian pace AR unlocks MI overseas spin; LSG/SRH/PBKS competing, if
bowling/finishing actually fits.
44 Nehal Wadhera | Middle order (4–5) — Indian MO, KKR/LSG/GT/SRH; official AR entry not proof of dependable
bowling.
45 Prashant Veer | Spin all-rounder — Scarce Indian spin AR; CSK/RCB/RR/LSG and MI. 2026 ₹14.2 Cr precedent is
upside not automatic forecast.
46 Sukhdeep Singh Bajwa | Pace all-rounder — Primarily bowler per user; correct AR inflation. PBKS/MI low
conditional interest.
47 Vikalp Tiwari | No. 3 / top order — Top order plus trial spin AR; GT/DC/LSG conditional. Don't substitute for full
four-over spin AR without proof.

17 | Set 08 — UWK1 · Indian uncapped
wicketkeeper set
Original sale probabilities 88,35,75,95,65,75,93,12; 8.9 lowered. Kartik Sharma vs Dahiya vs Ravi vs Salil show different
demand and sequence. Azhar unsold IPL2025 verified in prior discussion, not confirmed 2026 nomination. Later keepers
depress bids; purchase eliminates same-role demand.
 Lot     Player                                              Base L        Sold           Central Cr        Normal Cr              Recall*
 48      Abishek Porel                                       40            72%            3.5               .4–6                   65%
 49      Bipin Saurabh                                       30            18%            0.3               .3–.8                  25%
 50      Mohammed Azharuddeen                                30            45%            1                 .3–3                   50%
 51      Ravi Singh                                          30            78%            4.5               .3–7                   70%
 52      SDNV Prasad                                         30            35%            0.5               .3–1.5                 45%
 53      Siddharth Joon                                      30            45%            1.5               .3–4                   40%
 54      Tejasvi Dahiya                                      30            70%            3.75              .3–6                   60%
 55      Yash Dalal                                          30            5%             0.3               .3                     5%
Latest recovered forecast as of checkpoint 12.9; central conditional on sale. *Recall interest/request proxy conditional on unsold, not confirmed
nomination. Missing values left blank. Normal bands from earlier checkpoints may predate revised central estimates.
48 Abishek Porel | Wicketkeeper-batter — Indian WK-opener unlocks overseas flexibility for DC/MI/LSG; actual
starter need drives price.
49 Bipin Saurabh | Wicketkeeper-batter — Top-order WK depth; SRH/LSG conditional. Many later keepers reduce
premium.
50 Mohammed Azharuddeen | Wicketkeeper-batter — Indian WK-opener; historical unsold possible despite quality.
SRH/LSG/DC compare upcoming Juyal/Desai.
51 Ravi Singh | Wicketkeeper-batter — Finishing WK/MO; SRH/RR/KKR/LSG potential, prior auction ₹95L not
automatic valuation.
52 SDNV Prasad | Wicketkeeper-batter — Finishing WK; RR/SRH value, not equal to every competing middle-order
keeper.
53 Siddharth Joon | Wicketkeeper-batter — Developmental WK; MI/DC candidate if specific batting slot. Thin
evidence; avoid overrating.
54 Tejasvi Dahiya | Wicketkeeper-batter — MO/finishing WK; KKR/LSG/RR/SRH, prior 2026 ₹3Cr. Timing and other
keeper purchases drive market.
55 Yash Dalal | Wicketkeeper-batter — Limited evidence and weak demonstrated need; high unsold probability.

18 | Set 09 — UFA1 · Indian uncapped pace
9.8: expected 3–5 initial sales, ₹4–9 Cr ordinary. Caps: Abhilash RCB1.5/CSK1.25; Izhar MI.6/RCB.5; Money
CSK2.5/DC/KKR2; Naman RCB3/CSK/RR2.5; Onkar SRH1/MI.75; Pratyush MI1/KKR.75; Limbani CSK3/RR/DC2.5; Raju
DC4/CSK/KKR3.5. Sample numbers and phase conflicts require verify.
 Lot     Player                                              Base L        Sold           Central Cr        Normal Cr              Recall*
 56      Abhilash Shetty                                     30            45%            0.65              .3–1.25                45%
 57      Mohammed Izhar                                      30            25%            0.3               .3–.6                  30%
 58      Money Grewal                                        30            60%            1.25              .3–2.5                 55%
 59      Naman Tiwari                                        30            65%            1.5               .3–3                   60%
 60      Onkar Tarmale                                       30            35%            0.4               .3–.8                  40%
 61      Pratyush Kumar                                      30            30%            0.3               .3–.75                 35%
 62      Raj Limbani                                         30            65%            1.5               .3–3                   60%
 63      Satyanarayana Raju                                  30            75%            2.5               .3–4                   70%
Latest recovered forecast as of checkpoint 12.9; central conditional on sale. *Recall interest/request proxy conditional on unsold, not confirmed
nomination. Missing values left blank. Normal bands from earlier checkpoints may predate revised central estimates.
56 Abhilash Shetty | Powerplay pace — Indian left-arm PP, RCB/RR/CSK if gap. Prior Maharaja evidence mixed; verify
current sample.
57 Mohammed Izhar | Powerplay pace — MI prior familiarity, left-arm pace; thin data, value depth only.
58 Money Grewal | Powerplay pace — CSK/DC/KKR PP prospect, DPL evidence and net link need verification; death
role projected.
59 Naman Tiwari | Powerplay pace — RCB left-arm priority; CSK/RR/DC conditional. Youth evidence, verify phase
record.
60 Onkar Tarmale | Powerplay pace — SRH trial/familiarity possible; MI conditional, price likely low. Verify source-
level match sample.
61 Pratyush Kumar | Middle-over pace — Jharkhand pace; MI/KKR conditional; external SMAT wicket aggregate
conflicts with registry. No assumed death proof.
62 Raj Limbani | Powerplay pace — CSK/RR/DC PP option, U19 pedigree and SMAT; compare Money and Chahar.
63 Satyanarayana Raju | Death pace — DC/CSK/KKR/MI pace demand; 41 wicket aggregate provisional. Verify death
role and fitness, MI history.

19 | Set 10 — USP1 · Indian uncapped spin
10.1: MI/DC/RCB main structural demand; expected 2–5 sales, ₹2–6 Cr ordinary. Badal developmental vs starter
matters; DC buying Yeswanth reduces Chadha/Markande demand. CSK already has specialist spin. Historical 3/7 all
base; Markande recall risk/upside. Normal cap leads MI Badal2, DC Yeswanth3, DC Gurdeep.6, MI Chadha3.5, MI
Kartikeya1.25, DC Markande2.5, RCB Satvik.75, MI Shukla2.
 Lot     Player                                              Base L        Sold           Central Cr        Normal Cr              Recall*
 64      Badal Rawat                                         30            48%            0.75              .3–1.5                 45%
 65      Bailapudi Yeswanth                                  30            60%            1.1               .3–2                   60%
 66      Gurdeep Singh Sodhi                                 30            18%            0.3               .3–.6                  20%
 67      Kartik Chadha                                       30            65%            1.25              .3–2.5                 65%
 68      Kumar Kartikeya                                     30            38%            0.5               .3–1                   45%
 69      Mayank Markande                                     30            58%            1                 .3–2                   65%
 70      Satvik Deswal                                       30            28%            0.3               .3–.6                  30%
 71      Shivam Shukla                                       30            47%            0.65              .3–1.5                 50%
Latest recovered forecast as of checkpoint 12.9; central conditional on sale. *Recall interest/request proxy conditional on unsold, not confirmed
nomination. Missing values left blank. Normal bands from earlier checkpoints may predate revised central estimates.
64 Badal Rawat | Wrist-spin — Rare young left-arm wrist spin; MI/RCB/DC. Developmental vs starter acquisition
changes later demand.
65 Bailapudi Yeswanth | Wrist-spin — Andhra leg-spin, economy 6.36; reported DC/RR/PBKS trials and net bowling
need reverify. DC/MI specific starting need.
66 Gurdeep Singh Sodhi | Wrist-spin — Two provisional innings only; Delhi/Vidarbha background; low-cost
speculative candidate.
67 Kartik Chadha | Wrist-spin — Punjab wicket-taking leg-spinner; 14 in 10 regional games reported; CSK intern
connection not necessity. MI/DC/RCB premium conditional.
68 Kumar Kartikeya | Left-arm orthodox — Multiple left-arm variations, not just orthodox. MI/SRH buyback
possibility; retained SLA depth restricts demand; unsold last year.
69 Mayank Markande | Wrist-spin — 40 IPL appearances; only 3 recent innings, poor economy. Experienced DC/RCB
alternative, MI release caution. Recall upside if youth targets fail.
70 Satvik Deswal | Wrist-spin — Left-arm wrist-spin; RCB prior purchase ₹30L, release caution. Badal outcome
matters.
71 Shivam Shukla | Wrist-spin — Senior mystery/leg-spin, KKR/SRH prior links; MI/DC potential immediate value.
Unsold last year, still plausible.

20 | Set 11 — AL2 · Capped overseas all-rounders
11.1: expect 2–4 sales ₹4–9 Cr. RCB one OS slot, Coles/Chaudhary/Lawrence/Bracewell compete; if Coles bought
remaining OS demand zero. GT/RR/LSG Sutherland/Curran/Paul. CSK/KKR usually skip; MI/SRH if Stokes/Springer
missed. Buy now saves future nomination request only if role actually solved.
 Lot     Player                                              Base L        Sold           Central Cr        Normal Cr              Recall*
 72      Dan Lawrence                                        200           18%            2                 2–2.5                  25%
 73      James Coles                                         75            38%            0.95              .75–1.5                45%
 74      Keemo Paul                                          150           30%            1.5               1.5–2                  35%
 75      Michael Bracewell                                   200           45%            2.5               2–3                    50%
 76      Nikhil Chaudhary                                    100           45%            1.5               1–2.5                  50%
 77      Tom Curran                                          200           50%            2.75              2–3.5                  55%
 78      Wiaan Mulder                                        200           20%            2                 2–2.5                  30%
 79      Will Sutherland                                     75            55%            1.25              .75–2                  60%
Latest recovered forecast as of checkpoint 12.9; central conditional on sale. *Recall interest/request proxy conditional on unsold, not confirmed
nomination. Missing values left blank. Normal bands from earlier checkpoints may predate revised central estimates.
72 Dan Lawrence | Spin all-rounder — RCB/RR batting-first AR, off-spin utility. ₹2Cr reserve vs Coles/Chaudhary;
narrow demand, CSK/MI overlap.
73 James Coles | Spin all-rounder — 22, batting-first SLA; reported SEC/MI Emirates links and SA20 performance, not
established finisher. RCB/SRH/MI conditional.
74 Keemo Paul | Pace all-rounder — Bowling-first seam AR; PBKS/RR/LSG. Economy 9.72, SR 129; ₹1.5Cr vs cheaper
Sutherland.
75 Michael Bracewell | Spin all-rounder — Left-hand finishing + off-spin; SR 190.21 but economy 10.29, not a
specialist. GT/PBKS/SRH/RCB conditional. Age 36.
76 Nikhil Chaudhary | Spin all-rounder — Australian overseas slot, Indian domestic familiarity; right-arm wrist-spin
and MO batting. RCB specific Bethell alternative, LSG conditional. Not identical handedness.
77 Tom Curran | Pace all-rounder — Lower-order seam hitting, 25 wickets and SR161; LSG/RR/MI/SRH. Death
reliability not established. Compare with Sutherland, Forde, Sams.
78 Wiaan Mulder | Pace all-rounder — Cross-format seam AR/MO stability, not pure finisher. TSK/JSK/Durban/SRH
links reported. ₹2Cr hurdle.
79 Will Sutherland | Pace all-rounder — Affordable bowling-first AR, GT/RR/LSG/PBKS/MI; 75L reserve. Chennai BBL
appearance was a pre-auction evidence trigger, verify result/availability.

21 | Set 12 — FA2 · Capped fast bowlers
12.1: 3–5 sales ₹5–11 Cr ordinary. Johnson highest upside; Baker strongest registry numbers. LSG medical risk and sister
link, DC/MI/PBKS left-arm demand, KKR death alternative. RCB eliminated OS in balanced branch. FA2 no proven
Pathirana equivalent. Do not assume medical clearance. Final lot Umran may be skipped in favour of younger
prospects.
 Lot     Player                                              Base L        Sold           Central Cr        Normal Cr              Recall*
 80      Kuldeep Sen                                         75            40%            0.75              .75–1.25               35%
 81      Mahli Beardman                                      200           40%            2                 2–3                    40%
 82      Riley Meredith                                      150           60%            2.25              1.5–3                  55%
 83      Shamar Joseph                                       75            44%            0.85              .75–2                  45%
 84      Shivam Mavi                                         75            45%            0.75              .75–1.25               45%
 85      Sonny Baker                                         200           55%            2.5               2–3.5                  55%
 86      Spencer Johnson                                     200           70%            3.5               2–5                    65%
 87      Umran Malik                                         75            38%            0.75              .75–1.5                35%
Latest recovered forecast as of checkpoint 12.9; central conditional on sale. *Recall interest/request proxy conditional on unsold, not confirmed
nomination. Missing values left blank. Normal bands from earlier checkpoints may predate revised central estimates.
80 Kuldeep Sen | Middle-over pace — Indian express pace insurance, no usable recent sample; reported
injury/SMAT omission. KKR/DC/RR conditional fitness; base-price recall.
81 Mahli Beardman | Middle-over pace — Young Australian pace prospect, ODI debut six wickets reported,
injury/stress fracture concerns. LSG/DC/RR conditional; not death specialist.
82 Riley Meredith | Powerplay pace — Experienced PP/strike bowler; 33 in 23 recent sample.
DC/LSG/KKR/PBKS/RR/MI, not automatically death solution.
83 Shamar Joseph | Middle-over pace — 75L high-upside strike pace; recent groin issue reported. RR/LSG/PBKS/DC,
risk if existing injury-sensitive attack.
84 Shivam Mavi | Powerplay pace — Indian new-ball swing, two recent innings only. CSK/RR/DC if PP missed;
compare cheaper youth.
85 Sonny Baker | Powerplay pace — 27 wickets/11 sample, Hampshire and Manchester connection reported;
LSG/DC/KKR. New-ball evidence not death proof.
86 Spencer Johnson | Powerplay pace — Left-arm multi-phase potential; MI/DC/PBKS main demand; back stress
fracture recovery reported. Boult/Arshdeep overlap and OS limits reduce buyers.
87 Umran Malik | Middle-over pace — Indian express pace, one recent inning and reported thumb injury.
KKR/LSG/DC only conditional insurance; not guaranteed starter.

22 | Regular window — scenario branches
These examples are alternative outcomes, not simultaneous acquisitions. State must branch across all franchises.
Earlier sets lack complete joint scenarios; reconstruct from data, do not represent isolated cases as exhaustive
simulations.
 Window / scenario          Hypothetical transactions (₹Cr)                               Consequence
                                                                                          Others unsold; primary pace covered
 Set 9 normal               Money CSK 1.5; Naman RCB 1.75; Onkar SRH .3; Raju DC 2.5
                                                                                          selectively.
                            Abhilash RR 1; Money KKR 5.5; Naman RCB 2.5; Pratyush MI      Major budget shock and downstream
 Set 9 premium
                            .5; Limbani CSK 4; Raju DC 8                                  lower bids.
 Set 9 quiet                Izhar MI .3; Naman RCB .75; Limbani RR .3                     Five unsold; later pace options remain.
 Set 10 quiet               Badal RCB .3; Yeswanth DC .5; Chadha MI .75                   3 primary needs solved; most unsold.
                            Yeswanth DC 3.5; Chadha MI 5.5; Markande RCB 1.5; Shukla
 Set 10 premium                                                                           Reduce AL2/FA2 flexibility.
                            SRH .75
                                                                                          MI developmental plus senior cover only if
 Set 10 youth               Badal MI 5; Yeswanth DC 2; Chadha RCB 3.5; Shukla MI 1
                                                                                          valid.
 Set 10 suppressed          Chadha MI .6; Satvik RCB .3                                   Prior spin buys reduce demand.
 Set 11 balanced            Chaudhary RCB 1.5; Curran LSG 2.5; Sutherland RR 1.25         Chosen reference. Others unsold.
 Set 11 quiet               Sutherland GT .75                                             Seven unsold.
 Set 11 premium             Coles RCB 2; Paul PBKS 1.5; Curran LSG 7; Sutherland RR 4     LSG/RR re-solve FA2 budgets.
 Set 11 spin route          Bracewell GT 3.5; Chaudhary RCB 2.5; Sutherland PBKS 1.5      GT switches to finishing + spin.
 Set 12 selective           Kuldeep KKR .75; Meredith DC 2; Johnson MI 3                  Chosen reference. 5 unsold.
 Set 12 premium             Beardman RR 4.5; Baker LSG 6; Johnson DC 8; Mavi PBKS 1.25    ₹19.75 Cr; RR/LSG OS full.
 Set 12 fitness quiet       Meredith PBKS 1.5; Mavi CSK .75                               Six unsold.
 Set 12 value               Kuldeep DC .75; Joseph RR .75; Baker MI 2; Umran KKR .75      Johnson possible later recall.
If a listed example exceeds a future corrected cap, treat as stress scenario and re-solve or reject on actual legal
constraints. These scenarios assume availability, not medical clearance.

23 | Probability ledger: original vs revised
Team order in every matrix: CSK, DC, GT, KKR, LSG, MI, PBKS, RCB, RR, SRH. Each number is percentage, not calibrated
model output. Original snapshots are immutable; revisions append. Unknown values must not be manufactured.

FA1 original → latest recovered
 Lot        CSK           DC             GT        KKR         LSG        MI          PBKS         RCB        RR         SRH
 20         30/28         18/22          0/3       8/10        8/10       20/25       12/14        3/5        25/28      2/3
 21         12/10         38/25          0/0       30/25       35/30      10/8        25/27        0/0        12/15      8/8
 22         55/65         80/75          0/0       75/76       15/12      30/25       60/60        5/5        20/15      3/3
 23         80/62         20/15          0/0       20/10       15/12      15/12       22/18        3/3        55/42      3/3
 24         20/25         15/20          3/5       5/5         0/3        3/5         15/20        45/35      20/25      15/20
 25         75/65         65/60          0/0       35/40       50/40      5/3         60/50        0/0        10/8       3/3
 26         55/55         65/55          0/0       80/80       35/25      12/6        55/45        0/0        18/15      5/3
 27         50/52         55/58          3/3       40/55       25/25      30/35       40/55        5/5        25/30      8/10
Cell = original bid % / latest recovered bid %.


UBA1 original → 8.9
 Lot        CSK           DC             GT        KKR         LSG        MI          PBKS         RCB        RR         SRH
 32         5/1           12/3           25/8      20/8        25/12      15/3        20/7         5/2        8/2        25/12
 33         20/8          12/4           60/30     35/16       60/28      20/5        12/4         18/7       10/3       45/22
 34         3/1           20/8           30/10     70/48       75/45      10/3        5/2          25/8       5/2        15/5
 35         3/2           15/5           30/14     22/10       35/15      10/4        15/8         5/2        8/3        25/28
 36         3/1           60/30          35/12     15/5        65/25      35/15       20/7         3/1        5/2        45/12
 37         15/5          8/2            35/15     30/8        30/8       12/3        25/10        15/3       5/2        50/17
 38         3/1           25/8           45/18     20/5        35/10      20/7        30/12        12/3       12/3       20/7
 39         3/1           75/42          40/15     35/10       80/44      30/10       20/5         18/4       5/2        65/32
Cell = original bid % / latest recovered bid %.


UAL1 original → 9.8
 Lot        CSK           DC             GT        KKR         LSG        MI          PBKS         RCB        RR         SRH
 40         60/35         15/7           10/3      12/5        30/15      40/20       15/5         60/30      50/24      25/10
 41         10/3          20/7           5/2       10/3        22/8       40/10       35/12        8/2        10/3       12/4
 42         3/1           35/12          25/7      12/3        40/15      18/6        12/4         5/1        5/1        55/23
 43         12/6          35/15          12/5      15/5        55/35      65/38       40/18        12/5       35/15      60/38
 44         5/2           25/10          40/18     65/40       70/42      20/8        25/12        15/6       8/3        55/26
 45         75/55         22/10          8/4       15/6        45/32      45/30       15/8         65/40      55/32      40/28
 46         5/1           15/4           3/1       8/2         20/6       25/7        35/7         5/1        8/2        15/4
 47         12/4          40/18          55/28     18/7        45/20      50/26       35/13        10/3       15/6       25/12
Cell = original bid % / latest recovered bid %.


UWK1 original → 8.9
 Lot        CSK           DC             GT        KKR         LSG        MI          PBKS         RCB        RR         SRH
 48         4/2           65/50          18/8      20/10       65/45      55/35       10/4         3/1        3/2        35/18
 49         2/1           15/5           8/2       5/2         25/10      18/6        15/5         3/1        5/1        35/12
 50         3/1           35/15          10/3      10/4        50/25      25/10       10/3         3/1        8/4        60/32
 51         12/5          20/8           40/20     60/33       60/35      30/15       20/8         10/3       65/38      80/55
 52         8/3           12/5           35/15     25/9        22/8       15/5        20/7         5/2        45/22      55/25
 53         10/4          50/25          35/14     15/5        45/18      60/30       30/10        8/3        15/5       30/10
 54         10/3          25/10          35/16     75/48       65/38      30/15       20/8         10/3       55/29      60/33
 55         1/0           3/1            3/1       2/0         3/1        5/1         3/1          2/0        4/1        8/3
Cell = original bid % / latest recovered bid %.

24 | Probability ledger: spin and domestic pace

SP1 original interest / original bid
 Lot     CSK         DC       GT         KKR        LSG        MI          PBKS         RCB        RR         SRH
 28      8/2         70/40    0/0        20/8       5/2        90/55       65/28        0/0        15/5       30/10
 29      0/0         15/5     0/0        8/2        5/1        20/7        8/2          0/0        5/1        10/3
 30      20/5        60/30    0/0        10/3       8/2        75/40       75/35        0/0        25/8       15/5
 31      5/1         45/20    0/0        10/3       5/1        60/22       50/12        0/0        25/5       15/5
Only known current revisions: Ghazanfar MI 55→60→52, DC 40→45→38; Theekshana MI 40→28, DC 30→23; Mujeeb
MI 22→15; Hasaranga original MI45 DC30 PBKS20; latest MI35 DC20 PBKS16 (earlier), full revised vectors missing. Do
not fill other cells with invented values.

Set 9 — interest / bid (checkpoint 9.8)
 Lot     CSK         DC       GT         KKR        LSG        MI          PBKS         RCB        RR         SRH
 56      50/18       25/7     5/0        12/3       12/2       20/5        20/5         75/30      40/12      15/3
 57      15/4        20/5     5/0        10/2       10/2       45/13       20/5         35/10      15/3       15/4
 58      80/35       65/25    12/2       65/25      35/12      35/10       35/12        15/3       35/10      30/8
 59      65/25       55/20    10/2       20/6       40/12      40/12       30/8         85/42      65/25      20/5
 60      20/5        30/8     8/1        30/8       25/6       40/12       20/5         10/2       15/4       55/20
 61      15/4        35/10    10/2       40/12      20/5       45/12       20/5         10/2       15/4       15/4
 62      85/40       60/22    15/3       45/16      30/10      40/12       25/8         15/4       70/30      20/5
 63      85/38       85/38    30/5       80/35      50/18      65/25       55/20        25/8       45/15      65/23


Set 10 — interest / bid (checkpoint 10.1)
 Lot     CSK         DC       GT         KKR        LSG        MI          PBKS         RCB        RR         SRH
 64      10/2        55/20    8/1        25/6       12/2       70/30       20/5         65/24      20/4       30/8
 65      8/1         85/40    5/0        18/3       15/3       75/35       40/12        65/25      25/5       45/12
 66      5/1         30/8     5/0        12/2       10/1       25/7        20/4         22/5       10/1       15/3
 67      35/10       75/32    10/2       30/8       15/3       85/42       45/15        75/35      20/5       25/6
 68      8/1         35/10    5/0        18/3       20/4       60/24       25/7         35/10      15/2       45/18
 69      10/2        75/35    5/0        15/3       12/2       60/22       35/10        65/28      15/3       50/15
 70      8/1         25/6     5/0        15/3       10/1       35/10       15/3         50/18      20/4       25/5
 71      10/2        60/22    5/0        45/12      15/3       70/30       30/8         60/25      15/3       55/20


Set 9–12 conditional events
Chahar CSK 80→70→62; RR55→50→42. Akash CSK30→35→28, RR25→35→28; Unadkat RCB45→50→35; Tushar
CSK50→60→52, DC55→65→58; Avesh DC80→75, KKR75→80→76. Manvanth MI65→42→38; Krish MI40→12→10;
Bajwa PBKS35→9→7. Set11 Stokes MI60→52→50, Springer MI40→30→27, LSG25→20→18, SRH35→30→28,
RR55→50, Jansen PBKS30→18→15. Set12 Boult MI12→8→6 DC65→60→55; Nortje DC38→30→25 LSG35→30; Akash
PBKS12→15→14.

25 | Probability ledger: final regular sets
Set 11 — interest / bid (checkpoint 11.1)
 Lot       CSK          DC           GT          KKR          LSG          MI             PBKS         RCB        RR         SRH
 72        10/2         12/2         20/3        8/1          25/4         15/2           8/1          50/12      30/6       25/5
 73        18/4         18/4         35/8        15/3         30/7         50/12          20/4         65/24      35/10      65/20
 74        15/3         35/8         35/8        25/5         45/15        30/7           65/22        10/1       55/18      35/8
 75        15/3         25/5         70/25       20/3         45/12        30/6           55/18        55/18      45/12      60/20
 76        15/3         25/5         55/15       20/4         65/22        45/10          40/10        80/35      45/12      45/10
 77        25/5         40/10        60/18       30/6         80/35        70/25          55/18        15/2       75/30      65/25
 78        35/7         20/4         30/5        15/2         45/10        35/7           25/4         20/3       45/12      40/8
 79        30/7         40/10        80/35       25/5         70/25        60/20          60/20        12/2       80/32      60/20


Set 12 — interest / bid (checkpoint 12.1)
 Lot       CSK          DC           GT          KKR          LSG          MI             PBKS         RCB        RR         SRH
 80        30/9         35/10        5/1         45/12        30/8         25/6           35/9         10/2       40/10      15/4
 81        25/5         50/12        8/1         40/9         60/14        35/8           45/10        5/0        50/11      20/4
 82        30/8         75/24        8/1         65/20        70/22        55/14          65/18        5/0        65/20      25/6
 83        25/6         50/13        10/2        40/10        55/14        35/8           50/12        5/0        60/14      20/4
 84        45/11        45/12        5/1         30/9         40/10        40/10          40/10        10/2       35/8       30/8
 85        35/8         70/20        8/1         60/18        80/23        55/14          50/13        5/0        55/16      25/7
 86        65/20        85/32        10/2        70/22        75/24        85/28          80/25        5/0        70/23      35/9
 87        30/8         40/10        10/2        40/10        45/12        35/8           30/8         5/1        30/8       25/6


Zero / one / multiple bidder distributions
Lots 64–71: 52/34/14; 40/39/21; 82/15/3; 35/40/25; 62/32/6; 42/41/17; 72/25/3; 53/36/11
Lots 72–79: 82/14/4; 62/27/11; 70/22/8; 55/32/13; 55/31/14; 50/31/19; 80/16/4; 45/34/21
Lots 80–87: 60/24/16; 60/25/15; 40/25/35; 56/25/19; 55/30/15; 45/25/30; 30/20/50; 62/23/15
Validate consistency when ingesting: sum of each state distribution =100; conditional sold =1−P(zero) if valid bid
necessarily sells; max team bid ≤ sold ≤ min(100,sum bids). Some inherited matrices may violate upper bounds or
conflict with later revisions; flag and recalibrate, never silently normalize historical snapshots. Expected sale count is
sum of marginals; weighted central price is only a proxy, not simulated expected hammer. Actual joint dependence
required.

26 | Remaining supply: fresh vs earlier recall
Candidate pools are preliminary screens, not final rankings or nominations. Fresh eligible AR1 = lots 88–282; recall
candidates eligible in subsequent mixed rounds only. Names below are alternatives; role fit, actual status, evidence and
price must be checked. Sold players are removed per branch.
 Department                 Fresh candidates (examples)                                 Earlier unsold candidates if eligible
 Indian opener              Vihaan, Taide, Mokhade, Ankit, Kunnummal, Shikhar           Parakh, Dhull, Azhar, Hemanth
                            Himateja, B. Sachin, Malewar, Anmolpreet, Rathod,           Saharan, Karun, Rana, Wadhera, Pukhraj, Himmat,
 Indian No.3/MO
                            Hebbar, Salman, Chandela                                    Vikalp
                            Hebbar, Manohar, Minz, Sairaj, Juyal, Harvik, Raheja,       Shahrukh, Ravi, Dahiya, Prasad, Joon, Porel, Azhar,
 Indian finisher / WK
                            Rathore, Pangalia                                           Bipin
 OS opener/WK               Andries Gous (scarce)                                       Hope, Nissanka, Mendis, JFM, Rachin
                                                                                        Lawrence, Coles, Chaudhary, Mulder, Jacobs, Mitchell,
 OS batting AR/MO           Jason Smith, Paul Walter, Roston Chase
                                                                                        Hetmyer
                            Forde, Sams, Wiese, Foulkes, Eathan Bosch, Jordan           Stokes, Springer, Forrester, Jansen, Nathan Smith, Paul,
 OS seam AR
                            Thompson, Mokoena                                           Curran, Sutherland
 OS spin AR                 Wellalage, Nabi, Chris Green                                Bracewell, Hasaranga, Rachin, Coles
                            Mangesh, Sanvir, Yudhvir, Aman Khan, Ambrish, Mohit
 Indian pace AR                                                                         Manvanth, Krish; Bajwa bowling-first
                            Ulva, Sairaj
                            Karan, Kounain, Kotian, Shokeen, Mayank Rawat,
 Indian off-spin AR                                                                     Hooda (batting utility, not proven full AR)
                            Maxwell
                            Emanjot, Shubhang, Kartik Yadav, Ankolekar, Swapnil,
 Indian SLA AR                                                                          Veer, Khilan, Vikalp (role-limited)
                            Harsh Tyagi
                                                                                        Chadha, Yeswanth, Markande, Badal, Shukla, Satvik,
 Indian wrist-spin          Jhathavedh, Karthik B Nair, Vishal Nishad, Rathee, Puthur
                                                                                        Gurdeep
 Indian LA pace             Safvan, Harsh Raj, Sakariya, Kuldip Yadav                   Naman, Abhilash, Unadkat, Izhar
 Indian PP pace             Simarjeet, Kaverappa, Ishant, KM Asif                       Chahar, Money, Limbani, Mavi
 Indian death pace          Shelar, Sayan, Divansh, Vijay; proof scarce                 Avesh, Tushar, Raju; Pratyush phase unverified
 OS PP / strike             Muzarabani, O’Rourke, Milne, Coetzee                        Boult, Meredith, Baker, Beardman, Joseph
 OS LA pace                 Farooqi, Madushanka, Maphaka, Topley                        Johnson, Boult, Jansen (AR)
 OS death pace              Baartman, Farooqi, Chameera                                 Pathirana, Nortje; not every strike bowler equivalent
 OS specialist spin         Very limited fresh specialist options; AR route             Ghazanfar, Theekshana, Mujeeb, Arab Gul
Reported 41 additions (32 Indians) after franchise requests are positive initial scouting signals, not proof of later
nomination. Examples: Malewar S27, Maxwell S28, Ankolekar/Sairaj S32, Harsh Tanna S36, Nishad S17, Jason
Smith/Wellalage S25, Mokoena S18, Gleeson S30; verify actual additions list.

27 | Nomination optimiser and recall proximity
Department-first, branch-specific allocation
 Team          Requests /6        Department allocation in reference
 CSK           5                  Spin AR 2, domestic pace 2, flexible AR 1
 DC            6                  OS pace 2, Indian pace 2, spin AR 1, top order 1
 GT            4                  OS AR 2, domestic batting 2
 KKR           5                  OS pace 2, Indian pace 1, MO 1, utility AR 1
 LSG           6                  Indian pace AR 2, spin AR 2, OS pace 2
 MI            6                  Pace AR 2, WK 1, off-spin AR 1, wrist-spin 1, specialist pace 1
 PBKS          5                  OS bowling 2, finisher 1, opener 1, bowling/AR 1
 RCB           3                  Indian No.3/4 2, flexible batting 1
 RR            5                  OS pace 2, spin AR 2, Indian depth 1
 SRH           6                  Indian pace AR 2, batting 2, spin AR 1, flexible 1
52 planned requests, 8 unused. Illustrative 40% duplicate-request share ≈31 unique names (15.9% of 195), not
guaranteed. Earlier stress test 57 requests→29 unique (14.9%), 166 unrequested, 12 sets skipped; discarded as final
shortlist until all 39 sets assessed. Common hypothetical demand Hebbar/Karan/Shelar/Baartman four requests each,
Vihaan/Emanjot/Mangesh/Sanvir/Coetzee three. This is evidence of possible scarcity, not fixed rankings.

Recall proximity classes
 Class         Meaning
 R1            Original preferred first-choice player remains unsold.
 R2            Exact tactical requirement, different player.
 R3            Adjacent contribution, minor deployment adjustment.
 R4            Different role/nationality requiring reconstructed viable XII.
 R5            Emergency cover at affordable cost after stronger routes fail.
Recall-first preference only when comparable or better value, eligibility, medical availability and waiting risk permit.
Rank independently for each team × scenario × department × round. Include base/expected price, request probability,
nomination probability, conditional sale, remaining fresh alternatives, evidence and route activation. AR1 fresh-only:
earlier recall strength may justify passing now but cannot be inserted illegally. Later rounds compare all eligible unsold
and unpresented players. R1 is not an unconditional first choice if role already solved or price changed.

28 | Alternative role and combination matrix
Required classifications
Preserve official entry role, demonstrated primary and secondary roles, projected/trial roles, franchise-specific
intended position and phase, and evidence confidence. A player can cover multiple roles but not deliver incompatible
simultaneous contributions. Do not treat utility bowling as guaranteed 4 overs.
    Gap                      Direct or adjacent option               Reconstructed route
    OS opener                Nissanka; Mendis WK-opener              Indian opener + OS middle-order AR or pace
                                                                     Specialist spinner + stronger Indian batting, validate
    Indian spin AR           Emanjot / Shubhang
                                                                     batting depth
    OS death                 Baartman; Farooqi conditional phase     Indian death specialist + OS AR
    Indian finisher          Hebbar / Manohar                        OS finisher + Indian specialist bowler
    Indian WK opener         Juyal / Azhar                           Retained keeper moves up, specialist Indian batter
    Indian pace AR           Mangesh / Manvanth                      Domestic specialist plus overseas hitter, check OS cap
    OS left-arm pace         Johnson / Farooqi                       Indian LA pace + OS right-arm strike
                             Stokes or Curran not exact
    MI Hardik contribution                                           Indian pace AR + OS spin; or OS AR + Indian wrist-spin
                             replacements


Examples of live dependencies
      DC acquires Yeswanth as starter: Chadha bid 32→5, Markande 35→8, Shukla 22→5, Badal 20→8. If Ghazanfar
       bought earlier: Chadha 32→15, Yeswanth 40→18, Markande 35→12. These are illustrative conditional branches,
       not new unconditional forecasts.
      MI Badal developmental: Chadha 42→40; if Chadha starter acquired, Yeswanth 35→5, Markande 22→5, Shukla
       30→8. MI Stokes + no OS spin: Chadha 42→65, Yeswanth 35→55.
      RCB Coles fills last OS slot: Lawrence/Chaudhary/Bracewell demand zero. LSG Curran starter: Sutherland25→5,
       Paul15→3. RR Sutherland starter: Curran30→5. MI missed Stokes/Springer: Curran25→50, Sutherland20→40.
      MI Meredith final OS: Johnson/Baker/Joseph all zero. LSG Beardman final OS: remaining OS zero. DC missed Boult:
       Johnson32→55; CSK missed Chahar with Pathirana: Mavi11→35. PBKS missed OS bowling: Johnson25→55,
       Meredith18→35.
      Apply only to future nominations; if player already unsold, update recall interest. After a sale, all ten teams re-
       solve. Never auto-transfer the losing bidder’s entire cap to the next player.

29 | Build specification: existing website integration
Repository: https://github.com/CRICFIELD-INTELLIGENGE/IPL-ANALYTICAL-ENGINE ; live site: https://www.cricfield.in.
Earlier conversation reports PR #79 merged (6eca11d): ten franchise handbooks, franchise-specific bidding caps in
ceiling/live room/simulator, CSK pace-combination checks, public-value wait calculation, four regressions. This was not
independently inspected here. Previous response reported repository search no matches and live site inaccessible.
Inspect actual branch and service interfaces before editing.
 Existing surface                    Required intelligence
 Auction Strategy                    Configurable franchise A–D structures, department importance, reserve policies.
 Strategy Playbook                   Current/alternative XII, branch-dependent actions and trigger explanations.
 Recruitment Navigator               Original preference, contextual role rank, nomination rank, fit evidence.
 Role Matrix                         Demonstrated/conditional/projected roles, direct/adjacent/reconstructed substitutions.
 Price Lab                           Original vs latest forecast, conditional price, bidder ladder, unsold and recall.
 Competition                         Eligible actual bidders, request overlap separate, withdrawal caps and rivals.
 Market                              Available supply, scarcity, current unsold/unpresented, price effects.
 Franchises / Squad HQ               Canonical roster, purse, slots, role coverage, current route; cross-tab consistency.
 Sets                                Original register order, live order, regular/accelerated window and eligible nomination.
 Projected Squads                    Alternative valid branch outcomes, not one deterministic XI.
 Live Room / Arena                   Confirmed-event ingestion, bid/pass/wait/pivot, actual vs mock separation.
 Method                              Assumptions, evidence status, calibration and known limitations.


No visual redesign
User wants existing 11-tab architecture, typography, cards, tables, filters, player links, components and navigation
preserved. Existing groups: Plan your auction (Auction Strategy, Strategy Playbook, Live Room), Find players (Navigator,
Role Matrix, Price Lab), Read market (Competition, Market, Franchises, Sets, Projected Squads), About (Method).
Naming/count may vary in current repository: inspect before adding new routes. No CSV export on UI; keep serious
Cricbuzz/Cricinfo identity. Use existing suitability, optimiser, market, target ledger, roadmap, buy-now, nomination,
scenario services instead of competing duplicates.

Implementation order
1. Audit actual implementation and canonical data. 2. Consolidate 87-player forecasts and provenance. 3. Extend
route/state and department coverage. 4. Implement recall proximity and alternatives. 5. Add nomination optimisation
skeleton. 6. Populate later 195 players progressively. 7. Compare full market after Set 39 and calibrate. 8. Integrate live
events and test all 390 franchise-set combinations. Do not claim full validation until tests run.

30 | Shared state and implementation contract
 Logical record                       Minimum fields / rules
 player_registry                      auction_serial, set_id, name, nationality, category, reserve_lakh; immutable source snapshot
 player_role_profiles                 role, batting slot, phase, handedness, demonstrated/projected, evidence_refs, date, confidence
 franchise_baseline                   retained roster, purse, max slots, OS slots, as_of, source, assumed vs verified
 department                           role_id, P0–P3, starter/rotation/development, coverage contribution, min quality, reserve
                                      team, route_id, full XI/XII, nationality allocation, target departments, alternatives, transition
 strategy_route
                                      rules
 scenario_state                       branch_id, parent, event cursor, all ten franchise states, available players, version
                                      actual/mock, round, nomination order, player_id, nominated/sold/unsold/not_presented,
 auction_event
                                      team, hammer, timestamp
                                      team, player, branch, round, original/previous/current interest and bid, delta, trigger, price
 team_player_forecast
                                      range, confidence
                                      team, branch, department, player, R1–R5, price, role fit, eligibility, waiting risk, recall
 recall_proximity
                                      request/nomination/sale
                                      round, team, branch, max requests, chosen player IDs, primary/insurance, reason, opportunity
 nomination_shortlist
                                      cost
                                      route, XI/XII, cost, remaining roles, OS count, legal/competitive feasibility, proof of candidate
 alternative_combination
                                      availability


Event reducer / scenario algorithm
Ingest event → validate actual vs mock branch → update global sold/unsold/unpresented status → deduct exact price
and slots only for confirmed acquisition → recompute role coverage for all teams → enumerate feasible XII and route
combinations → reserve minimum feasible essential costs → update bid/price and recall/fresh rankings → generate
recommendation and explanation → append immutable snapshot. If player missed or unsold, do not deduct purse; re-
evaluate rivals and waiting risk. No hindsight about live nomination order.
For each later player p, scenario s, team t: filter round eligibility and slot/purse; compare department fit and alternative
roles; evaluate marginal complete-squad value versus best recall and fresh alternatives; compute nomination priority
across all departments; choose ≤6 requests with sufficient P0/P1 coverage and insurance. Consolidate unique requests;
simulate presentation and bids separately. After each sale, repeat. Avoid brute-force explosion via feasible-state
pruning, beam search or equivalent, but disclose approximation and retain diverse strategic routes.
P(sale this round) = P(actual nomination) × P(sale | nomination). Recall sale conditional on unsold = P(recall nomination
| unsold) × P(sale | recall). Request ≠ nomination ≠ bid. For whole-auction sale probability, sum disjoint first-sale round
events; do not simply add unconditional overlapping probabilities. All prices in integer lakh internally to prevent
rounding drift.

31 | Acceptance tests and AI coding handoff
Required regression scenarios
   CSK Chahar+Pathirana vs Boult+Avesh vs Tushar+Nortje; test both orders and pair cap, one missed, unexpected
    premium, viable No.7. Do not confuse single bid ceiling and total portfolio.
   DC opening switch: Indian opener success vs miss; OS opener consumes capacity; later pace/AR priority changes.
    MI Stokes + Johnson uses both OS slots: all later OS bids and requests zero. MI OS spinner instead → Indian AR
    priority.
   RCB one OS vacancy: buys Coles then Chaudhary/Bracewell bids eliminated; near-complete reference only
    domestic batting. GT one slot with ₹5 Cr: do not buy redundant player or exhaust purse.
   RR Curran shock and PBKS Johnson shock: after actual overpayment re-solve remaining roles, report if competitive
    route impossible; do not fabricate cheap replacements.
   Recall: R1 earlier unsold player unavailable in AR1 fresh-only; allowed in subsequent mixed round if
    requested/accepted. Repeat unsold possible; sold never reappears. Compare fresh versus recall at equal role/cost
    and test waiting risk.
   Nomination cap six across all categories; allow unused allowance. Duplicate requests consolidate; only one player
    may be sold once. A non-requesting eligible team can bid. No automatic per-set quota or order prediction.
   Data integrity: unique 282 lot IDs, 39 sets, 87 first-window entries, 870 team-player coverage target (missing
    historical fields null), no negative purse, no invalid OS XI/squad, minimum squad size and impact rules verified. Sum
    probabilities, preserve original snapshots.
   Cross-tab consistency, mock vs actual isolation, event replay idempotence, stale cache invalidation, UI unchanged,
    test random presentation order.

Instructions to Claude / Codex
Read this handoff and existing repo instructions before modifying files. Inspect current implementation and identify
reusable services. Treat user requirements as product specification, earlier numerical estimates as versioned subjective
forecasts, and reported facts as verification tasks. Do not implement a new UI or generic rank formula. Make small
reviewable changes with tests; build/lint/typecheck, inspect regressions, report actual files and results. Do not fabricate
missing matrices or claim external transactions. Persist canonical specification and machine-readable state in version
control (e.g. docs/auction-nexus/ and data fixtures), with a short AGENTS.md or CLAUDE.md reference as appropriate,
rather than relying on chat memory. Commit/push/merge only when requested and authorised.

Resume protocol for Set 13
Start lot 88 Aaryavir Sehwag, then 89 Abhinav Manohar, 90 Ashwin Hebbar, 91 Atharva Taide, 92 Balasubramaniam
Sachin, 93 Kodimela Himateja, 94 Shikhar Mohan, 95 Vihaan Malhotra. All reserve ₹30L per register. For each assess
evidence, genuine role, alternate routes, each team’s gap and priority, competing fresh supply and eligible future
recalls, provisional request and nomination, conditional bidding/sold/price, changes to earlier assessments. Preserve
six-name scarcity but do not finalise actual shortlists until Set 39.

32 | Outstanding evidence and source index
Primary recovered files (user library; use exact filenames when locating sources):
   CricField_Auction_War_Room_Ledger.md — exact earliest proposal and workflow; appended next page.
   Pasted text(20261211-180310).txt — qualitative franchise handbook; recovered excerpts incorporated throughout.
   CricField_IPL_2027_Player_Role_Register.docx — canonical 282-player list and role assignments, used to align
    serials.
   CricField_IPL_2027_Scouting_Rankings.xlsx; CricField_282_Evidence_Consolidation_Audit.xlsx;
    CricField_Task2_Universal_Rankings.xlsx; CricField_Role_Filter_Rankings.csv;
    CricField_Task1_Master_Role_Matrix.xlsx; CricField_282_Scouting_Ranks.csv;
    CricField_Task2_V2_Auction_Recruitment_Radar.xlsx — compare role evidence and audit flags.
   CricField_IPL_2027_282_Player_Auction_Forecasts.xlsx — older forecast artifact; do not overwrite latest snapshots
    without reconciliation.

Public references to recheck
Official auction list (3 Dec):
https://www.iplt20.com/cms/files/jot2qw8s50z1/1C2RzkzPKzoAooxX6DUxJ2/98f575a1549feb25c4834476e1cfd4cb/
TATA_IPL_2027_Auction_List_3rd_December.pdf
Official retentions: https://www.iplt20.com/news/article/tata-ipl-2027-player-retentions-announced
Official auction overview: https://www.iplt20.com/auction/2027
Cricbuzz 3 Dec BCCI communication: https://www.cricbuzz.com/cricket-news/141156/wiaan-mulder-michael-
bracewell-and-32-indians-added-to-ipl-2027-auction-list-cricbuzzcom
Brisbane Heat Jacobs profile/news: https://www.brisbaneheat.com.au/news/4620400/jacobs-extends-deal-joins-for-
full-season
Prior discussion also used CricInsights, Mint, Wisden, Cricbuzz live logs, official franchise/league profiles and match
sources. Exact article links for many claims not recoverable; mark as inherited, not newly verified.

Known gaps / decisions not yet final
   Full original Sets 1–5 interest/bid vectors, every intermediate revision, exact user/assistant transcript and complete
    per-lot price bands not recovered. All 87 latest central/sold forecasts are represented; do not claim 870 fully
    populated source-verified records.
   Historical round and set-level reconstructed call counts need re-audit; actual 2027 AR1 quota, ordering, timing,
    Jansen adjustment, medical clearances and current phase evidence unresolved.
   All 195 later players still need detailed individual scouting. No final 6-name shortlists, role-specific recall rankings,
    or exhaustive joint simulations completed.
   Memory is not guaranteed across Claude/Codex/ChatGPT; use this document and durable repo data. No source
    files changed in creating this handoff.

Appendix A | Original War Room ledger
CricField IPL 2027 Auction War Room — cumulative session ledger
Started 10 December 2026. All bids and destinations in this ledger are forecasts, not actual transactions.

Workflow
Discuss one player at a time in published set/list order (not guaranteed live calling order). Verify recent form, career,
roles and availability; evaluate all teams, primary and alternative XI deployments, competing targets, budget/slot
constraints and downstream demand. Record user corrections and jointly agreed ranges, bidder sequence and ceilings.
Keep hypothetical scenario branches separate from market forecasts. At session end record next lot, agreed decisions
and unresolved issues. Use latest verified team budgets and slots, not mock-up figures. Consider 70/30, 80/20 and
90/10 allocations where appropriate.

Sources
   Official 3 Dec list:
    https://www.iplt20.com/cms/files/jot2qw8s50z1/1C2rzkzPKzoAooxX6DUxJ2/98f575a1549feb25c4834476e1cfd4cb
    /TATA_IPL_2027_Auction_List_3rd_December.pdf
   Official 18 Nov retention baseline: https://www.iplt20.com/news/article/tata-ipl-2027-player-retentions-
    announced
   Brisbane Heat, 8 Dec: https://www.brisbaneheat.com.au/news/4620400/jacobs-extends-deal-joins-for-full-season

Session 1 | Set 1 BA1, player 1 — Bevon Jacobs
Status: proposal, awaiting Srihari's input. 0/282 jointly finalized.
Verified: NZ right-handed batter, 24 per official register, 16 T20I caps, zero IPL appearances, INR 2 crore reserve.
Brisbane Heat confirmed full BBL season on 8 Dec; recorded 202* in List A last month; first scheduled Heat game 15
Dec, before auction. IPL availability and comprehensive current T20 splits still need audit. Cross-format innings indicates
potential, not automatic IPL readiness.
Preliminary sold range INR 2–3.5 crore; conditional stretch INR 4 crore only with multiple genuine bidders; unsold
plausible. Candidate order SRH > DC > RR > LSG (conditional, not confirmed interest). KKR lower due to existing
overseas batting; MI/CSK/GT/RCB/PBKS lower due to role and/or OS capacity, subject to changes.
   SRH: potential top-order right-handed alternative after Head release, or No. 3/4 depending on Ishan/Abhishek
    configuration. At INR 3 crore: purse 40.15 -> 37.15, vacancies 7 -> 6, overseas vacancies 3 -> 2. Reduces demand for
    JFM/Nissanka/Rachin as primary opening solutions only if Jacobs actually solves opener role; leaves spinner/other
    priorities.
   DC: opener or No. 3 if Rahul/Pant open; overseas XI opportunity cost with Miller/Stubbs/Ngidi. At INR 3 crore:
    purse 39.50 -> 36.50, vacancies 9 -> 8, overseas vacancies 4 -> 3. Could lower demand for JFM/Nissanka/Hetmyer
    depending on role; restrict later pace/spin recruitment flexibility.
   RR: middle-order power/development alternative, competes with Ferreira/Pretorius for XI role; not automatic
    opener. At INR 3 crore: purse 27.05 -> 24.05, vacancies 6 -> 5, overseas vacancies 3 -> 2.
   LSG: lower priority; Marsh, Markram, Inglis and Pooran already cover overseas batting. Need pace and Indian
    middle-order; bid only if role-specific justification.
No simulated transaction committed. Purse/slots for four illustrative teams use 18 Nov official baseline; later verified
updates must be reconciled before full ledger initialization. User input pending: is SRH willing to take Jacobs in first set,
or does it wait for a different top-order option?
Next player after conclusion: Daryl Mitchell (BA1, lot 2).

Appendix B | Fresh supply 88–127
Extracted from existing role register; official entry roles and projected roles are not the same. Preserve source-level
flags. Not final scouting or shortlist.
 Lot     Set     Player                                    Cat.      Base L      Primary tactical role
 88      13      Aaryavir Sehwag                           IU        30          Opener
 89      13      Abhinav Manohar                           IU        30          Finisher (6–7)
 90      13      Ashwin Hebbar                             IU        30          Middle order (4–5)
 91      13      Atharva Taide                             IU        30          Opener
 92      13      Balasubramaniam Sachin                    IU        30          No. 3 / top order
 93      13      Kodimela Himateja                         IU        30          No. 3 / top order
 94      13      Shikhar Mohan                             IU        30          Opener
 95      13      Vihaan Malhotra                           IU        30          Opener
 96      14      Emanjot Singh Chahal                      IU        30          Spin all-rounder
 97      14      Karan Lal                                 IU        30          Spin all-rounder
 98      14      Mangesh Yadav                             IU        30          Pace all-rounder
 99      14      Md Kounain Quraishi                       IU        30          Spin all-rounder
 100     14      Nachiket Bhute                            IU        30          Pace all-rounder
 101     14      Samant Jakhar                             IU        30          Pace all-rounder
 102     14      Sanvir Singh                              IU        30          Pace all-rounder
 103     14      Yudhvir Singh                             IU        30          Pace all-rounder
 104     15      Andries Gous                              AS        50          Wicketkeeper-batter
 105     15      Aryan Juyal                               IU        30          Wicketkeeper-batter
 106     15      Harvansh Pangalia                         IU        30          Wicketkeeper-batter
 107     15      Harvik Desai                              IU        30          Wicketkeeper-batter
 108     15      Kunal Chandela                            IU        30          Middle order (4–5)
 109     15      Kunal Singh Rathore                       IU        30          Wicketkeeper-batter
 110     15      Robin Minz                                IU        30          Wicketkeeper-batter
 111     15      Ruchit Ahir                               IU        30          Wicketkeeper-batter
 112     16      Chetan Sakariya                           IU        30          Powerplay pace
 113     16      Harsh Raj                                 IU        30          Powerplay pace
 114     16      Ishant Sharma                             IU        50          Powerplay pace
 115     16      M Nidheesh                                IU        30          Middle-over pace
 116     16      Rishabh Rajput                            IU        30          Powerplay pace
 117     16      Safvan Patel                              IU        30          Middle-over pace
 118     16      Simarjeet Singh                           IU        30          Powerplay pace
 119     16      Vivek Shelar                              IU        30          Death pace
 120     17      Amit Kumar                                IU        30          Wrist-spin
 121     17      Jhathavedh Subramanyan                    IU        30          Wrist-spin
 122     17      Karthik B Nair                            IU        30          Wrist-spin
 123     17      Mohit Rathee                              IU        30          Wrist-spin
 124     17      Rahul Bhutra                              IU        30          Wrist-spin
 125     17      Rohan Bhutra                              IU        30          Wrist-spin
 126     17      Vignesh Puthur                            IU        30          Wrist-spin
 127     17      Vishal Nishad                             IU        30          Wrist-spin

Appendix B | Fresh supply 128–167
Extracted from existing role register; official entry roles and projected roles are not the same. Preserve source-level
flags. Not final scouting or shortlist.
 Lot     Set     Player                                    Cat.      Base L      Primary tactical role
 128     18      Daniel Sams                               OC        150         Pace all-rounder
 129     18      David Wiese                               OC        150         Pace all-rounder
 130     18      Matthew Forde                             OC        125         Pace all-rounder
 131     18      Mohammad Nabi                             OC        100         Spin all-rounder
 132     18      Nqobani Mokoena                           OC        75          Pace all-rounder
 133     18      Roston Chase                              OC        75          Spin all-rounder
 134     19      Adam Milne                                OC        200         Powerplay pace
 135     19      Blessing Muzarabani                       OC        75          Powerplay pace
 136     19      Dilshan Madushanka                        OC        75          Powerplay pace
 137     19      Fazalhaq Farooqi                          OC        200         Powerplay pace
 138     19      Gerald Coetzee                            OC        200         Middle-over pace
 139     19      Ottneil Baartman                          OC        100         Death pace
 140     19      Umesh Yadav                               IC        100         Powerplay pace
 141     19      Will O’Rourke                             OC        200         Powerplay pace
 142     20      Ajay Mandal                               IU        30          Spin all-rounder
 143     20      Aman Mokhade                              IU        30          Opener
 144     20      Ankit Kumar                               IU        30          Opener
 145     20      Anmolpreet Singh                          IU        30          No. 3 / top order
 146     20      Jay Jain                                  IU        30          Middle order (4–5)
 147     20      Manan Vohra                               IU        30          Opener
 148     20      Paul Walter                               OU        50          Middle order (4–5)
 149     20      Rahul Kumar                               IU        30          Middle order (4–5)
 150     21      Arjun Rajput                              IU        30          Spin all-rounder
 151     21      Ayush Vartak                              IU        30          Pace all-rounder
 152     21      Deepesh Devendran                         IU        30          Pace all-rounder
 153     21      Kartik Yadav                              IU        30          Spin all-rounder
 154     21      Mohit Ulva                                IU        30          Pace all-rounder
 155     21      R S Ambrish                               IU        30          Pace all-rounder
 156     21      Tripuresh Singh                           IU        30          Pace all-rounder
 157     21      Varun Bisht                               IU        30          Spin all-rounder
 158     22      Abhishek Pathak                           IU        30          Wicketkeeper-batter
 159     22      Aditya Raval                              IU        30          Wicketkeeper-batter
 160     22      Ashish Siwach                             IU        30          Wicketkeeper-batter
 161     22      Atish SR                                  IU        30          Wicketkeeper-batter
 162     22      Dinesh Bana                               IU        30          Wicketkeeper-batter
 163     22      Hardik Tamore                             IU        30          Wicketkeeper-batter
 164     22      Rituraj Sharma                            IU        30          Wicketkeeper-batter
 165     22      Tushar Raheja                             IU        30          Wicketkeeper-batter
 166     23      Jakeem Pollard                            OU        40          Powerplay pace
 167     23      KM Asif                                   IU        30          Powerplay pace

Appendix B | Fresh supply 168–207
Extracted from existing role register; official entry roles and projected roles are not the same. Preserve source-level
flags. Not final scouting or shortlist.
 Lot     Set     Player                                    Cat.      Base L      Primary tactical role
 168     23      Kuldip Yadav                              IU        30          Powerplay pace
 169     23      Navpreet Singh                            IU        30          Powerplay pace
 170     23      Pranav Ragavendra                         IU        30          Powerplay pace
 171     23      Sahil Bhaskar                             IU        30          Powerplay pace
 172     23      Sayan Ghosh                               IU        30          Death pace
 173     23      Tom Balkin                                OU        30          Death pace
 174     24      Aniket Rahal                              IU        30          Wrist-spin
 175     24      Jassinder Singh                           IU        30          Off-spin
 176     24      Jikku Bright                              IU        30          Off-spin
 177     24      Jishan Adil                               IU        30          Wrist-spin
 178     24      Khairullah Nikmal                         OU        30          Wrist-spin
 179     24      Mayur Patel                               IU        30          Wrist-spin
 180     24      Ramesh Kumar                              IU        30          Left-arm orthodox
 181     24      Tejpreet Singh                            IU        30          Wrist-spin
 182     25      Chris Green                               OC        75          Spin all-rounder
 183     25      Dunith Wellalage                          OC        100         Spin all-rounder
 184     25      Eathan Bosch                              OC        75          Pace all-rounder
 185     25      Jason Smith                               OC        75          Pace all-rounder
 186     25      Zak Foulkes                               OC        100         Pace all-rounder
 187     26      Billy Stanlake                            OC        125         Powerplay pace
 188     26      Dushmantha Chameera                       OC        100         Powerplay pace
 189     26      Kwena Maphaka                             OC        75          Powerplay pace
 190     26      Lizaad Williams                           OC        75          Powerplay pace
 191     26      Matthew Fisher                            OC        100         Powerplay pace
 192     27      Aarya Desai                               IU        30          Opener
 193     27      Adarsh Singh                              IU        30          Opener
 194     27      Danish Malewar                            IU        30          No. 3 / top order
 195     27      Parth Choudhary                           IU        30          Opener
 196     27      Rohan Kunnummal                           IU        30          Opener
 197     27      Sachin Yadav                              IU        30          Middle order (4–5)
 198     27      Salman Nizar                              IU        30          Middle order (4–5)
 199     27      Yajas Sharma                              IU        30          No. 3 / top order
 200     28      Aman Bhadoriya                            IU        30          Spin all-rounder
 201     28      Arjun Azad                                IU        30          Spin all-rounder
 202     28      Aryaman Singh                             IU        30          Spin all-rounder
 203     28      Maxwell Swaminathan                       IU        30          Spin all-rounder
 204     28      Pugazhendi Akash                          IU        30          Spin all-rounder
 205     28      Ritik Tada                                IU        30          Pace all-rounder
 206     28      Sunny Sandhu                              IU        30          Pace all-rounder
 207     28      Yash Kadam                                IU        30          Spin all-rounder

Appendix B | Fresh supply 208–247
Extracted from existing role register; official entry roles and projected roles are not the same. Preserve source-level
flags. Not final scouting or shortlist.
 Lot     Set     Player                                    Cat.      Base L      Primary tactical role
 208     29      Anshuman Hooda                            IU        30          Middle-over pace
 209     29      Arbind Rai                                IU        30          Powerplay pace
 210     29      Atif Mushtaq                              IU        30          Powerplay pace
 211     29      Ishant Bhardwaj                           IU        30          Powerplay pace
 212     29      JJ Basson                                 OU        30          Powerplay pace
 213     29      Rakshan Readdi                            IU        30          Powerplay pace
 214     29      Vidwath Kaverappa                         IU        30          Powerplay pace
 215     29      Vijay Kumar                               IU        30          Death pace
 216     30      Blair Tickner                             OC        100         Powerplay pace
 217     30      Jayden Seales                             OC        150         Powerplay pace
 218     30      Matthew Potts                             OC        75          Powerplay pace
 219     30      Reece Topley                              OC        75          Powerplay pace
 220     30      Richard Gleeson                           OC        150         Powerplay pace
 221     31      Anirudh Singh                             IU        30          No. 3 / top order
 222     31      Anmol Sharma                              IU        30          Opener
 223     31      Matthew de Villiers                       OU        30          No. 3 / top order
 224     31      Musaif Ajaz                               IU        30          Middle order (4–5)
 225     31      Rahul Raj Namala                          IU        30          Opener
 226     32      Atharva Ankolekar                         IU        30          Spin all-rounder
 227     32      Daksh Kamra                               IU        30          Spin all-rounder
 228     32      Dev Lakra                                 IU        30          Pace all-rounder
 229     32      Eden Apple Tom                            IU        30          Pace all-rounder
 230     32      Jordan Thompson                           OU        50          Pace all-rounder
 231     32      Madhav Singh Pathania                     IU        30          Spin all-rounder
 232     32      Sairaj Patil                              IU        30          Pace all-rounder
 233     32      Swapnil Singh                             IU        30          Spin all-rounder
 234     33      Divansh Rawat                             IU        50          Death pace
 235     33      Ganesh Suthar                             IU        30          Powerplay pace
 236     33      Jitender Rana                             IU        30          Middle-over pace
 237     33      Lalit Yadav                               IU        30          Powerplay pace
 238     33      Manit Jasrotia                            IU        30          Powerplay pace
 239     33      Parush Mandal                             IU        30          Powerplay pace
 240     34      Dheeraj Kumar                             IU        30          Finisher (6–7)
 241     34      S Sooraj Varma                            IU        30          Specialist batter
 242     34      Shubham Khajuria                          IU        30          Opener
 243     34      Sumeir Zaveri                             IU        30          Opener
 244     34      Yash Bhatia                               IU        30          Middle order (4–5)
 245     35      Aman Khan                                 IU        30          Pace all-rounder
 246     35      Atit Sheth                                IU        30          Pace all-rounder
 247     35      Chiragvir Dhindsa                         IU        30          Spin all-rounder

Appendix B | Fresh supply 248–282
Extracted from existing role register; official entry roles and projected roles are not the same. Preserve source-level
flags. Not final scouting or shortlist.
 Lot     Set     Player                                    Cat.      Base L      Primary tactical role
 248     35      Hrithik Shokeen                           IU        30          Spin all-rounder
 249     35      Mayank Rawat                              IU        30          Spin all-rounder
 250     35      Praveen Dubey                             IU        30          Wrist-spin
 251     35      Tanush Kotian                             IU        30          Spin all-rounder
 252     35      Yuvraj Chaudhary                          IU        30          Spin all-rounder
 253     36      Ajay Yadav                                IU        30          Death pace
 254     36      Gideon Peters                             OU        30          Middle-over pace
 255     36      Harsh Tanna                               IU        30          Powerplay pace
 256     36      Irfan Umair                               IU        30          Powerplay pace
 257     36      Sayed Irfan Aftab                         IU        30          Powerplay pace
 258     36      Sunil Kumar                               IU        30          Powerplay pace
 259     37      Divyansh Joshi                            IU        30          Pace all-rounder
 260     37      Kartik Siddhu                             IU        30          Spin all-rounder
 261     37      R Rajkumar                                IU        30          Pace all-rounder
 262     37      Rajandeep Singh                           IU        30          Pace all-rounder
 263     37      Sammar Gajjar                             IU        30          Spin all-rounder
 264     37      Shubhang Hegde                            IU        30          Spin all-rounder
 265     37      Vanshaj Sharma                            IU        30          Spin all-rounder
 266     37      Yash Dabas                                IU        30          Pace all-rounder
 267     38      Amshi de Silva                            AS        40          Pace all-rounder
 268     38      Aryan Pandey                              IU        30          Pace all-rounder
 269     38      Ashwanth Valthapa                         IU        30          Spin all-rounder
 270     38      Harsh Tyagi                               IU        30          Spin all-rounder
 271     38      Luckyraj Vaghela                          IU        30          Spin all-rounder
 272     38      Mopada Ravikiran                          IU        30          Spin all-rounder
 273     38      Rohit Kumar                               IU        30          Pace all-rounder
 274     38      Yash Rathod                               IU        30          Middle order (4–5)
 275     39      Ankit Dabas                               IU        30          Spin all-rounder
 276     39      Irfan ul-Haq                              IU        30          Pace all-rounder
 277     39      Jitender Pal                              IU        30          Spin all-rounder
 278     39      Jonty Sidhu                               IU        30          Spin all-rounder
 279     39      Pavan Shankar                             IU        30          Spin all-rounder
 280     39      Rohan Rana                                IU        30          Pace all-rounder
 281     39      Siddhant Bansal                           IU        30          Spin all-rounder
 282     39      Sumit Sharma                              IU        30          Pace all-rounder

Appendix C | Historical call counts by set
Inherited reconstruction of IPL 2026. Fresh columns represent first-time calls; R2/R3 are repeat calls. Final extra call was
Jamieson (set 14). Set 31 included an additional player. The counts reconcile overall, but verify classifications and
ordering against official event logs.
 Set       Code              Pool          AR1           AR2           AR3          R2           R3           Sold
 11        BA2               8             3             0             0            0            0            2
 12        AL2               9             7             0             1            2            0            4
 13        WK2               9             4             0             0            2            1            4
 14        FA2               9             6             0             0            2            3            5
 15        SP2               4             1             0             0            0            0            0
 16        UBA2              8             3             2             0            1            0            3
 17        UAL2              10            5             0             0            1            1            5
 18        UWK2              8             2             0             0            0            0            2
 19        UFA2              9             4             0             1            0            0            4
 20        USP2              9             4             1             0            1            0            1
 21        AL3               9             2             0             1            0            0            1
 22        FA3               9             5             0             1            2            0            1
 23        UBA3              8             1             1             0            0            0            1
 24        UAL3              10            1             1             0            0            0            0
 25        UWK3              9             1             0             0            0            0            0
 26        UFA3              12            1             1             0            0            0            0
 27        USP3              6             3             0             0            1            0            2
 28        AL4               11            1             0             0            0            0            0
 29        FA4               7             0             0             0            0            0            0
 30        UBA4              14            1             1             0            0            0            0
 31        UAL4*             11            4             0             0            0            0            1
 32        UFA4              9             1             0             0            0            0            1
 33        USP4              9             2             0             0            0            0            0
 34        FA5               8             0             0             0            0            0            0
 35        UAL5              10            1             2             1            0            0            1
 36        UFA5              9             0             0             0            0            0            0
 37        UAL6              10            1             0             1            0            0            2
 38        UFA6              10            0             1             0            0            0            1
 39        UAL7              10            0             0             1            0            0            1
 40        UAL8              10            1             0             0            0            0            1
 41        UAL9              10            0             1             0            0            0            0
 42        UAL10             15            1             2             0            0            0            1
 Total                       299           66            13            7            12           5            44

Appendix C | Earlier unsold and successful recalls
 Original set        Initially unsold      Distinct players identified as recalled                                Sold
 1                   4                     Sarfaraz, Prithvi Shaw, Fraser-McGurk                                  2
 2                   5                     Livingstone, Rachin, Hooda                                             2
 3                   4                     Jamie Smith                                                            0
 4                   6                     Akash Deep, Matt Henry, Mavi, Spencer Johnson                          3
 5                   3                     Rahul Chahar                                                           1
 6                   6                     Atharva Taide                                                          0
 7                   7                     Nagarkoti, Hangargekar, Sanvir Singh                                   0
 8                   3                     Ruchit Ahir                                                            0
 9                   3                     Akash Madhwal                                                          0
 10                  4                     None identified                                                        0
 Total               45                    18 distinct recalled                                                   8


19 successful recalls (historical reconstruction)
 Player                            Buyer           ₹Cr            Player                          Buyer          ₹Cr
 Sarfaraz                          CSK             0.75           Josh Inglis                     LSG            8.6
 Livingstone                       SRH             13             Lungi Ngidi                     DC             2
 Rachin                            KKR             2              Mayank Rawat                    MI             0.3
 Akash Deep                        KKR             1              Vishal Nishad                   PBKS           0.3
 Matt Henry                        CSK             2              Prithvi Shaw                    DC             0.75
 Shivam Mavi                       SRH             0.75           Tom Banton                      GT             2
 Rahul Chahar                      CSK             5.2            Adam Milne                      RR             2.4
 Ben Dwarshuis                     PBKS            4.4            Kuldeep Sen                     RR             0.75
 Jordan Cox                        RCB             0.75           Vicky Ostwal                    RCB            0.3
 Kyle Jamieson                     DC              2
Prior discussion reported ₹49.25 Cr across these recalls; sum above reconciles. Historical purse after regular sets: CSK
13, DC 9.4, GT 12, KKR 15.5, LSG 15.35, MI 1.75, PBKS 11.5, RCB 7.4, RR 7.35, SRH 25.2 (₹118.45 Cr of ₹237.55 Cr,
49.9%). Recheck before model calibration. Do not confuse final unsold with never presented.

Appendix D | Detailed regular-set evidence
snapshots
Inherited registry aggregates, not newly verified. Samples differ by player and competition coverage; provisional HOLD
data are not production-ready. All eight in sets 11/12 were assessed; detailed biographical claims in the set notes are
research leads.

Sets 9–10: recent bowling
 Lot    Player                        Wkts              Econ           Lot         Player                                       Wkts           Econ
 56     Abhilash                      6                 7.73           64          Badal                                        9              7.07
 57     Izhar                         2                 4.14           65          Yeswanth                                     12             6.36
 58     Money                         18                9.21           66          Gurdeep*                                     4              6.38
 59     Naman                         15                9.1            67          Chadha*                                      18             7.18
 60     Onkar                         7                 9.03           68          Kartikeya                                    10             6.87
 61     Pratyush                      3                 9.4            69          Markande                                     0              15.2
 62     Limbani                       14                7.97           70          Satvik*                                      3              9.47
 63     Raju*                         41                8.78           71          Shukla                                       4              6.67
Money, Naman, Onkar and Raju phase data also provisional. Pratyush registry 3 wickets conflicts with reported SMAT
aggregate; do not silently merge. Set 10 bowling innings: 7,11,2,13,7,3,6,7 in lot order. * = HOLD aggregate in prior
audit.

Set 11: recent two-skill evidence
 Lot     Player                           Runs                SR             Wkts           Econ                War range Cr             Stress Cr
 72      Lawrence*                        565                 139.2          12             7.02                3–3.5                    5+
 73      Coles*                           358                 139.3          10             8.59                2–3                      5+
 74      Paul                             154                 129.41         18             9.72                2.5–3.5                  5+
 75      Bracewell                        272                 190.21         7              10.29               4–6                      8+
 76      Chaudhary                        530                 140.58         11             8.13                3–5                      8+
 77      Curran                           240                 161.07         25             8.8                 4–6                      10+
 78      Mulder                           411                 123.8          25             9.81                3–4                      6+
 79      Sutherland*                      270                 141.4          12             8.97                3–4                      8+


Set 12: recent pace and recall
 Lot     Player                 Inn             Wkts           Econ          War Cr                 Stress Cr             Sale if recalled
 80      Kuldeep Sen            —               —              —             2–3                    4+                    50%
 81      Beardman               12              15             8.1           4–7                    10+                   55%
 82      Meredith               23              33             9.23          4–6                    8+                    65%
 83      Joseph                 27              37             9.66          3–5                    8+                    55%
 84      Mavi                   2               3              9.6           2–3                    4+                    60%
 85      Baker                  11              27             6.82          4–7                    10+                   65%
 86      Johnson                6               5              8.79          6–9                    12+                   70%
 87      Umran                  1               1              13.25         2–4                    6+                    45%
War and stress scenarios are not hard caps. Recall sale percentages conditional on actual recall, separate from request
and actual nomination.

Appendix E | Evidence backlog from user audit
No data (17)
Rahul Bhutra, Aditya Raval, Aniket Rahal, Jikku Bright, Khairullah Nikmal, Ramesh Kumar, Sachin Yadav, Atif Mushtaq,
Anirudh Singh, Musaif Ajaz, Daksh Kamra, Ganesh Suthar, Manit Jasrotia, S Sooraj Varma, Sayed Irfan Aftab, Luckyraj
Vaghela, Siddhant Bansal.

Batting position pending (10)
Jay Jain, Rahul Kumar, Parth Choudhary, Anirudh Singh, Anmol Sharma, Rahul Raj Namala, Dheeraj Kumar, S Sooraj
Varma, Sumeir Zaveri, Yash Bhatia.

Pace phase pending (29)
Shivam Mavi, Mohammed Izhar, Money Grewal, Naman Tiwari, Onkar Tarmale, Satyanarayana Raju, Rishabh Rajput,
Safvan Patel, Navpreet Singh, Pranav Ragavendra, Sahil Bhaskar, Anshuman Hooda, Arbind Rai, Atif Mushtaq, Ishant
Bhardwaj, Vijay Kumar, Divansh Rawat, Ganesh Suthar, Jitender Rana, Manit Jasrotia, Parush Mandal, Ajay Yadav, Harsh
Tanna, Irfan Umair, Sunil Kumar, Jakeem Pollard, Tom Balkin, JJ Basson, Gideon Peters.

Identity and type decisions
Rohit Kumar identity; Ajay Mandal left-arm unorthodox vs orthodox. Verify official roles vs scouting roles (Rahul Tripathi
WK set but top-order, Bajwa bowler, Wadhera batting-first, Vikalp utility, Shivang Kumar mislabelling).

Small-sample examples
92 players flagged overall; examples: Manvanth, Siddharth Joon, Money, Naman, Raju, Harvansh Pangalia, Harvik,
Shikhar, Abhishek Pathak, Atish SR, Rituraj, Varun Bisht, Aman Bhadoriya, Mopada Ravikiran, Kartik Siddhu, Swapnil,
Aman Khan; overseas Sutherland, Lawrence, Coles, Jordan Thompson, Amshi de Silva, Paul Walter, Matthew de Villiers,
JJ Basson, Gideon Peters, Jakeem Pollard. Known thin recent cricket: Umran, Akash Deep, Mavi, Kuldeep Sen,
Kaverappa, Lalit Yadav. This is an inherited audit queue, not current proof of no data; reconcile latest evidence.

Data scope
Scout Lab desired senior T20 focus 2024–26, domestic SMAT, state leagues, overseas PSL/BPL/LPL/MLC and other
verified sources; first-class, List A, U19 and India A evidence useful for skill/potential but not merged into T20 form
metrics. User requested 100% accuracy on audit; never claim that when source completeness is unverified.
