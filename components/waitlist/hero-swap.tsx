"use client";

import { useEffect } from "react";
import type { NumberDials } from "@/hooks/use-number-dials";
import type { Glyph } from "./digit-field";

const EASE = "var(--ease-out)";

type Text = string | Glyph[];
const toGlyphs = (text: Text): Glyph[] => (typeof text === "string" ? [...text].map((char) => ({ char })) : text);
const toString = (text: Text) => (typeof text === "string" ? text : text.map((g) => g.char).join(""));

type Props = {
  from: Text;
  to: Text;
  timing: NumberDials["change"];
  /** ms: wait after the swap before `onDone`. */ hold?: number;
  /** At the size of a heading instead of the hero. */ small?: boolean;
  onDone?: () => void;
};

/**
 * Swaps one line of hero text for another. Glyphs render in the same `hero-slot`
 * cells as the digit field, so the handoff is invisible; both lines share a grid
 * cell and animate on mount with CSS keyframes: the old line fades and blurs out while
 * the new one sharpens in, slightly overlapped.
 */
export function HeroSwap({ from, to, timing, hold = 0, onDone }: Props) {
  const total = timing.delay + timing.in + hold;
  useEffect(() => {
    if (!onDone) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = setTimeout(onDone, reduced ? 0 : total);
    return () => clearTimeout(timer);
  }, [onDone, total]);

  return (
    <div className="relative grid justify-items-center text-hero">
      <span className="sr-only">{toString(to)}</span>
      <Line glyphs={toGlyphs(from)} animation={`hero-blur-out ${timing.out}ms ${EASE} both`} />
      <Line glyphs={toGlyphs(to)} animation={`hero-blur-in ${timing.in}ms ${EASE} ${timing.delay}ms both`} />
    </div>
  );
}

function Line({ glyphs, animation }: { glyphs: Glyph[]; animation: string }) {
  return (
    <span aria-hidden className="col-start-1 row-start-1 flex" style={{ animation }}>
      {glyphs.map((g, i) => (
        <span key={i} className={`hero-slot ${g.muted ? "text-gray-2" : ""}`}>
          {g.char === " " ? "\u00a0" : g.char}
        </span>
      ))}
    </span>
  );
}
