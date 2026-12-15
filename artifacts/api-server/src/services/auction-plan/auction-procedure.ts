// The one configurable description of the IPL 2027 auction procedure used by every module.
// Reported format, not yet confirmed by an official BCCI/IPL rules document; change it here only.
export const AUCTION_PROCEDURE = {
  /** Regular rounds present every lot through this set / lot (end of Set 12). */
  regularThroughSet: 12,
  regularThroughLot: 87,
  basis: "reported" as "reported" | "official",
} as const;

export const isRegularWindowLot = (lot: number, cutoff: number = AUCTION_PROCEDURE.regularThroughLot) => lot <= cutoff;
