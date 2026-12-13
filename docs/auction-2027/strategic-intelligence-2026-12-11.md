# Auction Nexus: five strategic intelligence upgrades

Built 2026-12-11 on main at 0af0abe5. These extend the planning engine (`auction-plan/plan.ts`), the shared target ledger and the Nexus simulation. No new pages or controls: the strategy menu gains two options, and the existing Advice cell shows the selected team's call.

## 1. Shared marquee budget (`plan.ts` `MARQUEE`, `marqueeBase`)

- **Balanced** (default) is unchanged: each department has its own budget.
- **Aggressive:**
  - **The pot:** one shared fund for the team's three most expensive P0/P1 departments, sized at the dearest Plan A's p90.
  - **The other departments:** held at their floors.
- **Hybrid:**
  - **The pot:** a fund for the two most expensive departments, sized at p50.
  - **The other departments:** keep their normal budgets.
- **How the pot is spent:**
  - **No double counting:** the marquee departments carry only their floor, and the pot is counted once.
  - **Bid ceiling:** a marquee department may bid up to its floor plus the pot.
  - **After a buy:** when a marquee department is bought above its floor, the difference comes out of the pot. What's left stays for the others.
  - **Example:** LSG starts with ₹18.08 Cr. After Stokes at ₹15 Cr, ₹5.08 Cr is left for its other two marquee roles.
  - **No refills:** the departments and the pot come from the pre-auction plan, so a purchase cannot create a fresh pot.
- **Check:** every team and strategy allocates within its spendable purse (tested).

## 2. Multi-position recruitment (`resolvedPlanA`, `flexiblePathways`)

- **One role per player:** a player can now be first choice for only one of a team's roles.
- **When a player is first choice for two of a team's roles:**
  - **Where he stays:** on the role whose remaining credible options are scarcest, once other teams' first choices are taken out.
  - **The other role:** moves to its next option.
- **Pathways:** each plan lists every player credible for two or more of the team's open roles, with:
  - each placement and the best partner for the other role;
  - the options each role keeps;
  - whether passing on him is viable (every role keeps two near-equal options).
- **Currently flagged:** Chameera and Baartman (DC), Farooqi, Chameera and Gleeson (KKR), Unadkat and Sakariya (MI), Shahrukh Khan and Sutherland (SRH). Nitish Rana is not credible (50+) for two open roles of one team today, so he isn't flagged; the rule is generic.

## 3. Presentation vs sale (`engine.ts` presentation mode, `scripts/auction-2027/build-presentation.ts`)

- **How the simulation runs:**
  - **Regular rounds:** call players up to #87, the reported end of set 12.
  - **Nominations:** each franchise then names the players it values most right now, up to twice its open slots (an assumption).
  - **Who comes back:** only nominated players are presented again.
- **Output:** each player gets presented and sold, presented and unsold, or not presented. The three add to 1 (checked when the file is built). The script writes `data/auction-2027/presentation.json`.
- **Prices unchanged:** the canonical price file (`nexus.json`) is not touched; presentation mode is off by default.
- **Examples:**
  - **Atharva Taide:** presented 41%, sold if presented 90%.
  - **Andries Gous:** presented 17%, sold if presented 33%.
  - **Parth Choudhary:** presented 28%.
- **Limit:** nominations use the price model's valuations, which ignore owner scouting. Aman Mokhade, who has only owner evidence, is never nominated there. These are model frequencies, not calibrated probabilities.

## 4. Demand-responsive price (`plan.ts` `effectiveDemand`, `marketAt`)

- **Official state:** the price is the canonical `marketFor()` range.
- **Hypothetical scenario:**
  - **Effective demand** counts teams with a slot, room for his reserve, and an open role he fits at 50+. It counts teams, never purse size.
  - **The adjustment:** the range above his reserve moves by (demand + 1) / (official demand + 1), bounded to 0.5–1.5.
- **No loops:** one pass, with no feedback into the simulation.
- **Where it's used:** plan candidates, Buy Now and ledger prices.
- **Example:** after SRH buys Nissanka and DC buys Fraser-McGurk, Hope's demand falls from 2 to 0 and his expected price from ₹4.24 Cr to ₹3.12 Cr.
- **Limit:** this is a scaling of the simulated range. For real results, the Nexus is rebuilt with the observed sales.

## 5. Buy Now priority (`plan.ts` `buyNow`, ledger `buyNow`)

- **What it is:** one rule, shared by the set roadmap and the ledger, gives every (team, role, player) a call: Must Pursue, Priority Buy, Buy at Value, Conditional Buy, Wait for Alternatives, Preserve Purse or Pass.
- **Later options:** comparable players in later sets count by their chance of being presented, so an accelerated-set player is neither ignored nor assumed.
- **Rank unchanged:** the preference rank never changes (tested).
- **Navigator, with a team selected:**
  - **Advice cell:** shows that team's call.
  - **"Only {team}'s list":** orders by Buy Now, then by the team's preference.
  - **Set cell:** shows "called x%" for accelerated players.

## Not done

- **Not fully dynamic:**
  - Multi-position pathways rank options by credible-option counts, not by a full XI strength search.
  - Presentation odds are pre-auction: during a scenario, players already nominated or called are handled, but the odds are not re-simulated.
- **Competition Index:** demand levels don't yet use the scenario-adjusted price.
