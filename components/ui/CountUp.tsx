"use client";

import { animate, useInView, useReducedMotion } from "motion/react";
import { useEffect, useRef } from "react";

/** Counts from 0 to a real result when it scrolls into view. Used only for published figures. */
export function CountUp({ value, decimals = 0, prefix = "", suffix = "" }: { value: number; decimals?: number; prefix?: string; suffix?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const seen = useInView(ref, { once: true, amount: 0.6 });
  const reduce = useReducedMotion();
  const final = `${prefix}${value.toFixed(decimals)}${suffix}`;
  useEffect(() => {
    const el = ref.current;
    if (!seen || reduce || !el) return;
    const controls = animate(0, value, {
      duration: 1.1,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (v) => { el.textContent = `${prefix}${v.toFixed(decimals)}${suffix}`; },
    });
    return () => { controls.stop(); el.textContent = final; };
  }, [seen, reduce, value, decimals, prefix, suffix, final]);
  return <span ref={ref}>{final}</span>;
}
