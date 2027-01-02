"use client";

import type { ReactNode } from "react";

/** A link to a closed panel further up the page. Opens it on the way, so the reader lands on its text. */
export function OpenLink({ to, className, children }: { to: string; className?: string; children: ReactNode }) {
  return (
    <a href={`#${to}`} className={className} onClick={() => document.getElementById(to)?.setAttribute("open", "")}>{children}</a>
  );
}
