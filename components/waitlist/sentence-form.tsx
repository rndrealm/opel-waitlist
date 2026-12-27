"use client";

import { Fragment, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { DETAIL_VALID, type DetailKey, type Details } from "@/lib/waitlist-api";
import { PHONE_FORMAT } from "./digit-field";

type Blank = {
  key: DetailKey;
  placeholder: string;
  /** Sentence text before this blank. */
  before: string;
  /** Punctuation glued to the end of the blank so it never wraps onto its own line. */
  after?: string;
  type: "text" | "email" | "tel";
  autoComplete: string;
  label: string;
  /** Shown (and announced) when Send is pressed while this blank is invalid. */
  error: string;
};

const BLANKS: Record<DetailKey, Blank> = {
  name: {
    key: "name",
    before: "i’m",
    after: ",",
    placeholder: "name",
    type: "text",
    autoComplete: "name",
    label: "Your name",
    error: "Add your name.",
  },
  email: {
    key: "email",
    before: "write to me at",
    placeholder: "hello@email.com",
    type: "email",
    autoComplete: "email",
    label: "Your email",
    error: "That email doesn’t look right.",
  },
  phone: {
    key: "phone",
    before: "or call",
    placeholder: "(123) 000-000",
    type: "tel",
    autoComplete: "tel-national",
    label: "Your phone number",
    error: "Add all 9 digits of your phone number.",
  },
};

/** "(423) 92" — digits laid into the phone format, literals shown once typing reaches past them. */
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

type Props = {
  keys: DetailKey[];
  values: Details;
  onChange: (key: DetailKey, value: string) => void;
  onSend: () => void;
  /** First invalid field, or null — Send focuses and shakes it. */
  invalid: DetailKey | null;
  locked: boolean;
};

/**
 * Details as one sentence with inline blanks: "i’m [name], write to me at [email] or call [phone]."
 * Blanks size to their content and reflow with the text; a filled blank gets the highlighter mark.
 */
export function SentenceForm({ keys, values, onChange, onSend, invalid, locked }: Props) {
  const form = useRef<HTMLFormElement>(null);
  const inputs = useRef<Partial<Record<DetailKey, HTMLInputElement | null>>>({});
  const [shaking, setShaking] = useState<DetailKey | null>(null);
  /** Set by a Send attempt with an invalid blank: from then on invalid blanks are flagged. */
  const [attempted, setAttempted] = useState(false);
  /** Counts failed attempts so a repeated error is announced again. */
  const [attempts, setAttempts] = useState(0);

  const firstKey = keys[0];
  useEffect(() => {
    inputs.current[firstKey]?.focus();
  }, [firstKey]);

  // Once sending starts, move focus off the locked blank (no blinking caret) onto the form
  // itself — not <body>, so keyboard and screen reader users keep their place.
  useEffect(() => {
    if (locked) form.current?.focus({ preventScroll: true });
  }, [locked]);

  const attemptSend = () => {
    if (!invalid) return onSend();
    setAttempted(true);
    setAttempts((n) => n + 1);
    inputs.current[invalid]?.focus();
    // Restart the shake without remounting the input (that would drop focus).
    setShaking(null);
    requestAnimationFrame(() => setShaking(invalid));
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>, index: number) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    // Enter moves to the next blank; on the last one it sends.
    const next = keys[index + 1];
    if (next) inputs.current[next]?.focus();
    else attemptSend();
  };

  const error = attempted && invalid ? BLANKS[invalid].error : "";

  return (
    <div className="relative">
      <form
        ref={form}
        id="details"
        aria-label="Your details"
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
          const display = key === "phone" ? formatPhone(raw) : raw;
          const valid = DETAIL_VALID[key](raw);
          const filled = display.length > 0;
          return (
            <Fragment key={key}>
              {index > 0 && " "}
              {blank.before}{" "}
              {/* nowrap keeps the blank and its trailing punctuation on one line */}
              <span className="whitespace-nowrap">
                <span
                  onAnimationEnd={(e) => e.target === e.currentTarget && setShaking(null)}
                  className={`relative inline-grid align-baseline whitespace-nowrap ${shaking === key ? "animate-shake" : ""}`}
                >
                  {/* Highlighter mark as soon as the blank has text; validity only gates Send. */}
                  <span
                    aria-hidden
                    className={`absolute -inset-x-[0.06em] inset-y-[0.08em] -z-10 origin-left bg-highlight transition-transform duration-300 ease-out ${
                      filled ? "scale-x-100" : "scale-x-0"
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
                    // size=1 drops the input's built-in ~20ch width so the sizer span decides.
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
                {index === keys.length - 1 ? "." : blank.after}
              </span>
            </Fragment>
          );
        })}
      </form>

      {/* Visible + announced error after a failed Send; the nbsp toggle re-announces a repeat. */}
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
