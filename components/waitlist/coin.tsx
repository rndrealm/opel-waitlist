"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import { useCallback, useState, useSyncExternalStore, type RefObject } from "react";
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

/** Still image of the coin at rest. Size it with a 6:7 box. */
function CoinStill({ className }: { className: string }) {
  return (
    <div className={`relative overflow-hidden ${className}`}>
      <Image
        src="/dime.png"
        alt=""
        width={398}
        height={398}
        loading="eager"
        className="absolute top-0 left-0 h-full w-[116.67%] max-w-none"
      />
    </div>
  );
}

type Props = {
  digits: number;
  /** The code is complete: the coin becomes the bud. */
  rewarded: boolean;
  /** The details are sent: the buds go into their case. */
  packed: boolean;
  /** On the opening screen the coin is the speaker of the bud in `landingSlot`; after that, it sits in the header. */
  landing: boolean;
  landingSlot: RefObject<HTMLElement | null>;
};

/**
 * The dime: turns a little with each digit entered, becomes the bud once `rewarded`.
 * On the first visit it opens the page: full screen, then it becomes the speaker of an earbud.
 * Shows a still image until the 3D model is ready, and keeps it for reduced motion or if the model can't load.
 */
export function Coin({ digits, rewarded, packed, landing, landingSlot }: Props) {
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
  const fade =
    "transition-opacity duration-300 " + (landing ? "opacity-0" : showModel ? "opacity-0 delay-300 duration-0" : "");

  return (
    <>
      <div className={`intro-image absolute inset-x-0 top-0 flex justify-center ${fade}`}>
        <div
          className={`absolute top-[min(140px,18svh)] -translate-y-1/2 transition-opacity duration-500 ${rewarded ? "opacity-0" : ""}`}
        >
          <CoinStill className="h-[98px] w-[84px]" />
        </div>
        <Image
          src="/dime-bud.webp"
          alt=""
          width={432}
          height={432}
          className={`absolute top-[min(140px,18svh)] h-[min(160px,20svh)] w-auto -translate-y-1/2 transition-opacity duration-500 ${rewarded && !packed ? "" : "opacity-0"}`}
        />
        {rewarded && (
          <Image
            src="/dime-case.webp"
            alt=""
            width={831}
            height={380}
            loading="eager"
            className={`absolute top-[48svh] h-auto w-[min(416px,75vw,47svh)] max-w-none -translate-y-1/2 transition-opacity delay-300 duration-700 ${packed ? "" : "opacity-0"}`}
          />
        )}
      </div>

      {!reducedMotion && (
        <div
          aria-hidden
          // Hides the still image on the landing screen.
          data-coin-live={showModel || undefined}
          className={`pointer-events-none absolute inset-0 transition-opacity duration-300 ${showModel ? "" : "opacity-0"}`}
        >
          <CoinModel
            digits={digits}
            rewarded={rewarded}
            packed={packed}
            landing={landing}
            landingSlot={landingSlot}
            onReady={onReady}
          />
        </div>
      )}
    </>
  );
}
