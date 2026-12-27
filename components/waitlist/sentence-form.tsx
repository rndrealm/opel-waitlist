"use client";

import { Fragment, useRef, useState, type KeyboardEvent } from "react";
import { BLANKS, type Blank, type Part } from "@/lib/constants";
import { DETAIL_VALID, type DetailKey, type Details } from "@/lib/waitlist-api";

const partsOf = (blank: Blank) => blank.layout.filter((p): p is Part => typeof p !== "string");

/** Stored value ⇄ one string per input. */
const CODEC: Record<DetailKey, { split: (v: string) => string[]; join: (parts: string[]) => string }> = {
  name: { split: (v) => [v], join: ([v]) => v },
  // Split at the first @ and last dot: ada | opal.co | uk
  email: {
    split: (v) => {
      if (!v) return ["", "", ""];
      const at = v.indexOf("@");
      if (at < 0) return [v, "", ""];
      const rest = v.slice(at + 1);
      const dot = rest.lastIndexOf(".");
      return dot < 0 ? [v.slice(0, at), rest, ""] : [v.slice(0, at), rest.slice(0, dot), rest.slice(dot + 1)];
    },
    join: (parts) => (parts.some(Boolean) ? `${parts[0]}@${parts[1]}.${parts[2]}` : ""),
  },
  // A space per missing digit: "42 923" → 42 | 923 | ""
  phone: {
    split: (v) => [0, 3, 6].map((at) => v.padEnd(9).slice(at, at + 3).trim()),
    join: (parts) => parts.map((p) => p.padEnd(3)).join("").trimEnd(),
  },
};

type Props = {
  keys: DetailKey[];
  values: Details;
  onChange: (key: DetailKey, value: string) => void;
  onSend: () => void;
  invalid: DetailKey | null;
  locked: boolean;
};

/**
 * Details as a fill-in sentence: "I’m [name], write to me at [jon]@[email].[com] or call ([123]) [000]-[000]."
 * A part keeps its placeholder width while edited, so typing doesn't reflow the sentence.
 */
export function SentenceForm({ keys, values, onChange, onSend, invalid, locked }: Props) {
  const form = useRef<HTMLFormElement>(null);
  const inputs = useRef<Partial<Record<DetailKey, (HTMLInputElement | null)[]>>>({});
  const [shaking, setShaking] = useState<DetailKey | null>(null);
  /** Flag invalid blanks only after a failed Send. */
  const [attempted, setAttempted] = useState(false);
  const [attempts, setAttempts] = useState(0);
  /** Focused name/email part, e.g. "email-1". */
  const [editing, setEditing] = useState<string | null>(null);

  const input = (key: DetailKey, index: number) => inputs.current[key]?.[index] ?? null;

  /** Focus after React renders the new value. */
  const focusPart = (key: DetailKey, index: number, at: "start" | "end") =>
    requestAnimationFrame(() => {
      const el = input(key, index);
      if (!el) return;
      el.focus();
      const pos = at === "start" ? 0 : el.value.length;
      el.setSelectionRange(pos, pos);
    });

  const attemptSend = () => {
    if (!invalid) {
      onSend();
      // Off the soon-locked input, but not to <body>, so assistive tech keeps its place.
      form.current?.focus({ preventScroll: true });
      return;
    }
    setAttempted(true);
    setAttempts((n) => n + 1);
    const parts = CODEC[invalid].split(values[invalid]);
    const short = partsOf(BLANKS[invalid]).findIndex((part, i) => parts[i].trim().length < part.min);
    input(invalid, Math.max(0, short))?.focus();
    // Restart the shake without remounting (keeps focus).
    setShaking(null);
    requestAnimationFrame(() => setShaking(invalid));
  };

  /** One part changed → all parts. Handles @ / . jumps, paste and autofill. */
  const change = (key: DetailKey, index: number, next: string) => {
    const parts = CODEC[key].split(values[key]);
    const set = (updated: string[], focus?: [number, "start" | "end"]) => {
      onChange(key, CODEC[key].join(updated));
      if (focus) focusPart(key, ...focus);
    };

    if (key === "name") return set([next]);

    if (key === "phone") {
      const digits = next.replace(/\D/g, "");
      if (digits.length <= 3) {
        const advance = digits.length === 3 && parts[index].length < 3 && index < 2;
        parts[index] = digits;
        return set(parts, advance ? [index + 1, "start"] : undefined);
      }
      // Paste / autofill: spill into the following boxes.
      for (let i = index, d = digits; i < 3; i++, d = d.slice(3)) parts[i] = d.slice(0, 3);
      const last = Math.min(2, index + Math.ceil(digits.length / 3) - 1);
      return set(parts, [last, "end"]);
    }

    const clean = next.replace(/\s/g, "");
    if (index === 0 && clean.includes("@")) {
      const [local, ...rest] = clean.split("@");
      // Typed "@" → jump; whole address → fill all.
      if (!rest.join("")) return set([local, parts[1], parts[2]], [1, "start"]);
      const whole = CODEC.email.split(clean);
      return set(whole, [whole[2] ? 2 : 1, "end"]);
    }
    // Space bar: finishes the ending ("" or "c" → "com"), otherwise moves on to the next part.
    if (/\s$/.test(next) && clean === parts[index]) {
      const { placeholder } = partsOf(BLANKS.email)[index];
      if (index === 2 && clean !== placeholder && placeholder.startsWith(clean)) {
        parts[2] = placeholder;
        return set(parts, [2, "end"]);
      }
      const following = keys[keys.indexOf(key) + 1];
      if (clean && index < 2) focusPart(key, index + 1, "end");
      else if (clean && following) focusPart(following, 0, "end");
      return;
    }
    const value = clean.replace(/@/g, "");
    if (index === 1 && value.includes(".")) {
      const dot = value.lastIndexOf(".");
      const ending = value.slice(dot + 1);
      return set([parts[0], value.slice(0, dot), ending || parts[2]], [2, ending ? "end" : "start"]);
    }
    if (index === 2 && value.includes(".")) {
      // "co." → domain becomes "opal.co", ending restarts.
      const dot = value.lastIndexOf(".");
      return set([parts[0], `${parts[1]}.${value.slice(0, dot)}`, value.slice(dot + 1)]);
    }
    parts[index] = value;
    return set(parts);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>, key: DetailKey, index: number, blankIndex: number) => {
    const el = e.currentTarget;
    const count = partsOf(BLANKS[key]).length;
    const atStart = el.selectionStart === 0 && el.selectionEnd === 0;
    const atEnd = el.selectionStart === el.value.length && el.selectionEnd === el.value.length;

    if (e.key === "Enter") {
      e.preventDefault();
      const next = keys[blankIndex + 1];
      if (next) input(next, 0)?.focus();
      else attemptSend();
    } else if (e.key === "Backspace" && atStart && index > 0) {
      e.preventDefault();
      // Phone deletes across boxes, like one number.
      if (key === "phone") {
        const parts = CODEC.phone.split(values.phone);
        parts[index - 1] = parts[index - 1].slice(0, -1);
        onChange(key, CODEC.phone.join(parts));
      }
      focusPart(key, index - 1, "end");
    } else if (e.key === "ArrowLeft" && atStart && index > 0) {
      e.preventDefault();
      focusPart(key, index - 1, "end");
    } else if (e.key === "ArrowRight" && atEnd && index < count - 1) {
      e.preventDefault();
      focusPart(key, index + 1, "start");
    }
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
        className="isolate max-w-[min(100vw-3rem,900px)] text-center text-balance text-[clamp(28px,4.2vw,48px)] leading-[1.25] font-bold text-ink outline-none"
      >
        {keys.map((key, blankIndex) => {
          const blank = BLANKS[key];
          const parts = CODEC[key].split(values[key]);
          const valid = DETAIL_VALID[key](values[key]);
          const multi = parts.length > 1;
          let partIndex = 0;
          return (
            <Fragment key={key}>
              {blankIndex > 0 && " "}
              {blank.before}{" "}
              <span className="whitespace-nowrap">
                <span
                  role={multi ? "group" : undefined}
                  aria-label={multi ? blank.label : undefined}
                  onAnimationEnd={(e) => e.target === e.currentTarget && setShaking(null)}
                  className={`relative inline-flex items-baseline align-baseline whitespace-nowrap ${
                    shaking === key ? "animate-shake" : ""
                  }`}
                >
                  {blank.layout.map((item, i) => {
                    if (typeof item === "string") {
                      // No "@" in the empty sentence; it appears once the address reaches the domain.
                      const hidden =
                        item === "@" && !(parts[0] && (parts[1] || parts[2] || editing === `${key}-1`));
                      return (
                        <span
                          key={i}
                          aria-hidden
                          className={`whitespace-pre transition-opacity duration-200 ${hidden ? "opacity-0" : ""}`}
                        >
                          {item}
                        </span>
                      );
                    }
                    const index = partIndex++;
                    const value = parts[index];
                    return (
                      <span key={i} className="relative inline-grid">
                        <span
                          aria-hidden
                          className={`absolute -inset-x-[0.06em] inset-y-[0.08em] -z-10 origin-left bg-highlight transition-transform duration-300 ease-out ${
                            value ? "scale-x-100" : "scale-x-0"
                          }`}
                        />
                        {/* Width = max(sizers): placeholder while empty or edited, else the text. */}
                        <span aria-hidden className="invisible col-start-1 row-start-1 whitespace-pre normal-case">
                          {!value || key === "phone" || editing === `${key}-${index}` ? item.placeholder : value}
                        </span>
                        <span aria-hidden className="invisible col-start-1 row-start-1 whitespace-pre normal-case">
                          {value}
                        </span>
                        <input
                          ref={(el) => {
                            (inputs.current[key] ??= [])[index] = el;
                          }}
                          value={value}
                          onChange={(e) => change(key, index, e.target.value)}
                          onKeyDown={(e) => onKeyDown(e, key, index, blankIndex)}
                          onFocus={() => key !== "phone" && setEditing(`${key}-${index}`)}
                          onBlur={() => setEditing(null)}
                          readOnly={locked}
                          type={blank.type === "email" ? "text" : blank.type}
                          inputMode={blank.type === "tel" ? "numeric" : blank.type === "email" ? "email" : "text"}
                          autoComplete={item.autoComplete ?? "off"}
                          autoCapitalize={key === "name" ? "words" : "off"}
                          spellCheck={false}
                          autoFocus={blankIndex === 0 && index === 0}
                          // Drop the default ~20ch width; the sizers decide.
                          size={1}
                          enterKeyHint={blankIndex === keys.length - 1 ? "send" : "next"}
                          placeholder={item.placeholder}
                          aria-label={item.label ?? blank.label}
                          aria-required
                          aria-invalid={attempted && !valid ? true : undefined}
                          aria-describedby={error && invalid === key ? "details-error" : undefined}
                          className="col-start-1 row-start-1 w-full min-w-0 font-display bg-transparent p-0 normal-case text-ink caret-ink outline-none placeholder:text-gray-2"
                        />
                      </span>
                    );
                  })}
                </span>
                {blankIndex === keys.length - 1 ? "." : blank.after}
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
