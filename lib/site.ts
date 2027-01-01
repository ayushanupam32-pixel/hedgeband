/** Product name and links. Set a link to null to show it as [LINK PENDING]. */
export const site = {
  name: "Hedgeband",
  title: "Hedgeband: option hedging that knows when a trade is worth it",
  description:
    "A research project on deep reinforcement learning for option hedging when every trade has a cost. Try the interactive simulator.",
  project: "Deep Reinforcement Learning for Cost-Efficient Option Hedging Under Transaction Costs",
  /**
   * The live address, including any sub-path, e.g. "https://example.com" or
   * "https://name.github.io/repo". Shared links need it to find their picture.
   */
  url: "https://hedgeband.vercel.app" as string | null,
  /** False asks search engines not to list the site. Anyone with the link can still open it. */
  searchable: false as boolean,
  links: {
    paper: "/paper.pdf" as string | null,
    code: "https://github.com/ayushanupam32-pixel/hedgeband" as string | null,
  },
  nav: [
    { href: "#problem", label: "Problem" },
    { href: "#approach", label: "Approach" },
    { href: "#results", label: "Results" },
    { href: "#method", label: "Method" },
  ],
  disclaimer: "Research results from simulated and historical prices. Not investment advice.",
} as const;

/** Drawn by app/og.png/route.tsx. */
export const shareImage = {
  url: "/og.png",
  width: 1200,
  height: 630,
  alt: `${site.name}. Stay hedged. Trade only when it’s worth it. A chart of shares held: the classic method adjusts every day, the agent far less often.`,
};
