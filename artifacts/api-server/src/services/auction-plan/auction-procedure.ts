// The one configurable description of the IPL 2027 auction procedure used by every module.
// Reported format, not yet confirmed by an official BCCI/IPL rules document; change it here only.
import revision from "../../../data/auction-2027/official-revision-2026-12-15.json";

export const AUCTION_PROCEDURE = {
  /** Regular rounds present every lot through this set / lot (end of Set 12). */
  regularThroughSet: 12,
  regularThroughLot: 87,
  basis: "reported" as "reported" | "official",
} as const;

// Set number decides the window, not the list serial: the revised list added serials past 282 to early sets and
// moved early serials to set 40. regularThroughLot remains the last serial of sets 1-12 in the first register.
const revised = new Map([...revision.added, ...revision.moved].map((p) => [p.listSrNo, p.setNo <= AUCTION_PROCEDURE.regularThroughSet]));
export const isRegularWindowLot = (lot: number, cutoff: number = AUCTION_PROCEDURE.regularThroughLot) => revised.get(lot) ?? lot <= cutoff;
