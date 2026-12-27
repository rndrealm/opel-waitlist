import Image from "next/image";

export function SiteNav({ onLogoClick }: { onLogoClick: () => void }) {
  return (
    <nav className="intro-fade [--intro-delay:600ms] absolute inset-x-0 top-0 z-10 flex items-center justify-between p-10">
      <button type="button" onClick={onLogoClick} aria-label="Opal Electronics — start over" className="cursor-pointer">
        <Image src="/opal-logo.svg" alt="Opal Electronics" width={90.1313} height={27.7228} loading="eager" />
      </button>
      <button type="button" className="cursor-pointer text-body-2 text-neutral-950">
        Menu
      </button>
    </nav>
  );
}
