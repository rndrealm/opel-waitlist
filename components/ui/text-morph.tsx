"use client";

import { useEffect, useState } from "react";

const OUT_MS = 450;
const IN_MS = 450;
const IN_DELAY_MS = 120;
const STAGGER_MS = 6;
const EASE = "cubic-bezier(0.65, 0, 0.35, 1)";
const TOTAL_MS = IN_DELAY_MS + IN_MS + 60 * STAGGER_MS;

type Op = { char: string; kind: "keep" | "add" | "remove" };

/** Character diff via longest common subsequence: shared letters are kept, the rest added/removed. */
function diff(a: string, b: string): Op[] {
  const dp = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);

  const ops: Op[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      ops.push({ char: a[i++], kind: "keep" });
      j++;
    } else if (j >= b.length || (i < a.length && dp[i + 1][j] >= dp[i][j + 1])) {
      ops.push({ char: a[i++], kind: "remove" });
    } else {
      ops.push({ char: b[j++], kind: "add" });
    }
  }
  return ops;
}

const show = (c: string) => (c === " " ? "\u00a0" : c);

/**
 * Text that morphs when `text` changes: letters both strings share stay and slide
 * into place, the others shrink away or grow in, so the line stretches or contracts.
 */
export function TextMorph({ text }: { text: string }) {
  const [morph, setMorph] = useState({ from: text, to: text });

  // New text: start a morph from whatever was last targeted (adjusting state during render).
  if (text !== morph.to) setMorph({ from: morph.to, to: text });

  const morphing = morph.from !== morph.to;

  useEffect(() => {
    if (!morphing) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = setTimeout(() => setMorph({ from: morph.to, to: morph.to }), reduced ? 0 : TOTAL_MS);
    return () => clearTimeout(timer);
  }, [morphing, morph.to]);

  return (
    // Kerning/ligatures off so the settled text and the per-letter spans lay out identically.
    <span className="[font-kerning:none] [font-variant-ligatures:none]">
      <span className="sr-only">{text}</span>
      <span aria-hidden>
        {morphing
          ? diff(morph.from, morph.to).map((op, i) =>
              op.kind === "keep" ? (
                <span key={`${morph.to}-${i}`}>{show(op.char)}</span>
              ) : (
                <span
                  key={`${morph.to}-${i}`}
                  className="inline-grid"
                  style={{
                    animation:
                      op.kind === "remove"
                        ? `morph-out ${OUT_MS}ms ${EASE} ${i * STAGGER_MS}ms both`
                        : `morph-in ${IN_MS}ms ${EASE} ${IN_DELAY_MS + i * STAGGER_MS}ms both`,
                  }}
                >
                  {/* clip only horizontally so descenders aren't cut */}
                  <span className="min-w-0 [overflow-x:clip]">{show(op.char)}</span>
                </span>
              ),
            )
          : morph.to}
      </span>
    </span>
  );
}
