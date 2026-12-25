import { LoadingImage } from '@/components/ui/LoadingImage';
import { avatarColor, initials, isTrustedAvatarUrl } from '@/lib/avatar';
import { env } from '@/lib/env';

const SIZES = {
  sm: 'size-8 text-xs',
  md: 'size-11 text-sm',
  lg: 'size-24 text-2xl',
  xl: 'size-32 text-4xl',
  /** The size comes in `className`. */
  own: '',
} as const;

type Props = {
  name: string;
  url?: string | null;
  size?: keyof typeof SIZES;
  className?: string;
  /** 1 shows just the first letter of the name; 2 (default) first and last. */
  letters?: 1 | 2;
};

export function Avatar({ name, url, size = 'md', className = '', letters = 2 }: Props) {
  const base = `inline-grid shrink-0 place-items-center overflow-hidden rounded-full font-semibold ${SIZES[size]} ${className}`;

  if (isTrustedAvatarUrl(url, env.supabaseUrl)) {
    return (
      <span className={`relative ${base} bg-surface-2`}>
        <LoadingImage
          src={url!}
          alt=""
          potato="size-3/5"
          loading="lazy"
          decoding="async"
          className="absolute inset-0 size-full object-cover"
        />
      </span>
    );
  }

  return (
    <span aria-hidden className={`${base} text-bg`} style={{ backgroundColor: avatarColor(name) }}>
      {letters === 1 ? [...initials(name)][0] : initials(name)}
    </span>
  );
}
