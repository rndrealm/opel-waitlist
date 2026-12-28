"use client";

import { useEffect, useRef, type RefObject } from "react";
import type { NumberDials } from "@/hooks/use-number-dials";
import type { Glyph } from "./digit-field";
import { HeroSwap } from "./hero-swap";

/** ms: how long the number stands alone, how long it takes to reach the sentence, and the hand-over there. */
const HOLD_MS = 450;
const FLY_MS = 700;
const LAND_MS = 150;

type Props = {
  from: Glyph[];
  to: string;
  timing: NumberDials["change"];
  /** The details are showing: fly into `slot`, the number's place in the sentence. */
  docked: boolean;
  slot: RefObject<HTMLElement | null>;
  onDone: () => void;
};

/** The place in line: takes over from the digits at full size, then shrinks into the details sentence. */
export function ResultNumber({ from, to, timing, docked, slot, onDone }: Props) {
  const box = useRef<HTMLDivElement>(null);

  // Not a layout effect: `slot` belongs to a later sibling, whose ref is only set after those have run.
  useEffect(() => {
    const el = box.current;
    const place = slot.current;
    if (!docked || !el || !place) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      el.style.visibility = "hidden";
      return;
    }
    const a = el.getBoundingClientRect();
    const b = place.getBoundingClientRect();
    const x = b.left + b.width / 2 - (a.left + a.width / 2);
    const y = b.top + b.height / 2 - (a.top + a.height / 2);
    const scale = parseFloat(getComputedStyle(place).fontSize) / parseFloat(getComputedStyle(el).fontSize);
    const color = getComputedStyle(place).color;

    const animations = [
      el.animate([{}, { transform: `translate(${x}px, ${y}px) scale(${scale})`, color }], {
        duration: FLY_MS,
        easing: "cubic-bezier(0.65, 0, 0.35, 1)",
        fill: "forwards",
      }),
      el.animate([{}, { opacity: 0 }], { delay: FLY_MS, duration: LAND_MS, fill: "forwards" }),
      place.animate([{ opacity: 0 }, { opacity: 1 }], { delay: FLY_MS, duration: LAND_MS, fill: "backwards" }),
    ];
    return () => animations.forEach((animation) => animation.cancel());
  }, [docked, slot]);

  return (
    <div className="pointer-events-none absolute top-1/2 left-1/2 z-10 -translate-1/2">
      <div ref={box} className="text-hero text-ink">
        <HeroSwap from={from} to={to} timing={timing} hold={HOLD_MS} onDone={onDone} />
      </div>
    </div>
  );
}
