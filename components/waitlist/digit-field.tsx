"use client";

import { useEffect, useRef, type CSSProperties, type HTMLAttributes } from "react";
import { DIGITS } from "@/lib/constants";

/** A character of hero text; muted renders in the placeholder gray. */
export type Glyph = { char: string; muted?: boolean };

export type DigitFormat = {
  /** Digit index, or a literal character shown between digits. */
  layout: (number | string)[];
  placeholder: string;
  label: string;
  autoComplete: string;
  inputMode: HTMLAttributes<HTMLInputElement>["inputMode"];
};

export const INVITE_FORMAT: DigitFormat = {
  layout: [0, 1, 2, " ", " ", 3, 4, 5, " ", " ", 6, 7, 8], // "123  456  789"
  placeholder: "123456789",
  label: `Invite code, ${DIGITS} digits`,
  autoComplete: "one-time-code",
  inputMode: "numeric",
};

export const PHONE_FORMAT: DigitFormat = {
  layout: ["(", 0, 1, 2, ")", " ", 3, 4, 5, "-", 6, 7, 8], // "(123) 000-000"
  placeholder: "123000000",
  label: `Phone number, ${DIGITS} digits`,
  autoComplete: "tel-national",
  inputMode: "tel",
};

/** Index of the first digit at or after `pos` (DIGITS if none) — a literal turns ink once typing passes it. */
function nextDigit(layout: DigitFormat["layout"], pos: number) {
  for (let i = pos; i < layout.length; i++) if (typeof layout[i] === "number") return layout[i] as number;
  return DIGITS;
}

/** The field as it appears on screen for a value: typed digits in ink, the rest muted. */
export function fieldGlyphs({ layout, placeholder }: DigitFormat, value: string): Glyph[] {
  return layout.map((slot, pos) =>
    typeof slot === "number"
      ? { char: value[slot] ?? placeholder[slot], muted: slot >= value.length }
      : { char: slot, muted: value.length <= nextDigit(layout, pos) },
  );
}

type Props = {
  format: DigitFormat;
  value: string;
  onChange: (value: string) => void;
  /** Request in flight — locks input and pulses the digits. */
  busy: boolean;
  /** Bump to shake the field and refocus it. */
  errorCount: number;
  /** Id of the visible error message, when there is one. */
  errorId?: string;
  describedBy?: string;
};

/**
 * Big-digit entry: the hero text is a visual-only display; a transparent input
 * layered on top handles typing, paste and autofill.
 */
export function DigitField({ format, value, onChange, busy, errorCount, errorId, describedBy }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const glyphs = fieldGlyphs(format, value);

  useEffect(() => {
    if (errorCount) input.current?.focus();
  }, [errorCount]);

  return (
    // `group` + :focus-within drives the caret in CSS — no focus state, so it's right even when
    // the browser autofocuses the input before hydration.
    <div className="group relative text-hero">
      {/* Re-keyed on each error so the shake replays; the input stays mounted (keeps focus). */}
      <div
        key={errorCount}
        aria-hidden
        className={`flex justify-center ${errorCount ? "animate-shake" : ""} ${busy ? "animate-pulse" : ""}`}
      >
        {format.layout.map((slot, pos) => {
          const { char, muted } = glyphs[pos];
          const order = { "--i": pos } as CSSProperties; // stagger for the page intro
          if (typeof slot !== "number") {
            return (
              <span key={pos} style={order} className={`hero-slot transition-colors duration-200 ${muted ? "text-gray-2" : "text-ink"}`}>
                {char === " " ? "\u00a0" : char}
              </span>
            );
          }

          // Caret sits before the next empty digit, or after the last one once the value is full.
          const caret =
            slot === value.length ? "left-0" : slot === DIGITS - 1 && value.length === DIGITS ? "right-0" : null;
          return (
            <span key={pos} style={order} className="relative hero-slot">
              {caret && !busy && (
                // Re-keyed per keystroke so the blink restarts solid while typing.
                <span
                  key={value.length}
                  className={`absolute top-[0.1em] ${caret} hidden h-[0.92em] w-[max(1.5px,0.016em)] animate-caret bg-ink group-focus-within:block`}
                />
              )}
              {/* Re-keyed so each newly typed digit pops in. */}
              <span key={`${char}-${muted}`} className={muted ? "block text-gray-2" : "block animate-digit-in text-ink"}>
                {char}
              </span>
            </span>
          );
        })}
      </div>

      <input
        ref={input}
        autoFocus
        value={value}
        onChange={(e) => onChange(e.target.value)}
        readOnly={busy}
        inputMode={format.inputMode}
        autoComplete={format.autoComplete}
        pattern="[0-9]*"
        aria-label={format.label}
        aria-describedby={[errorId, describedBy].filter(Boolean).join(" ") || undefined}
        aria-invalid={errorId ? true : undefined}
        aria-busy={busy || undefined}
        className="absolute inset-0 cursor-text text-base opacity-0 outline-none"
      />
    </div>
  );
}
