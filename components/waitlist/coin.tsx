"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import { useCallback, useState, useSyncExternalStore } from "react";
import { preload } from "react-dom";
import type { NumberDials } from "@/hooks/use-number-dials";
import { startIntro } from "@/lib/intro";

// three.js is heavy: keep it out of the page bundle and load it after hydration.
const CoinModel = dynamic(() => import("./coin-model"), { ssr: false });

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

function subscribe(onChange: () => void) {
  const query = matchMedia(REDUCED_MOTION);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

const useReducedMotion = () =>
  useSyncExternalStore(
    subscribe,
    () => matchMedia(REDUCED_MOTION).matches,
    () => true,
  );

type Props = {
  digits: number;
  /** The code is complete: get the case ready. */
  rewarded: boolean;
  /** The details are sent: the buds go into their case. */
  packed: boolean;
  /** How the bud turns as digits are entered. */
  turn: NumberDials["bud"];
};

/**
 * The bud at the top of the page: turns a step with each digit entered, then goes into its case.
 * On the first visit a coin opens the page, full screen, and becomes the bud's speaker.
 * Shows a still image until the 3D model is ready, and keeps it for reduced motion or if the model can't load.
 */
export function Coin({ digits, rewarded, packed, turn }: Props) {
  const reducedMotion = useReducedMotion();
  const [ready, setReady] = useState(false);
  const onReady = useCallback((introMs: number) => {
    setReady(true);
    return startIntro(introMs);
  }, []);

  // Fetch the model alongside the 3D code instead of after it.
  if (!reducedMotion) {
    preload("/dime.glb", { as: "fetch", crossOrigin: "anonymous" });
    preload("/dime-bud.glb", { as: "fetch", crossOrigin: "anonymous" });
    preload("/bud-studio.webp", { as: "image", crossOrigin: "anonymous" });
  }

  const showModel = ready && !reducedMotion;
  // The image stays until the model has faded in over it, so nothing flickers.
  const fade = showModel ? "opacity-0 delay-300 duration-0" : "duration-300";

  return (
    <>
      <div className={`intro-image absolute inset-x-0 top-0 flex justify-center transition-opacity ${fade}`}>
        <Image
          src="/dime-bud.webp"
          alt=""
          width={432}
          height={432}
          loading="eager"
          className={`absolute top-[min(153px,21svh)] h-[min(115px,16svh)] w-auto -translate-y-1/2 transition-opacity duration-500 ${packed ? "opacity-0" : ""}`}
        />
        {rewarded && (
          <Image
            src="/dime-case.webp"
            alt=""
            width={804}
            height={339}
            loading="eager"
            className={`absolute top-[48svh] h-auto w-[min(442px,80vw,50svh)] max-w-none -translate-y-1/2 transition-opacity delay-300 duration-700 ${packed ? "" : "opacity-0"}`}
          />
        )}
      </div>

      {!reducedMotion && (
        <div
          aria-hidden
          className={`pointer-events-none absolute inset-0 transition-opacity duration-300 ${showModel ? "" : "opacity-0"}`}
        >
          <CoinModel digits={digits} rewarded={rewarded} packed={packed} turn={turn} onReady={onReady} />
        </div>
      )}
    </>
  );
}
