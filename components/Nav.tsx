"use client";

import { List, X } from "@phosphor-icons/react";
import { useState, type ReactNode } from "react";
import { site } from "@/lib/site";

export function Nav({ brand }: { brand: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <header
      className="sticky top-0 z-40 border-b border-line bg-page"
      onKeyDown={(e) => { if (e.key === "Escape") setOpen(false); }}
    >
      <div className="wrap flex h-16 items-center justify-between gap-6">
        <a href="#top" aria-label={`${site.name}, back to top`}>{brand}</a>
        <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
          {site.nav.map((l) => (
            <a key={l.href} href={l.href} className="rounded-control px-3 py-2 text-[0.9375rem] text-body transition-colors hover:bg-sunken hover:text-ink">{l.label}</a>
          ))}
          <a href="#simulator" className="btn btn-primary ml-3 min-h-10 py-2 text-[0.9375rem]">Try the simulator</a>
        </nav>
        <button
          type="button"
          className="-mr-2 grid size-11 place-items-center rounded-control text-ink hover:bg-sunken md:hidden"
          aria-expanded={open}
          aria-controls="menu"
          aria-label={open ? "Close menu" : "Open menu"}
          onClick={() => setOpen(!open)}
        >
          {open ? <X size={22} aria-hidden="true" /> : <List size={22} aria-hidden="true" />}
        </button>
      </div>
      <nav id="menu" aria-label="Mobile" hidden={!open} className="border-t border-line bg-page md:hidden">
        <div className="wrap flex flex-col py-3" onClick={() => setOpen(false)}>
          {site.nav.map((l) => (
            <a key={l.href} href={l.href} className="py-3 text-lg text-ink">{l.label}</a>
          ))}
          <a href="#simulator" className="btn btn-primary my-3">Try the simulator</a>
        </div>
      </nav>
    </header>
  );
}
