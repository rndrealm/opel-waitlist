import Image from "next/image";
import { useEffect, useRef, type RefObject } from "react";
import { TextButton } from "@/components/ui/text-button";
import { COPY } from "@/lib/constants";

type Props = {
  visible: boolean;
  onEnter: () => void;
  /** Where the 3D bud sits on this screen; the model measures this element. */
  coinSlot: RefObject<HTMLDivElement | null>;
};

/** Opening screen. Stays mounted so the copy can blur away while the coin leaves the bud for the header. */
export function Landing({ visible, onEnter, coinSlot }: Props) {
  const enter = useRef<HTMLButtonElement>(null);
  const left = useRef(false);

  // Coming back via the logo: the logo is gone, so hand focus to Enter.
  useEffect(() => {
    if (!visible) left.current = true;
    else if (left.current) enter.current?.focus({ preventScroll: true });
  }, [visible]);

  // Nothing has focus on first load, so Enter anywhere on this screen means "Enter".
  useEffect(() => {
    if (!visible) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Enter" || e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
      // Leave Enter alone on anything that already handles it (the Enter button itself, the logo, dev tools).
      if (e.target instanceof Element && e.target.closest("button, a, input, textarea, select, [contenteditable]")) return;
      e.preventDefault();
      onEnter();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [visible, onEnter]);

  return (
    <section
      inert={!visible}
      aria-labelledby="landing-title"
      className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center text-neutral-950"
    >
      {/* Never transformed: the 3D bud reads its position from here. */}
      <div ref={coinSlot} className="aspect-square h-[min(128px,20svh)] shrink-0 lg:h-[min(144px,20svh)]">
        <Image
          src="/dime-bud.webp"
          alt=""
          width={432}
          height={432}
          loading="eager"
          className={`intro-image h-full w-full transition-opacity duration-300 group-has-data-coin-live/page:opacity-0 group-has-data-coin-live/page:delay-300 group-has-data-coin-live/page:duration-0 ${visible ? "" : "opacity-0"}`}
        />
      </div>

      <div
        className={`flex flex-col items-center transition duration-500 ease-out ${visible ? "" : "-translate-y-2 opacity-0 blur-[6px]"}`}
      >
        <h2 id="landing-title" className="intro-fade mt-[min(32px,6svh)] text-display font-bold lg:mt-[min(52px,6svh)]">
          {COPY.landingTitle.map((line) => (
            <span key={line} className="block">
              {line}{" "}
            </span>
          ))}
        </h2>
        <p className="intro-fade mt-[min(40px,7svh)] text-body-2 font-bold [--intro-delay:150ms] lg:mt-[min(60px,7svh)]">
          {COPY.landing.map((line) => (
            <span key={line} className="block text-balance">
              {line}{" "}
            </span>
          ))}
        </p>
        <div className="intro-fade mt-[min(16px,3svh)] flex min-h-11 items-center [--intro-delay:300ms] lg:mt-[min(24px,3svh)]">
          {/* The pseudo-element widens the click area without growing the highlight. */}
          <TextButton ref={enter} onClick={onEnter} className="after:absolute after:-inset-3.5">
            Enter
          </TextButton>
        </div>
      </div>
    </section>
  );
}
