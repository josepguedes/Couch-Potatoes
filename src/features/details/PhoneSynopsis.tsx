import { useState } from 'react';

/** The story in three lines; a tap shows all of it. */
export function PhoneSynopsis({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  return (
    <button
      type="button"
      onClick={() => setOpen((v) => !v)}
      aria-expanded={open}
      className={`text-text/85 hidden text-left text-[15px] leading-relaxed ${open ? 'phone:block' : 'phone:line-clamp-3'}`}
    >
      {text}
    </button>
  );
}
