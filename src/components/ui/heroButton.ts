/**
 * The action buttons over a poster or backdrop (Watch, More info, Watch later…): one
 * height, one shape, one weight, so a row of them reads as a set. 48 px tall for an easy tap.
 */
const BASE =
  'inline-flex h-12 items-center justify-center gap-2.5 rounded-full px-6 text-[15px] font-bold whitespace-nowrap select-none transition-[background-color,border-color,box-shadow,transform] duration-200 active:scale-[0.97] phone:max-md:gap-2 phone:max-md:px-3 phone:max-md:text-sm phone:max-[359px]:gap-1! phone:max-[359px]:px-2! phone:max-[359px]:text-xs! phone:[&>svg]:shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white';

export const heroButton = {
  /** The main action: solid accent. */
  primary: `${BASE} bg-accent text-bg shadow-lg shadow-accent/25 hover:bg-accent-strong hover:shadow-accent/45`,
  /** Everything else: frosted glass that stays readable on any picture. */
  glass: `${BASE} border border-white/25 bg-black/35 text-white backdrop-blur-md hover:border-white/45 hover:bg-white/20`,
  /** A glass button whose state is on (e.g. already in the list). */
  glassOn: `${BASE} border border-accent bg-accent/20 text-accent backdrop-blur-md hover:bg-accent/30`,
} as const;
