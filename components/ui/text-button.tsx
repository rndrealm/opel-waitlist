import type { ComponentProps } from "react";

/** Plain text button; on hover/focus a highlighter block sweeps in behind the label. */
export function TextButton({ children, className = "", type = "button", ...props }: ComponentProps<"button">) {
  return (
    <button
      {...props}
      type={type}
      className={`group relative isolate cursor-pointer text-body-2 text-neutral-950 outline-none ${className}`}
    >
      <span
        aria-hidden
        className="absolute inset-x-0 -inset-y-px -z-10 origin-left scale-x-0 bg-highlight transition-transform duration-200 ease-out group-hover:scale-x-100 group-focus-visible:scale-x-100"
      />
      {children}
    </button>
  );
}
