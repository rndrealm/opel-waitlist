"use client";

import { Fragment, useRef, useState, type KeyboardEvent } from "react";
import { BLANKS } from "@/lib/constants";
import { DETAIL_VALID, type DetailKey, type Details } from "@/lib/waitlist-api";
import { PHONE_FORMAT } from "./digit-field";

/** "(423) 92": digits laid into the phone format, literals shown once typing passes them. */
function formatPhone(digits: string) {
  let out = "";
  for (const slot of PHONE_FORMAT.layout) {
    if (typeof slot === "number") {
      if (slot >= digits.length) break;
      out += digits[slot];
    } else out += slot;
  }
  // Drop trailing literals so backspace never gets stuck on them.
  return digits.length ? out.replace(/[^\d]+$/, "") : "";
}

/** A value as its blank shows it. */
export const displayValue = (key: DetailKey, value: string) => (key === "phone" ? formatPhone(value) : value);

type Props = {
  keys: DetailKey[];
  values: Details;
  onChange: (key: DetailKey, value: string) => void;
  onSend: () => void;
  invalid: DetailKey | null;
  locked: boolean;
  /** Sent: filler words fade out and the values hide, handing over to the card. */
  handoff?: boolean;
  /** Values the card carries off (hidden for its flight); the rest fade with the filler. */
  carried?: DetailKey[];
};

/**
 * Details as a fill-in sentence: "i’m [name], write to me at [email] or call [phone]."
 * Blanks size to their content; a filled blank gets the highlighter mark.
 */
export function SentenceForm({ keys, values, onChange, onSend, invalid, locked, handoff = false, carried = [] }: Props) {
  const form = useRef<HTMLFormElement>(null);
  const inputs = useRef<Partial<Record<DetailKey, HTMLInputElement | null>>>({});
  const [shaking, setShaking] = useState<DetailKey | null>(null);
  /** Flag invalid blanks only after a failed Send. */
  const [attempted, setAttempted] = useState(false);
  const [attempts, setAttempts] = useState(0);

  const attemptSend = () => {
    if (!invalid) {
      onSend();
      // Off the soon-locked input, but not to <body>, so assistive tech keeps its place.
      form.current?.focus({ preventScroll: true });
      return;
    }
    setAttempted(true);
    setAttempts((n) => n + 1);
    inputs.current[invalid]?.focus();
    // Restart the shake without remounting (keeps focus).
    setShaking(null);
    requestAnimationFrame(() => setShaking(invalid));
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>, index: number) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const next = keys[index + 1];
    if (next) inputs.current[next]?.focus();
    else attemptSend();
  };

  const error = attempted && invalid ? BLANKS[invalid].error : "";
  const filler = `transition duration-400 ease-out ${handoff ? "opacity-0 blur-[0.12em]" : ""}`;

  return (
    <div className="relative">
      <form
        ref={form}
        id="details"
        aria-label="Your details"
        aria-hidden={handoff || undefined}
        aria-busy={locked || undefined}
        tabIndex={-1}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          attemptSend();
        }}
        className="isolate max-w-[min(92vw,900px)] text-center text-balance text-[clamp(28px,4.2vw,48px)] leading-[1.25] text-ink lowercase outline-none"
      >
        {keys.map((key, index) => {
          const blank = BLANKS[key];
          const raw = values[key];
          const display = displayValue(key, raw);
          const valid = DETAIL_VALID[key](raw);
          return (
            <Fragment key={key}>
              {index > 0 && " "}
              <span className={filler}>{blank.before}</span>{" "}
              <span className="whitespace-nowrap">
                <span
                  data-blank={key}
                  onAnimationEnd={(e) => e.target === e.currentTarget && setShaking(null)}
                  className={`relative inline-grid align-baseline whitespace-nowrap ${shaking === key ? "animate-shake" : ""} ${
                    handoff ? (carried.includes(key) ? "invisible" : filler) : ""
                  }`}
                >
                  <span
                    aria-hidden
                    className={`absolute -inset-x-[0.06em] inset-y-[0.08em] -z-10 origin-left bg-highlight transition-transform duration-300 ease-out ${
                      display ? "scale-x-100" : "scale-x-0"
                    }`}
                  />
                  {/* Sizer: the blank is as wide as its text (or placeholder). */}
                  <span aria-hidden className="invisible col-start-1 row-start-1 whitespace-pre normal-case">
                    {display || blank.placeholder}
                  </span>
                  <input
                    ref={(el) => {
                      inputs.current[key] = el;
                    }}
                    value={display}
                    onChange={(e) => {
                      const next = e.target.value;
                      if (key !== "phone") return onChange(key, next);
                      const digits = next.replace(/\D/g, "");
                      // Deleting a literal ")" or "-" removes the digit before it.
                      const removedLiteral = digits === raw && next.length < display.length;
                      onChange(key, removedLiteral ? digits.slice(0, -1) : digits);
                    }}
                    onKeyDown={(e) => onKeyDown(e, index)}
                    readOnly={locked}
                    type={blank.type}
                    inputMode={blank.type === "tel" ? "tel" : blank.type === "email" ? "email" : "text"}
                    autoComplete={blank.autoComplete}
                    autoCapitalize={key === "name" ? "words" : "off"}
                    spellCheck={false}
                    autoFocus={index === 0}
                    // Drop the default ~20ch width; the sizer decides.
                    size={1}
                    enterKeyHint={index === keys.length - 1 ? "send" : "next"}
                    placeholder={blank.placeholder}
                    aria-label={blank.label}
                    aria-required
                    aria-invalid={attempted && !valid ? true : undefined}
                    aria-describedby={error && invalid === key ? "details-error" : undefined}
                    className="col-start-1 row-start-1 w-full min-w-0 bg-transparent p-0 normal-case text-ink caret-ink outline-none placeholder:text-gray-2"
                  />
                </span>
                <span className={filler}>{index === keys.length - 1 ? "." : blank.after}</span>
              </span>
            </Fragment>
          );
        })}
      </form>

      {/* The nbsp toggle re-announces a repeated error. */}
      <p
        id="details-error"
        role="alert"
        className="absolute top-full left-1/2 mt-6 -translate-x-1/2 text-center text-body-2 whitespace-nowrap text-neutral-950 lowercase"
      >
        {error && `${error}${attempts % 2 ? "\u00a0" : ""}`}
      </p>
    </div>
  );
}
