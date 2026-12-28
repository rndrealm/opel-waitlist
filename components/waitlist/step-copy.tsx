import type { ReactNode } from "react";

type Copy = { title: string; line: string };

type Props = {
  id?: string;
  /** Keyed copy that cross-fades as `active` changes. */
  copy: Record<string, Copy>;
  active: string;
  visible: boolean;
  action: ReactNode;
  /** Nothing left to do: the action leaves and the copy shown now sits in its place. */
  final?: boolean;
};

/** ms: a beat for the last step to clear, then between lines. */
const ENTER_AT = 120;
const STAGGER = 50;

/**
 * Bottom-anchored title, line and action for one step. Several can share one grid cell and
 * cross-fade: the lines stagger in with a blur, then the action, which stays put as the copy changes.
 */
export function StepCopy({ id, copy, active, visible, action, final = false }: Props) {
  return (
    <div inert={!visible} className="col-start-1 row-start-1 flex flex-col items-center gap-[min(28px,4svh)] self-end">
      <div className="grid">
        {Object.entries(copy).map(([key, { title, line }]) => {
          const shown = visible && key === active;
          return (
            <p
              key={key}
              id={shown ? id : undefined}
              // Focusable from script only, so a step can hand focus to its copy.
              tabIndex={shown && id ? -1 : undefined}
              aria-hidden={!shown}
              className={`col-start-1 row-start-1 self-end outline-none ${shown ? "" : "pointer-events-none"} ${final && shown ? "translate-y-[calc(min(28px,4svh)+2.75rem)]" : ""}`}
            >
              {[
                { text: title, style: "text-display text-ink" },
                { text: line, style: "mt-1 text-lead text-muted" },
              ].map(({ text, style }, i) => (
                <span
                  key={i}
                  className={`block text-balance ${style} transition ease-out ${shown ? "duration-500" : "translate-y-1.5 leave"}`}
                  // Lines follow one another in, and leave together.
                  style={{ transitionDelay: shown ? `${ENTER_AT + i * STAGGER}ms` : undefined }}
                >
                  {text}{" "}
                </span>
              ))}
            </p>
          );
        })}
      </div>
      <div
        inert={final}
        className={`transition ease-out ${visible && !final ? "duration-500" : "leave"}`}
        style={{ transitionDelay: visible && !final ? `${ENTER_AT + 2 * STAGGER}ms` : undefined }}
      >
        {action}
      </div>
    </div>
  );
}
