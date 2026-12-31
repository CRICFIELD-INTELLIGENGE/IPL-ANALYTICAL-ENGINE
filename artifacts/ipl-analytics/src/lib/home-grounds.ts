// Which franchise calls a ground home, matched on the ground's name. Used to default the Venues page to the
// selected team's ground and to tint a venue page with its home club's colour.
import { TEAM_REGISTRY, type TeamCode } from "@/lib/team-context";
import { vivid } from "@/lib/squad-hq-model";

const HOME: [TeamCode, RegExp][] = [
  ["CSK", /chidambaram|chepauk/], ["MI", /wankhede/], ["RCB", /chinnaswamy/], ["KKR", /eden gardens/], ["SRH", /rajiv gandhi/],
  ["RR", /sawai mansingh/], ["DC", /arun jaitley|feroz shah kotla/], ["PBKS", /mullanpur|new chandigarh|bindra|punjab cricket/],
  ["GT", /narendra modi|motera/], ["LSG", /ekana|atal bihari/],
];

/** The club that plays home games at this ground, or null for a neutral or older ground. */
export const venueHomeTeam = (name: string): TeamCode | null => {
  const n = name.toLowerCase().replace(/[.,]/g, " ");
  return HOME.find(([, re]) => re.test(n))?.[0] ?? null;
};

/** A readable colour for the venue: its home club's, blended with the club the visitor picked (80 / 20). */
export function venueTone(name: string, selected: TeamCode | null): string | null {
  const home = venueHomeTeam(name);
  const h = home ? vivid(TEAM_REGISTRY[home].accent) : null;
  const s = selected ? vivid(TEAM_REGISTRY[selected].accent) : null;
  if (h && s && home !== selected) return `color-mix(in oklab, ${h} 80%, ${s})`;
  return h ?? s;
}
