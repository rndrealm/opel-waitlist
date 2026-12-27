/** Small ring spinner, one line of button text tall; takes the surrounding text color. */
export function Spinner({ className = "" }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={`block size-4 animate-spin rounded-full border-[1.5px] border-current border-t-transparent ${className}`}
    />
  );
}
