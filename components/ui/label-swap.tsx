import { TextMorph } from "./text-morph";

type Props = {
  labels: string[];
  /** Index of the label to show. */
  active: number;
  /** Loading: the label fades out and a spinner takes its place, at the same width. */
  busy?: boolean;
};

const fade = (shown: boolean) =>
  `transition-[opacity,filter] ease-out ${shown ? "delay-100 duration-250" : "opacity-0 blur-[2px] duration-150"}`;

function Spinner() {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      className="size-4 shrink-0 animate-spinner"
    >
      <circle cx="8" cy="8" r="6.5" className="opacity-15" />
      <path d="M8 1.5A6.5 6.5 0 0 1 14.5 8" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Swaps the label of a button that stays put: the width eases from one label to the other while
 * they cross-fade in the middle. A label whose own text changes morphs (TextMorph).
 */
export function LabelSwap({ labels, active, busy = false }: Props) {
  // Growing makes room before the longer label shows; shrinking waits for it to clear.
  const growing = labels[active].length === Math.max(...labels.map((label) => label.length));

  return (
    <span className="grid place-items-center whitespace-nowrap">
      {/* Invisible copies that hold the width: one column opens as the other closes. */}
      <span aria-hidden className="invisible col-start-1 row-start-1 flex">
        {labels.map((label, i) => (
          <span
            key={i}
            className="inline-grid transition-[grid-template-columns] duration-300 ease-out"
            style={{
              gridTemplateColumns: i === active ? "1fr" : "0fr",
              transitionDelay: growing ? undefined : "100ms",
            }}
          >
            <span className="min-w-0 overflow-hidden">
              <TextMorph text={label} />
            </span>
          </span>
        ))}
      </span>
      {labels.map((label, i) => (
        <span
          key={i}
          aria-hidden={i !== active || busy}
          className={`col-start-1 row-start-1 flex w-0 justify-center ${fade(i === active && !busy)}`}
        >
          {/* Never squeezed, so it stays centred while its letters morph. */}
          <span className="shrink-0">
            <TextMorph text={label} />
          </span>
        </span>
      ))}
      <span aria-hidden={!busy} className={`col-start-1 row-start-1 flex w-0 justify-center ${fade(busy)}`}>
        <Spinner />
        <span className="sr-only">Loading</span>
      </span>
    </span>
  );
}
