import Image from "next/image";
import { TextButton } from "@/components/ui/text-button";

export function SiteNav({ visible, onLogoClick }: { visible: boolean; onLogoClick: () => void }) {
  return (
    <nav
      inert={!visible}
      className={`absolute inset-x-0 top-0 z-10 flex items-center justify-between p-6 transition-opacity ease-out lg:p-10 ${visible ? "delay-300 duration-500" : "opacity-0 duration-250"}`}
    >
      <button type="button" onClick={onLogoClick} aria-label="Opal Electronics — start over" className="cursor-pointer">
        <Image src="/opal-logo.svg" alt="" width={90.1313} height={27.7228} loading="eager" />
      </button>
      <TextButton className="after:absolute after:-inset-3.5">Menu</TextButton>
    </nav>
  );
}
