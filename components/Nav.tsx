"use client";

import { List, X } from "@phosphor-icons/react";
import { useEffect, useState, type ReactNode } from "react";
import { site } from "@/lib/site";

/** Which link each section belongs to. Sections left out belong to none. */
const LINK: Record<string, string> = {
  problem: "#problem", tradeoff: "#problem", approach: "#approach", simulator: "#simulator",
  results: "#results", "harder-market": "#results", method: "#method",
};

/** The link for the section a third of the way down the screen. */
function useHere() {
  const [here, setHere] = useState<string | null>(null);
  useEffect(() => {
    const sections = [...document.querySelectorAll("main > section")];
    const inside = new Set<Element>();
    const line = new IntersectionObserver(
      (entries) => {
        for (const e of entries) inside[e.isIntersecting ? "add" : "delete"](e.target);
        const at = sections.findLast((s) => inside.has(s));
        if (at) setHere(LINK[at.id] ?? null);
      },
      { rootMargin: "-33% 0px -66% 0px" },
    );
    sections.forEach((s) => line.observe(s));
    return () => line.disconnect();
  }, []);
  return (href: string) => (href === here ? "location" : undefined);
}

export function Nav({ brand }: { brand: ReactNode }) {
  const [open, setOpen] = useState(false);
  const current = useHere();
  return (
    // Takes no room in the page: the bar floats over it. Its size is --bar in globals.css.
    <header
      className="nav-wrap pointer-events-none sticky top-0 z-40 h-0"
      onKeyDown={(e) => { if (e.key === "Escape") setOpen(false); }}
    >
      <div className="nav-shell pointer-events-auto">
        <div className="nav-bar flex items-center justify-between gap-2 pl-4 pr-1 md:gap-6 md:pl-6 md:pr-2">
          <a href="#top" className="nav-brand flex" aria-label={`${site.name}, back to top`}>{brand}</a>
          <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
            {site.nav.map((l) => (
              <a key={l.href} href={l.href} aria-current={current(l.href)} className="nav-link rounded-full px-3 py-2 text-[0.9375rem] text-body transition-colors hover:bg-sunken hover:text-ink aria-[current]:text-ink">{l.label}</a>
            ))}
            <a href="#simulator" aria-current={current("#simulator")} className="btn btn-primary ml-3 min-h-10 rounded-full py-2 text-[0.9375rem]">Try the simulator</a>
          </nav>
          <a href="#simulator" aria-current={current("#simulator")} className="btn btn-primary ml-auto min-h-10 rounded-full px-3.5 py-2 text-[0.875rem] md:hidden">Try the simulator</a>
          <button
            type="button"
            className="grid size-11 shrink-0 place-items-center rounded-full text-ink hover:bg-sunken md:hidden"
            aria-expanded={open}
            aria-controls="menu"
            aria-label={open ? "Close menu" : "Open menu"}
            onClick={() => setOpen(!open)}
          >
            {open ? <X size={22} aria-hidden="true" /> : <List size={22} aria-hidden="true" />}
          </button>
        </div>
        <nav id="menu" aria-label="Mobile" hidden={!open} className="nav-menu border-t border-line md:hidden">
          <div className="flex flex-col px-5 py-3" onClick={() => setOpen(false)}>
            {site.nav.map((l) => (
              <a key={l.href} href={l.href} aria-current={current(l.href)} className="nav-link py-3 text-lg text-ink">{l.label}</a>
            ))}
            <a href="#simulator" aria-current={current("#simulator")} className="btn btn-primary my-3 rounded-full">Try the simulator</a>
          </div>
        </nav>
      </div>
    </header>
  );
}
