"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import { useCallback, useState, useSyncExternalStore } from "react";
import { preload } from "react-dom";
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

/**
 * The dime: turns a little with each digit entered, flips away once `tossed`.
 * On the first visit it opens the page: full screen, then into the header.
 * Shows a still image until the 3D model is ready, and keeps it for reduced motion or if the model can't load.
 */
export function Coin({ digits, tossed }: { digits: number; tossed: boolean }) {
  const reducedMotion = useReducedMotion();
  const [ready, setReady] = useState(false);
  const [swapped, setSwapped] = useState(false);
  const onReady = useCallback((introMs: number) => {
    setReady(true);
    return startIntro(introMs);
  }, []);

  // Fetch the model alongside the 3D code instead of after it.
  if (!reducedMotion) preload("/dime.glb", { as: "fetch", crossOrigin: "anonymous" });

  // Never swap mid-toss: the image finishes its own animation first.
  if (ready && !tossed && !swapped) setSwapped(true);
  const showModel = swapped && !reducedMotion;

  return (
    <>
      <div
        className={`intro-image absolute top-[77px] left-1/2 -translate-x-1/2 transition-opacity duration-300 perspective-[600px] ${showModel ? "opacity-0" : ""}`}
      >
        <div className={tossed ? "animate-coin-toss" : undefined}>
          <div className="relative h-[98px] w-[84px] overflow-hidden">
            <Image
              src="/dime.png"
              alt=""
              width={398}
              height={398}
              loading="eager"
              className="absolute top-0 left-0 h-full w-[116.67%] max-w-none"
            />
          </div>
        </div>
      </div>

      {!reducedMotion && (
        <div
          aria-hidden
          className={`pointer-events-none absolute inset-0 transition-opacity duration-300 ${showModel ? "" : "opacity-0"}`}
        >
          <CoinModel digits={digits} tossed={tossed} onReady={onReady} />
        </div>
      )}
    </>
  );
}
