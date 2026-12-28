"use client";

import { useEffect, useRef, type HTMLAttributes } from "react";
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

/** Advance widths of Schibsted Grotesk 600 in em, measured in the browser. Update them if the hero font changes. */
// prettier-ignore
const WIDTHS: Record<string, number> = {
  "0": 0.624, "1": 0.381, "2": 0.587, "3": 0.592, "4": 0.611, "5": 0.602, "6": 0.608, "7": 0.554, "8": 0.6, "9": 0.608,
  "(": 0.333, ")": 0.333, "-": 0.473, " ": 0.227,
};

const show = (char: string) => (char === " " ? "\u00a0" : char);

/** Where the caret sits, in em from the middle of the row: before the next empty digit, or after the last. */
function caretAt({ layout }: DigitFormat, glyphs: Glyph[], typed: number) {
  const widths = glyphs.map((glyph) => WIDTHS[glyph.char]);
  const sum = (list: number[]) => list.reduce((total, width) => total + width, 0);
  const next = typed < DIGITS ? layout.indexOf(typed) : layout.length;
  return sum(widths.slice(0, next)) - sum(widths) / 2;
}

type Props = {
  format: DigitFormat;
  value: string;
  onChange: (value: string) => void;
  /** Request in flight — locks input and dims the digits. */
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
        className={`relative flex justify-center transition-opacity duration-300 ${errorCount ? "animate-shake" : ""} ${busy ? "opacity-40" : ""}`}
      >
        {format.layout.map((slot, pos) => {
          const { char, muted } = glyphs[pos];
          return (
            // The cell eases to the width of its character, so the row glides instead of jumping.
            <span
              key={pos}
              className="relative hero-slot transition-[width] duration-(--glide-ms) ease-out"
              style={{ width: `${WIDTHS[char]}em` }}
            >
              {typeof slot !== "number" ? (
                <span className={`transition-colors duration-(--digit-ms) ${muted ? "text-gray-2" : "text-ink"}`}>
                  {show(char)}
                </span>
              ) : (
                <>
                  {/* The placeholder fades out from under the typed digit. */}
                  <span
                    className={`absolute inset-0 flex justify-center text-gray-2 transition-opacity duration-(--digit-ms) ease-out ${muted ? "" : "opacity-0"}`}
                  >
                    {format.placeholder[slot]}
                  </span>
                  {/* Keyed so each newly typed digit eases in. */}
                  {!muted && (
                    <span key={char} className="absolute inset-0 flex animate-digit-in justify-center text-ink">
                      {char}
                    </span>
                  )}
                </>
              )}
            </span>
          );
        })}
        {!busy && (
          // Glides to the next empty digit, or past the last one. Measured from the middle, like the row.
          <span
            className="absolute top-[0.1em] left-1/2 hidden transition-transform duration-(--glide-ms) ease-out group-focus-within:block"
            style={{ transform: `translateX(${caretAt(format, glyphs, value.length).toFixed(3)}em)` }}
          >
            {/* Keyed per keystroke so the blink restarts solid while typing. */}
            <span key={value.length} className="block h-[0.92em] w-[max(1.5px,0.016em)] animate-caret bg-ink" />
          </span>
        )}
      </div>

      <input
        ref={input}
        id="code"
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
