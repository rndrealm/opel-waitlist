import Image from "next/image";

export function SiteNav({ visible, onLogoClick }: { visible: boolean; onLogoClick: () => void }) {
  return (
    <nav
      inert={!visible}
      className={`absolute inset-x-0 top-0 z-10 flex items-center justify-between p-6 transition-opacity duration-500 ease-out lg:p-10 ${visible ? "delay-300" : "opacity-0"}`}
    >
      <button type="button" onClick={onLogoClick} aria-label="Opal Electronics — start over" className="cursor-pointer">
        <Image src="/opal-logo.svg" alt="Opal Electronics" width={90.1313} height={27.7228} loading="eager" />
      </button>
      <button type="button" className="cursor-pointer text-body-2 text-neutral-950">
        Menu
      </button>
    </nav>
  );
}
