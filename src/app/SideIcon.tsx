import type { ReactNode } from 'react';
import { NavIcon, type NavIconName } from '@/components/NavIcons';

/** What is inside a button of the side bar: under the pointer the icon rises and its name shows. */
export function SideIcon({ icon, name }: { icon: NavIconName; name: string }) {
  return (
    <>
      <NavIcon
        name={icon}
        className="size-6 drop-shadow-[0_1px_3px_rgb(0_0_0/0.6)] transition-[translate] duration-200 group-hover/side:-translate-y-2 group-focus-visible/side:-translate-y-2"
      />
      <SideName>{name}</SideName>
    </>
  );
}

export function SideName({ children }: { children: ReactNode }) {
  return (
    <span
      aria-hidden
      className="absolute inset-x-0 bottom-2 translate-y-1 text-center text-[0.65rem] leading-none font-semibold tracking-tight whitespace-nowrap opacity-0 transition-[opacity,translate] duration-200 group-hover/side:translate-y-0 group-hover/side:opacity-100 group-focus-visible/side:translate-y-0 group-focus-visible/side:opacity-100"
    >
      {children}
    </span>
  );
}
