// wouter's Link, with old internal URLs rewritten to their current pages (see lib/retarget.ts).
import { Link as WouterLink } from "wouter";
import type { ComponentProps } from "react";
import { retarget } from "@/lib/retarget";

export function Link(props: ComponentProps<typeof WouterLink>) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const p: any = props;
  return <WouterLink {...(typeof p.href === "string" ? { ...p, href: retarget(p.href) } : p)} />;
}
