import { useEffect, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { apiGet } from "./discovery-api";

export interface LiveFeedView {
  officialHash: string;
  lastConfirmedUpdate: string | null;
  auctionStarted: boolean;
  auctionCompleted: boolean;
  onBlock: { srNo: number; name: string; setCode: string; reserveLakh: number; overseas: boolean; currentBidLakh: number | null; currentBidder: string | null; bids: { team: string; priceLakh: number; at: string; provenance: "verified" | "observed" | null }[] } | null;
  lastEvent: { eventId: string; type: string; srNo: number | null; team: string | null; priceLakh: number | null; via: string | null; provenance: "verified" | "observed" | null; at: string } | null;
  recentEvents: { eventId: string; type: string; srNo: number | null; team: string | null; priceLakh: number | null; via: string | null; provenance: "verified" | "observed" | null; at: string; voided: boolean }[];
  discrepancies: { srNo: number; team: string; priceLakh: number; issues: string[] }[];
  feed: { liveFeedConnected: boolean; providers: { id: string; delayed: boolean; lastOkAt: string | null; lastError: string | null }[] };
  ledger: { mode: "durable" | "file"; lastOkAt: string | null; stale: boolean; lastError: string | null; length: number };
  operatorFallback: boolean;
  unsold?: { srNo: number; name: string }[];
  lateAdded?: { srNo: number; name: string; team: string | null; priceLakh: number | null }[];
  /** Optional: absent on older servers. */
  officialSource?: {
    checkedAt: string | null;
    snapshot: { teams: number; soldRows: number } | null;
    purseDeltaLakh: Record<string, number>;
    unresolved: { name: string; reason: string }[];
    schemaVerified: boolean;
  };
}

const AUCTION_PATH = /auction|pulse|war-room|franchise|playbook|navigator|price-lab/i;
// Query keys owned by the auction and Pulse screens: all of them are recomputed server-side from the one ledger.
const AUCTION_KEY = /^(auction|war-room|pulse|recruitment-assurance|playing-xi$)/;

/** The one shared poll of the public live feed (edge-cached 2 s, so visitors never each reach the store). */
export function useLiveFeed(enabled = true) {
  return useQuery({
    queryKey: ["live-feed"],
    queryFn: () => apiGet<LiveFeedView>("/api/auction-plan/live-feed"),
    enabled,
    // Slow while nothing has started, so idle visitors do not spend store reads.
    refetchInterval: (q) => (q.state.data && (!q.state.data.auctionStarted || q.state.data.auctionCompleted) ? 10_000 : 3_000),
    refetchIntervalInBackground: false,
    staleTime: 1_500,
    placeholderData: (prev) => prev,
  });
}

/**
 * Mounted once at the app root. Polls only on auction screens; when the confirmed ledger revision changes it refetches
 * every auction query, so Pulse, the Live room, Strategy, Playbook, Navigator, Market, Sets, Price Lab and the rest show
 * the same state within one poll. Mock sessions never go through this: they live in the browser only.
 */
export function LiveAuctionSync() {
  const [path] = useLocation();
  const qc = useQueryClient();
  const on = AUCTION_PATH.test(path);
  const { data } = useLiveFeed(on);
  const seen = useRef<string | null>(null);
  useEffect(() => {
    if (!data?.officialHash) return;
    if (seen.current && seen.current !== data.officialHash) {
      void qc.invalidateQueries({ predicate: (q) => typeof q.queryKey[0] === "string" && AUCTION_KEY.test(q.queryKey[0]) });
    }
    seen.current = data.officialHash;
  }, [data?.officialHash, qc]);
  return null;
}
