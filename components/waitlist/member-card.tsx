"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent,
} from "react";
import { CARD } from "@/lib/constants";

// three.js is already loaded for the coin.
const loadCase = () => import("./case-model");
const CaseModel = dynamic(loadCase, { ssr: false });

/** Fetch the case's code and model early, so it's drawn by the time the card lands. */
export const preloadCard = () => loadCase().then((m) => m.preloadCase());

const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";
/** Timeline (ms) after Send: the paper, the name flying in, the photo developing, the note. */
const T = {
  paper: [250, 700],
  fly: [350, 1000],
  photo: [600, 1200],
  lines: [1000, 700],
  lineStagger: 90,
} as const;
const LANDED_MS = T.photo[0] + T.photo[1];
const TILT_DEG = 8;

const GRAIN = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0.1 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E")`;

type Props = {
  name: string;
  /** Place in line, e.g. "no. 08". */
  number: string;
};

/**
 * The printed card the details sentence turns into: the live case above a short note.
 * The name flies from its blank (`[data-blank="name"]`) into the note (FLIP), cross-fading
 * from the sentence's type to the card's. The case squeezes once landed, and on click.
 */
export function MemberCard({ name, number }: Props) {
  const card = useRef<HTMLElement>(null);
  const tilt = useRef<HTMLDivElement>(null);
  const landedAt = useRef(Infinity);
  const [squeezes, setSqueezes] = useState(0);
  const [model, setModel] = useState<"loading" | "ready" | "failed">("loading");
  const onModelReady = useCallback(() => setModel("ready"), []);
  const onModelFail = useCallback(() => setModel("failed"), []);

  // Layout effect: measure and start before the first paint, so the name never flashes at its end spot.
  useLayoutEffect(() => {
    const root = card.current!;
    root.focus({ preventScroll: true });
    landedAt.current = performance.now() + LANDED_MS;
    const squeeze = setTimeout(() => setSqueezes((n) => n + 1), LANDED_MS);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches)
      return () => clearTimeout(squeeze);

    const animations: Animation[] = [];
    const play = (
      el: Element | null,
      frames: Keyframe[],
      [delay, duration]: readonly [number, number],
    ) => {
      if (el)
        animations.push(
          el.animate(frames, {
            delay,
            duration,
            easing: EASE,
            fill: "backwards",
          }),
        );
    };

    play(
      root.querySelector("[data-paper]"),
      [{ opacity: 0, transform: "translateY(16px) scale(0.96)" }, {}],
      T.paper,
    );

    const field = root.querySelector("[data-field]");
    const source = document.querySelector('[data-blank="name"]');
    if (field && source) {
      // Invert: put the name's centre on the blank's, scaled up to the sentence's type size.
      const from = source.getBoundingClientRect();
      const to = field.getBoundingClientRect();
      const scale =
        parseFloat(getComputedStyle(source).fontSize) /
        parseFloat(getComputedStyle(field).fontSize);
      const x = from.left + from.width / 2 - (to.left + to.width / 2);
      const y = from.top + from.height / 2 - (to.top + to.height / 2);
      play(
        field,
        [
          { transform: `translate(${x}px, ${y}px) scale(${scale})` },
          { transform: "none" },
        ],
        T.fly,
      );
      // The sentence's look (sans, highlighted) hands over to the card's printed caps mid-flight.
      play(
        field.querySelector("[data-ghost]"),
        [
          { opacity: 1 },
          { opacity: 1, offset: 0.2 },
          { opacity: 0, offset: 0.65 },
        ],
        T.fly,
      );
      play(
        field.querySelector("[data-print]"),
        [{ opacity: 0 }, { opacity: 0, offset: 0.3 }, { opacity: 1 }],
        T.fly,
      );
    }

    play(
      root.querySelector("[data-photo]"),
      [{ opacity: 0, filter: "blur(6px)" }, {}],
      T.photo,
    );
    root
      .querySelectorAll("[data-line]")
      .forEach((el, i) =>
        play(
          el,
          [{ opacity: 0, filter: "blur(4px)" }, {}],
          [T.lines[0] + i * T.lineStagger, T.lines[1]],
        ),
      );

    return () => {
      clearTimeout(squeeze);
      animations.forEach((a) => a.cancel());
    };
  }, []);

  const onPointerMove = (e: PointerEvent) => {
    const el = tilt.current;
    if (
      !el ||
      performance.now() < landedAt.current ||
      e.pointerType !== "mouse"
    )
      return;
    const box = el.getBoundingClientRect();
    const px = (e.clientX - box.left) / box.width;
    const py = (e.clientY - box.top) / box.height;
    el.style.transform = `rotateX(${(0.5 - py) * TILT_DEG}deg) rotateY(${(px - 0.5) * TILT_DEG}deg)`;
  };

  return (
    <section
      ref={card}
      tabIndex={-1}
      aria-label="Your dime card"
      onPointerMove={onPointerMove}
      onPointerLeave={() => tilt.current?.style.removeProperty("transform")}
      className="outline-none perspective-[1200px]"
    >
      <div
        ref={tilt}
        className="@container relative aspect-[5/7] w-[min(78vw,340px,calc(62dvh*5/7))] transition-transform duration-500 ease-out"
      >
        {/* Paper: animated on its own, so it doesn't fade what lands on it. */}
        <div
          data-paper
          className="absolute inset-0 rounded-[0.8cqw] bg-paper shadow-[0_1px_1px_rgba(0,0,0,0.08),0_6px_12px_-4px_rgba(0,0,0,0.18),0_18px_32px_-14px_rgba(0,0,0,0.22)]"
          style={{ backgroundImage: GRAIN }}
        />

        {/* Type here, not on the container: cqw on the container itself would measure the page. */}
        <div className="absolute inset-0 isolate font-card text-[3.4cqw] tracking-[0.16em] text-neutral-950 uppercase">
          {/* Press the case to squeeze it. */}
          <div
            data-photo
            aria-hidden
            onPointerDown={() => setSqueezes((n) => n + 1)}
            className="absolute inset-x-[6%] top-[5%] h-[57%] cursor-pointer overflow-hidden bg-[#dcdcd9]"
          >
            {/* The still only stands in if WebGL or the model fails. */}
            {model === "failed" && (
              <Image
                src="/case-closed.jpg"
                alt=""
                fill
                sizes="320px"
                className="object-cover"
              />
            )}
            {/* Hidden until really drawn, then fades in with its shadow: no blank canvas, no swap. */}
            <div
              className={`absolute inset-0 transition-[opacity,filter] duration-700 ease-out ${
                model === "ready" ? "" : "opacity-0 blur-[6px]"
              }`}
            >
              <div className="absolute top-[66%] left-1/2 h-[12%] w-[62%] -translate-x-1/2 rounded-[50%] bg-black/25 blur-[10px]" />
              <div className="absolute inset-0">
                <CaseModel
                  active
                  squeeze={squeezes}
                  onReady={onModelReady}
                  onFail={onModelFail}
                />
              </div>
            </div>
          </div>

          <div className="absolute inset-x-[8%] top-[67%] text-center leading-[1.6]">
            <p className="mb-[2.4cqw] text-[4.4cqw]">
              <Field text={name} />
            </p>
            {CARD.lines(number).map((line) => (
              <p key={line} data-line>
                {line}
              </p>
            ))}
            <p data-line className="mt-[3cqw]">
              {CARD.signoff}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

/** The name in print, with the sentence's look on top of it for the handoff. */
function Field({ text }: { text: string }) {
  return (
    <span data-field className="relative inline-block whitespace-nowrap">
      <span data-print className="block leading-none">
        {text},
      </span>
      <span
        data-ghost
        aria-hidden
        className="absolute top-1/2 left-1/2 isolate -translate-1/2 font-display leading-[1.25] tracking-normal whitespace-pre text-ink normal-case opacity-0"
      >
        <span
          data-mark
          className="absolute -inset-x-[0.06em] inset-y-[0.08em] -z-10 bg-highlight"
        />
        {text}
      </span>
    </span>
  );
}
