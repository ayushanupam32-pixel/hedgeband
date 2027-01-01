"use client";

import { useScroll } from "motion/react";
import { useEffect, useRef, type ReactNode } from "react";
import type { BandEngine, FrameInfo, SceneData } from "./engine";
import { TALL, type View } from "./frames";

let engine: Promise<BandEngine | null> | undefined;

const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
/** The same condition as in globals.css. A very short window has no room for text beside a moving scene. */
const moves = () => matchMedia("(prefers-reduced-motion: no-preference) and (min-height: 560px)").matches;

/** Checked before anything is downloaded. Says no when the graphics would run on the processor. */
function capable() {
  const gl = document.createElement("canvas").getContext("webgl2", { failIfMajorPerformanceCaveat: true });
  gl?.getExtension("WEBGL_lose_context")?.loseContext();
  if (!gl) throw new Error("no 3D here");
}

/** One engine for the page, loaded after the headline and button are on screen and idle. Null when this device cannot run it. */
function start(data: SceneData) {
  return (engine ??= new Promise<void>((go) => ("requestIdleCallback" in window ? requestIdleCallback(() => go(), { timeout: 1500 }) : setTimeout(go, 300)))
    .then(capable)
    .then(() => import("./engine"))
    .then(({ BandEngine }) => new BandEngine(data, matchMedia("(max-width: 767px), (pointer: coarse)").matches))
    .catch(() => {
      document.documentElement.dataset.band = "off";
      return null;
    }));
}

/**
 * A scene that follows the scroll. `children` is real text over it. The still picture is always there first, and is
 * all there is when motion is reduced, scripts are off or 3D is missing.
 */
export function BandStage({ view, data, picture, alt, eager, className, stageClass, children, onFrame }: {
  view: View;
  data: SceneData;
  /** Name of the still in public/band */
  picture: string;
  alt: string;
  eager?: boolean;
  className?: string;
  stageClass?: string;
  children?: ReactNode;
  onFrame?: (f: FrameInfo, stage: HTMLElement) => void;
}) {
  const track = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: track, offset: ["start start", "end end"] });
  const report = useRef(onFrame);
  useEffect(() => { report.current = onFrame; });

  useEffect(() => {
    const host = canvas.current, box = stage.current;
    if (!host || !box || !moves()) return;
    let gone = false, off = () => {};
    start(data).then((e) => {
      if (!e || gone) return;
      if (process.env.NODE_ENV !== "production" || location.search.includes("bandtest")) (window as unknown as { __band: BandEngine }).__band = e;
      e.add(host, view, (live) => { if (live) box.dataset.live = ""; else delete box.dataset.live; }, (f) => report.current?.(f, box));
      e.progress(host, scrollYProgress.get());
      const stop = scrollYProgress.on("change", (p) => e.progress(host, p));
      const seen = new IntersectionObserver(([entry]) => (entry.isIntersecting ? e.show(host) : e.hide(host)), { rootMargin: "10% 0px" });
      seen.observe(box);
      off = () => { stop(); seen.disconnect(); e.remove(host); };
    });
    return () => { gone = true; off(); delete box.dataset.live; };
  }, [data, view, scrollYProgress]);

  return (
    <div ref={track} className={className}>
      <div ref={stage} data-stage={view} className={stageClass}>
        <div className="band-scene" aria-hidden={alt ? undefined : true}>
          <picture>
            <source media={TALL[view]} srcSet={`${base}/band/${picture}-tall.webp`} />
            {/* eslint-disable-next-line @next/next/no-img-element -- static export, already compressed */}
            <img src={`${base}/band/${picture}.webp`} alt={alt} width={1440} height={900} loading={eager ? "eager" : "lazy"} fetchPriority={eager ? "high" : undefined} decoding="async" />
          </picture>
          <div ref={canvas} className="band-canvas" />
        </div>
        {children}
      </div>
    </div>
  );
}
