// Which matrix row a purchase really belongs to: nationality, role, bowling type and batting hand must all match the row's label.
export interface SlotPlayer { overseas: boolean; specialism: string; bowlingStyle?: string | null; battingHand?: string | null; arOrientation?: string | null }

export function fitsSlot(label: string, p: SlotPlayer): boolean {
  const l = label.toLowerCase();
  if (/\boverseas\b|\bos\b/.test(l) && !p.overseas) return false;
  if (/\bindian\b/.test(l) && p.overseas) return false;
  if (/\blhb\b|left-handed/.test(l) && !/^l/i.test(p.battingHand ?? "")) return false;
  if (/four flexible|depth & wk/.test(l)) return true; // an open-ended depth bucket

  const style = (p.bowlingStyle ?? "").toLowerCase();
  const paces = /fast|medium/.test(style), spins = /spin|orthodox|unorthodox|leg|chinaman/.test(style) && !paces;
  const ar = p.specialism === "ALL-ROUNDER", bowler = p.specialism === "BOWLER";
  const wantsPace = /pac|fast|seam|hardik|jansen|holder/.test(l), wantsSpin = /spin|krunal|jadeja/.test(l);
  const styleOk = (!wantsPace && !wantsSpin) || (wantsPace && paces) || (wantsSpin && spins);
  const batting = p.specialism === "BATTER" || p.specialism === "WICKETKEEPER" || (ar && p.arOrientation === "batting-first");

  if (/all-rounder|\bar\b|krunal|jadeja|hardik|jansen|holder/.test(l)) {
    // "finisher / pace AR" and "hitter / batting AR" also take a specialist batter.
    if (/(finisher|finishing|hitter)[^/]*\//.test(l) && batting && !ar) return true;
    return ar && styleOk;
  }
  if (/wrist/.test(l) && !/leg|unorthodox|chinaman|wrist/.test(style)) return false;
  // Openers are specialist batters or keepers, never an all-rounder.
  if (/open(er|ing)/.test(l) && !/all-rounder|\bar\b/.test(l)) return p.specialism === "BATTER" || p.specialism === "WICKETKEEPER";
  if (wantsPace || wantsSpin || /bowler/.test(l)) return (bowler || (ar && p.arOrientation === "bowling-first")) && styleOk;
  if (/wicketkeeper/.test(l)) return p.specialism === "WICKETKEEPER";
  return batting;
}

/** How many players one row can hold. */
export const slotSize = (label: string) => (/2 slots|pace pair/i.test(label) ? 2 : /four flexible/i.test(label) ? 4 : 1);
