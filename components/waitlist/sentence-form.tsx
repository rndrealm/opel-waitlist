"use client";

import { useRef, useState, type KeyboardEvent, type Ref } from "react";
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
    split: (v) =>
      [0, 3, 6].map((at) =>
        v
          .padEnd(9)
          .slice(at, at + 3)
          .trim(),
      ),
    join: (parts) =>
      parts
        .map((p) => p.padEnd(3))
        .join("")
        .trimEnd(),
  },
};

type Props = {
  keys: DetailKey[];
  values: Details;
  onChange: (key: DetailKey, value: string) => void;
  onSend: () => void;
  invalid: DetailKey | null;
  locked: boolean;
  /** Their place in line, said right after the name. */
  position: { before: string; value: string; after: string };
  positionRef: Ref<HTMLSpanElement>;
};

/** Zero-width text: takes no room, but keeps an empty cell on the line of the sentence. */
const BASELINE = "\u200b";

/** The rounded container every blank, and the number, sits in. */
const CONTAINER = "relative px-[0.16em] whitespace-nowrap";
const Container = () => (
  <span aria-hidden className="absolute inset-x-0 inset-y-[0.09em] -z-10 rounded-[0.16em] bg-blank" />
);

/**
 * Details as a fill-in sentence: "I’m [name], number [08] on the list. Write to me at [email address] or call [phone number]."
 * An empty blank is one input ("email address"); typing opens it into its parts.
 */
export function SentenceForm({ keys, values, onChange, onSend, invalid, locked, position, positionRef }: Props) {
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
      const joined = CODEC[key].join(updated);
      onChange(key, joined);
      if (focus) focusPart(key, ...focus);
      // Emptied from a later part: the blank closes, leaving only the first.
      else if (!joined && index > 0) focusPart(key, 0, "end");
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
      const { completion } = partsOf(BLANKS.email)[index];
      if (completion && clean !== completion && completion.startsWith(clean)) {
        parts[index] = completion;
        return set(parts, [index, "end"]);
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
        className="isolate max-w-[min(100vw-3rem,900px)] text-center text-balance text-title text-ink outline-none"
      >
        {keys.map((key, blankIndex) => {
          const blank = BLANKS[key];
          const parts = CODEC[key].split(values[key]);
          const valid = DETAIL_VALID[key](values[key]);
          const empty = !values[key];
          const multi = parts.length > 1 && !empty;
          let partIndex = 0;
          return (
            // A line per blank, so the sentence doesn't break elsewhere as one grows.
            <span key={key} className="block">
              {blank.before}{" "}
              <span className="whitespace-nowrap">
                <span
                  role={multi ? "group" : undefined}
                  aria-label={multi ? blank.label : undefined}
                  // A press beside the text lands on the part being filled.
                  onMouseDown={(e) => {
                    if (e.target instanceof HTMLInputElement || locked) return;
                    e.preventDefault();
                    focusPart(key, Math.max(0, parts.findLastIndex(Boolean)), "end");
                  }}
                  onAnimationEnd={(e) => e.target === e.currentTarget && setShaking(null)}
                  className={`inline-grid items-baseline justify-items-start align-baseline ${CONTAINER} ${
                    shaking === key ? "animate-shake" : ""
                  }`}
                >
                  <Container />
                  {/* Holds the placeholder's width while empty, then eases shut: from there the container grows with the text. */}
                  <span
                    aria-hidden
                    className="invisible col-start-1 row-start-1 grid h-0 self-start transition-[grid-template-columns] duration-300 ease-out"
                    style={{ gridTemplateColumns: empty ? "1fr" : "0fr" }}
                  >
                    <span className="min-w-0 overflow-hidden">{blank.placeholder}</span>
                  </span>
                  <span className="col-start-1 row-start-1 inline-flex min-w-[1.6em] items-baseline">
                    {blank.layout.map((item, i) => {
                      if (typeof item === "string") {
                        // Appears once typing gets past it.
                        const reached = parts.slice(partIndex).some(Boolean) || editing === `${key}-${partIndex}`;
                        if (empty || !reached) return null;
                        return (
                          <span key={i} aria-hidden className="whitespace-pre text-blank-text">
                            {item}
                          </span>
                        );
                      }
                      const index = partIndex++;
                      if (empty && index > 0) return null;
                      const value = parts[index];
                      return (
                        <span key={i} className="relative inline-grid">
                          {/* As wide as its text, with room for the caret. */}
                          <span aria-hidden className="invisible col-start-1 row-start-1 min-w-[0.08em] whitespace-pre">
                            {empty ? blank.placeholder : value || BASELINE}
                          </span>
                          <input
                            ref={(el) => {
                              (inputs.current[key] ??= [])[index] = el;
                            }}
                            value={value}
                            onChange={(e) => change(key, index, e.target.value)}
                            onKeyDown={(e) => onKeyDown(e, key, index, blankIndex)}
                            onFocus={() => setEditing(`${key}-${index}`)}
                            onBlur={() => setEditing(null)}
                            readOnly={locked}
                            type={blank.type === "email" ? "text" : blank.type}
                            inputMode={blank.type === "tel" ? "numeric" : blank.type === "email" ? "email" : "text"}
                            autoComplete={item.autoComplete ?? "off"}
                            autoCapitalize={key === "name" ? "words" : "off"}
                            spellCheck={false}
                            autoFocus={blankIndex === 0 && index === 0}
                            enterKeyHint={blankIndex === keys.length - 1 ? "send" : "next"}
                            placeholder={empty ? blank.placeholder : ""}
                            aria-label={(!empty && item.label) || blank.label}
                            aria-required
                            aria-invalid={attempted && !valid ? true : undefined}
                            aria-describedby={error && invalid === key ? "details-error" : undefined}
                            className="absolute inset-0 w-full font-display bg-transparent p-0 normal-case text-blank-text caret-ink outline-none placeholder:text-blank-placeholder"
                          />
                        </span>
                      );
                    })}
                  </span>
                </span>
                {blankIndex === keys.length - 1 ? "." : blank.after}
              </span>
              {key === "name" && (
                <>
                  {" "}
                  {position.before}{" "}
                  <span className={`inline-block text-blank-text ${CONTAINER}`}>
                    <Container />
                    <span ref={positionRef} className="inline-block">
                      {position.value}
                    </span>
                  </span>{" "}
                  {position.after}
                </>
              )}
            </span>
          );
        })}
      </form>

      {/* Said, not shown: the shake and the focus point at the blank. The nbsp toggle re-announces a repeated error. */}
      <p id="details-error" role="alert" className="sr-only">
        {error && `${error}${attempts % 2 ? "\u00a0" : ""}`}
      </p>
    </div>
  );
}
