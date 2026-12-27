"use client";

import { useEffect } from "react";
import type { Glyph } from "./digit-field";

/**
 * Same feel as the footer copy (StepCopy): the old line fades and blurs out while
 * the new one sharpens in, slightly overlapped. No movement. Timings in ms.
 */
const OUT_MS = 450;
const IN_MS = 500;
const IN_AT = 150;
const EASE = "ease-out";

type Text = string | Glyph[];
const toGlyphs = (text: Text): Glyph[] => (typeof text === "string" ? [...text].map((char) => ({ char })) : text);
const toString = (text: Text) => (typeof text === "string" ? text : text.map((g) => g.char).join(""));

/**
 * Swaps one line of hero text for another. Glyphs render in the same `hero-slot`
 * cells as the digit field, so the handoff is invisible; both lines share a grid
 * cell and animate on mount with CSS keyframes.
 */
export function HeroSwap({ from, to, onDone }: { from: Text; to: Text; onDone?: () => void }) {
  useEffect(() => {
    if (!onDone) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = setTimeout(onDone, reduced ? 0 : IN_AT + IN_MS);
    return () => clearTimeout(timer);
  }, [onDone]);

  return (
    <div className="relative grid justify-items-center text-hero">
      <span className="sr-only">{toString(to)}</span>
      <Line glyphs={toGlyphs(from)} animation={`hero-blur-out ${OUT_MS}ms ${EASE} both`} />
      <Line glyphs={toGlyphs(to)} animation={`hero-blur-in ${IN_MS}ms ${EASE} ${IN_AT}ms both`} />
    </div>
  );
}

function Line({ glyphs, animation }: { glyphs: Glyph[]; animation: string }) {
  return (
    <span aria-hidden className="col-start-1 row-start-1 flex" style={{ animation }}>
      {glyphs.map((g, i) => (
        <span key={i} className={`hero-slot ${g.muted ? "text-gray-2" : "text-ink"}`}>
          {g.char === " " ? "\u00a0" : g.char}
        </span>
      ))}
    </span>
  );
}
