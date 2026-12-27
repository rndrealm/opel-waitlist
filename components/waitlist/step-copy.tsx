import type { ReactNode } from "react";

type Props = {
  id?: string;
  /** One set of lines, or several keyed sets that cross-fade as `active` changes. */
  lines: string[] | Record<string, string[]>;
  active?: string;
  visible: boolean;
  action: ReactNode;
};

/**
 * Bottom-anchored copy + action for one step. Several can share one grid cell
 * and cross-fade: lines stagger in with a blur, then the action. With keyed
 * `lines`, the copy cross-fades in place while the action stays put.
 */
export function StepCopy({ id, lines, active, visible, action }: Props) {
  const sets = Array.isArray(lines) ? { default: lines } : lines;
  const current = Array.isArray(lines) ? "default" : active;
  const longest = Math.max(...Object.values(sets).map((set) => set.length));

  return (
    <div
      inert={!visible}
      className="col-start-1 row-start-1 flex flex-col items-center gap-[min(28px,4svh)] self-end"
    >
      <div className="grid text-body-2 font-bold lowercase text-black">
        {Object.entries(sets).map(([key, set]) => {
          const shown = visible && key === current;
          return (
            <p
              key={key}
              id={shown ? id : undefined}
              // Focusable from script only, so a step can hand focus to its copy.
              tabIndex={shown && id ? -1 : undefined}
              aria-hidden={!shown}
              className="col-start-1 row-start-1 self-end outline-none"
            >
              {set.map((line, i) => (
                <span
                  key={line}
                  className="block text-balance transition duration-500 ease-out"
                  style={{
                    opacity: shown ? 1 : 0,
                    filter: shown ? "blur(0)" : "blur(6px)",
                    transform: shown ? "translateY(0)" : "translateY(8px)",
                    transitionDelay: `${shown ? 100 + i * 90 : i * 40}ms`,
                  }}
                >
                  {line}
                </span>
              ))}
            </p>
          );
        })}
      </div>
      <div
        className="transition-opacity duration-500 ease-out"
        style={{ opacity: visible ? 1 : 0, transitionDelay: `${visible ? 150 + longest * 90 : 0}ms` }}
      >
        {action}
      </div>
    </div>
  );
}
