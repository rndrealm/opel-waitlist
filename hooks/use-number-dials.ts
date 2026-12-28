import { useDialKit } from "dialkit";

type Actions = { typeCode: () => void; clear: () => void; shake: () => void; swap: () => void };

/**
 * Every setting of the number animations, tunable from the DialKit panel in development.
 * These defaults are what ships: Save in the panel writes new ones here. Times are in ms.
 */
export function useNumberDials(actions: Actions) {
  return useDialKit(
    "Numbers",
    {
      typeCode: { type: "action", label: "Type a code" },
      clear: { type: "action", label: "Clear" },
      shake: { type: "action", label: "Wrong code" },
      swap: { type: "action", label: "Swap invite and phone" },
      // A digit arriving. Rise and blur are shares of the digit's size.
      digit: {
        duration: [420, 0, 800, 10],
        rise: [0.1, -0.6, 0.6, 0.01],
        blur: [0.06, 0, 0.3, 0.01],
        scale: [0.96, 0.5, 1.5, 0.01],
      },
      // Glide: how long the caret, and the row around it, take to move along.
      caret: { blink: [1100, 200, 2000, 50], glide: [320, 0, 800, 10] },
      // Wrong code. Distance is in px.
      error: { duration: [400, 100, 1000, 10], distance: [10, 0, 30, 1] },
      // Invite to phone, and code to result: the old line leaves, and the new one starts after `delay`.
      change: { out: [250, 0, 1000, 10], in: [500, 0, 1500, 10], delay: [120, 0, 800, 10], blur: [0.06, 0, 0.3, 0.01] },
      // The bud turning with each digit. Lower damping wobbles more; whole turns end where they began.
      bud: { turns: [1, 0, 3, 1], stiffness: [70, 20, 400, 5], damping: [14, 2, 40, 1] },
    },
    { id: "numbers", onAction: (action) => actions[action as keyof Actions]?.() },
  );
}

export type NumberDials = ReturnType<typeof useNumberDials>;
