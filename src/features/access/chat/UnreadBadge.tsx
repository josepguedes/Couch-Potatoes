export function UnreadBadge({ count }: { count: number }) {
  if (!count) return null;
  return (
    <span className="bg-accent text-bg ml-1.5 inline-block min-w-5 rounded-full px-1.5 text-center text-[11px] font-bold">
      {count}
    </span>
  );
}
