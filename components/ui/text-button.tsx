import type { ComponentProps } from "react";

type Props = ComponentProps<"button"> & {
  /** Sits in a grey container. */
  contained?: boolean;
};

/** Text button; a highlighter block sweeps in behind the label on hover and press, and is there at once on keyboard focus. */
export function TextButton({ children, className = "", type = "button", contained, ...props }: Props) {
  return (
    <button
      {...props}
      type={type}
      className={`group relative isolate cursor-pointer outline-none transition duration-160 ease-out active:scale-97 ${contained ? "h-11 overflow-hidden rounded-full bg-surface px-5 text-lead text-label" : "text-body text-ink"} ${className}`}
    >
      {/* The delay keeps the fill in place while a finished step fades out. */}
      <span
        aria-hidden
        className={`absolute -z-10 bg-highlight transition-transform duration-200 ease-out group-focus-visible:duration-0 in-[[inert]]:delay-300 ${
          contained
            ? // A pill the size of the button slides in, so its leading edge is round. Quicker out than in.
              "inset-0 -translate-x-[101%] rounded-full group-hover:translate-x-0 group-hover:duration-300 group-focus-visible:translate-x-0 group-active:translate-x-0"
            : "inset-x-0 -inset-y-px origin-left scale-x-0 group-hover:scale-x-100 group-focus-visible:scale-x-100 group-active:scale-x-100"
        }`}
      />
      {children}
    </button>
  );
}
