// Section selector for a player tab. Each direct child of the tab content that has a heading is a section; pick one chip and
// only that data shows. Short sections and sections that sit side by side share one chip, so small tables don't each get a tab.
import { useEffect, useState } from "react";

interface Sec { el: HTMLElement; id: string; label: string }
interface Group { id: string; label: string; els: Sec[] }
const SMALL = 300; // px: anything shorter is merged with its neighbour

export function SectionJump({ watch }: { watch: string }) {
  const [items, setItems] = useState<{ id: string; label: string }[]>([]);
  const [sel, setSel] = useState("");

  useEffect(() => { setSel(""); }, [watch]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const scan = () => {
      const root = document.getElementById("player-tab-content");
      if (!root) return setItems([]);
      // a tab often wraps all its cards in one block: look inside until a level holds two or more sections
      const hasHead = (e: Element) => !!e.querySelector("h1, h2, h3, h4");
      let box: HTMLElement = root;
      for (let d = 0; d < 4; d++) {
        const withHead = [...box.children].filter((k) => hasHead(k) && ((k as HTMLElement).offsetParent || (k as HTMLElement).style.display === "none"));
        if (withHead.length !== 1) break;
        box = withHead[0] as HTMLElement;
      }
      const secs: Sec[] = [];
      [...box.children].forEach((c, i) => {
        const el = c as HTMLElement;
        const h = el.querySelector("h1, h2, h3, h4");
        const label = (h?.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 36);
        if (!h || label.length < 3) return;
        if (el.style.display !== "none" && !el.offsetParent) return; // not rendered
        if (el.offsetHeight > 0) { // keep measuring while visible (content may still be loading); hidden ones use the last size
          el.dataset.secH = String(el.offsetHeight);
          if (![...box.children].some((k) => (k as HTMLElement).style.display === "none")) el.dataset.secTop = String(Math.round(el.getBoundingClientRect().top + window.scrollY));
        }
        secs.push({ el, id: `s${i}`, label });
      });
      // group: same row, or short, joins the neighbour
      const groups: Group[] = [];
      secs.forEach((s) => {
        const prev = groups[groups.length - 1];
        const h = Number(s.el.dataset.secH ?? 9999), top = s.el.dataset.secTop;
        const pe = prev?.els[prev.els.length - 1].el;
        const sameRow = !!prev && !!top && pe?.dataset.secTop === top;
        const prevSmall = !!prev && prev.els.reduce((a, x) => a + Number(x.el.dataset.secH ?? 9999), 0) < SMALL;
        if (prev && (sameRow || h < SMALL || prevSmall)) { prev.els.push(s); prev.label = prev.els.length > 2 ? `${prev.els[0].label} +${prev.els.length - 1}` : `${prev.els[0].label} · ${s.label}`; }
        else groups.push({ id: s.id, label: s.label, els: [s] });
      });
      const next = groups.map(({ id, label }) => ({ id, label }));
      setItems((prev) => (prev.length === next.length && prev.every((p, i) => p.id === next[i].id && p.label === next[i].label) ? prev : next));
      const cur = root.dataset.secPick || groups[0]?.id || "all";
      const pick = groups.some((g) => g.id === cur) || cur === "all" ? cur : groups[0]?.id ?? "all";
      root.dataset.secPick = pick;
      const showAll = pick === "all" || groups.length < 2;
      groups.forEach((g) => g.els.forEach(({ el }) => {
        const on = showAll || g.id === pick;
        el.style.display = on ? "" : "none";
        // a lone section fills the row; grouped ones keep their own columns
        el.style.gridColumn = !showAll && on && g.els.length === 1 ? "1 / -1" : "";
      }));
    };
    const later = () => { clearTimeout(timer); timer = setTimeout(scan, 300); };
    const root = document.getElementById("player-tab-content");
    if (root) root.dataset.secPick = sel || "";
    later();
    const mo = new MutationObserver(later);
    if (root) mo.observe(root, { childList: true, subtree: true });
    return () => { clearTimeout(timer); mo.disconnect(); };
  }, [watch, sel]);

  if (items.length < 2) return null;
  const active = sel || items[0].id;
  return (
    <nav aria-label="Sections" className="flex flex-wrap items-center gap-1.5">
      <span className="mr-1 text-[9px] font-black uppercase tracking-widest text-white/30">Show</span>
      {[...items, { id: "all", label: "All" }].map((n) => (
        <button key={n.id} type="button" aria-pressed={active === n.id} onClick={() => setSel(n.id)}
          className={`rounded-full border px-2.5 py-1 text-[10px] font-bold transition-colors ${active === n.id ? "border-primary bg-primary/15 text-white" : "border-white/10 text-white/50 hover:text-white"}`}>{n.label}</button>
      ))}
    </nav>
  );
}
