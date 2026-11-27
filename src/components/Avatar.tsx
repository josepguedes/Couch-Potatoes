import { avatarColor, initials, isTrustedAvatarUrl } from '@/lib/avatar';
import { env } from '@/lib/env';

const SIZES = {
  sm: 'size-8 text-xs',
  md: 'size-11 text-sm',
  lg: 'size-24 text-2xl',
  xl: 'size-32 text-4xl',
} as const;

type Props = {
  name: string;
  url?: string | null;
  size?: keyof typeof SIZES;
  className?: string;
};

export function Avatar({ name, url, size = 'md', className = '' }: Props) {
  const base = `inline-grid shrink-0 place-items-center overflow-hidden rounded-full font-semibold ${SIZES[size]} ${className}`;

  if (isTrustedAvatarUrl(url, env.supabaseUrl)) {
    return (
      <img src={url!} alt="" className={`${base} object-cover`} loading="lazy" decoding="async" />
    );
  }

  return (
    <span aria-hidden className={`${base} text-bg`} style={{ backgroundColor: avatarColor(name) }}>
      {initials(name)}
    </span>
  );
}
