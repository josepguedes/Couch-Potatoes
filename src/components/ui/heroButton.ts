/**
 * The action buttons over a poster or backdrop (Watch, More info, Watch later…): one
 * height, one shape, one weight, so a row of them reads as a set. 48 px tall for an easy tap.
 */
const BASE =
  'inline-flex h-12 items-center justify-center gap-2.5 rounded-full px-6 text-[15px] font-bold whitespace-nowrap select-none transition-[background-color,border-color,box-shadow,scale] duration-200 active:scale-[0.97] phone:max-md:gap-2 phone:max-md:px-3 phone:max-md:text-sm phone:max-[359px]:gap-1! phone:max-[359px]:px-2! phone:max-[359px]:text-xs! phone:[&>svg]:shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white';

export const heroButton = {
  /** The main action: solid accent. */
  primary: `${BASE} app:pl-5 app:pr-7 bg-accent text-bg shadow-lg shadow-accent/25 app:shadow-none hover:bg-accent-strong hover:shadow-accent/45`,
  /** Everything else: frosted glass that stays readable on any picture. */
  glass: `${BASE} border border-white/25 bg-black/35 text-white backdrop-blur-md app:border-transparent app:bg-white/15 app:hover:border-transparent app:hover:bg-white/25 app:backdrop-blur-xl hover:border-white/45 hover:bg-white/20`,
  /** A glass button whose state is on (e.g. already in the list). */
  glassOn: `${BASE} border border-accent bg-accent/20 text-accent backdrop-blur-md hover:bg-accent/30`,
  /** Just an icon, for what is used less (computers). */
  round:
    'grid size-12 shrink-0 place-items-center rounded-full bg-white/15 text-white backdrop-blur-xl transition-[background-color,scale] duration-200 hover:bg-white/25 active:scale-95',
  roundOn:
    'grid size-12 shrink-0 place-items-center rounded-full bg-accent text-bg transition-[background-color,scale] duration-200 hover:bg-accent-strong active:scale-95',
} as const;
