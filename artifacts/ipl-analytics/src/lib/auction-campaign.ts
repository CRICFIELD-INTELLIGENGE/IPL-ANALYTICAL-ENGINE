import { useMemo } from "react";
import { useLiveFeed } from "./live-auction-sync";
import { usePulseAuction } from "./pulse-auction";

export type AuctionCampaignMode = "pre" | "live" | "post" | "disabled";

const OVERRIDE_KEY = "cf-auction-campaign-override";
const VALID_MODES = new Set<AuctionCampaignMode>(["pre", "live", "post", "disabled"]);

export function readCampaignOverride(): AuctionCampaignMode | null {
  if (typeof window === "undefined") return null;
  try {
    const param = new URLSearchParams(window.location.search).get("campaign");
    if (param && VALID_MODES.has(param as AuctionCampaignMode)) {
      return param as AuctionCampaignMode;
    }
    const stored = localStorage.getItem(OVERRIDE_KEY);
    if (stored && VALID_MODES.has(stored as AuctionCampaignMode)) {
      return stored as AuctionCampaignMode;
    }
  } catch {
    /* storage blocked */
  }
  return null;
}

export function setCampaignOverride(mode: AuctionCampaignMode | null) {
  if (typeof window === "undefined") return;
  try {
    if (mode) localStorage.setItem(OVERRIDE_KEY, mode);
    else localStorage.removeItem(OVERRIDE_KEY);
    window.dispatchEvent(new Event("cricfield-campaign-mode"));
  } catch {
    /* storage blocked */
  }
}

export function useAuctionCampaign() {
  const override = readCampaignOverride();
  const liveFeed = useLiveFeed(override !== "disabled");
  const pulse2027 = usePulseAuction(2027);

  const mode: AuctionCampaignMode = useMemo(() => {
    if (override) return override;
    if (liveFeed.data?.auctionCompleted || pulse2027.intel?.auctionCompleted) return "post";
    if (
      liveFeed.data?.auctionStarted ||
      pulse2027.intel?.auctionStarted ||
      Boolean(pulse2027.intel?.onBlockIntel) ||
      pulse2027.model.sold > 0
    ) {
      return "live";
    }
    return "pre";
  }, [override, liveFeed.data?.auctionCompleted, liveFeed.data?.auctionStarted, pulse2027.intel?.auctionCompleted, pulse2027.intel?.auctionStarted, pulse2027.intel?.onBlockIntel, pulse2027.model.sold]);

  return {
    mode,
    active: mode !== "disabled",
    override,
    liveFeed,
    pulse2027,
  };
}
