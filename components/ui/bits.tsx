import katex from "katex";
import type { ReactNode } from "react";
import { site } from "@/lib/site";

/** Four days: on three the agent waits, on one it trades. */
export function Wordmark() {
  return (
    <span className="inline-flex items-center gap-2.5 text-[1.1875rem] font-semibold tracking-[-0.03em] text-ink">
      <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true">
        <rect x="1" y="9" width="4" height="12" rx="1" fill="var(--color-ink)" />
        <rect x="6.5" y="9" width="4" height="12" rx="1" fill="var(--color-ink)" />
        <rect x="12" y="2" width="4" height="19" rx="1" fill="var(--color-accent)" />
        <rect x="17.5" y="9" width="4" height="12" rx="1" fill="var(--color-ink)" />
      </svg>
      <span data-name>{site.name}</span>
    </span>
  );
}

/** Marks anything we don't have yet. Never replace with a guess. */
export function Pending({ children = "RESULT PENDING", large = false }: { children?: ReactNode; large?: boolean }) {
  return (
    <span className={`num whitespace-nowrap font-medium text-muted ${large ? "text-lg md:text-xl" : "text-[0.8125rem]"}`}>[{children}]</span>
  );
}

/** Adds the sub-path, when the site has one, to links such as "/paper.pdf". */
export const withBase = (href: string) => (href.startsWith("/") ? (process.env.NEXT_PUBLIC_BASE_PATH ?? "") : "") + href;

/** A link button, or a visibly disabled one while the URL is missing. */
export function LinkButton({ href, children }: { href: string | null; children: ReactNode }) {
  if (!href) {
    return (
      <span role="link" aria-disabled="true" className="btn btn-disabled">
        {children} <Pending>LINK PENDING</Pending>
      </span>
    );
  }
  return <a href={withBase(href)} className="btn btn-quiet">{children}</a>;
}

/** KaTeX, rendered at build time. */
export function Tex({ children, block = false }: { children: string; block?: boolean }) {
  const html = katex.renderToString(children, { displayMode: block, throwOnError: true, strict: "error" });
  return block ? (
    <div tabIndex={0} role="group" aria-label="Equation" className="overflow-x-auto" dangerouslySetInnerHTML={{ __html: html }} />
  ) : (
    <span dangerouslySetInnerHTML={{ __html: html }} />
  );
}
