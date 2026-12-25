import { useState, type ImgHTMLAttributes, type ReactNode } from 'react';
import { onPhone } from '@/lib/phone';
import { isImageLoaded, markImageLoaded } from '@/lib/preload';
import { MiniPotato } from './LogoLoader';

type Props = Omit<ImgHTMLAttributes<HTMLImageElement>, 'src' | 'onLoad' | 'onError'> & {
  src: string;
  /** Size of the potato shown while loading (phones; a computer shows a quiet pulse). */
  potato?: string;
  /** In its place when it can't be loaded. */
  fallback?: ReactNode;
};

/**
 * An image that holds its place until it has loaded, then fades in.
 * Fills its parent, which must be `relative` (posters, photos, stills, backdrops).
 */
export function LoadingImage(props: Props) {
  // Keyed by source so a new image starts from the beginning again.
  return <Inner key={`${props.src}|${props.srcSet ?? ''}`} {...props} />;
}

function Inner({ src, potato = 'size-8', fallback = null, className = '', ...rest }: Props) {
  const source = { src, srcSet: rest.srcSet, sizes: rest.sizes };
  const [ready, setReady] = useState(() => isImageLoaded(source));
  // A busy connection can drop one: asked for once more before giving up.
  const [failed, setFailed] = useState(0);
  if (failed > 1) return fallback;
  return (
    <>
      {!ready &&
        (onPhone ? (
          <span aria-hidden className="absolute inset-0 grid place-items-center">
            <MiniPotato className={potato} />
          </span>
        ) : (
          <span aria-hidden className="absolute inset-0 animate-pulse bg-white/[0.04]" />
        ))}
      <img
        key={failed}
        {...rest}
        src={src}
        onLoad={() => {
          markImageLoaded(source);
          setReady(true);
        }}
        onError={() => setTimeout(() => setFailed((n) => n + 1), failed ? 0 : 1200)}
        className={`transition-[opacity,scale] duration-300 ${ready ? 'opacity-100' : 'opacity-0'} ${className}`}
      />
    </>
  );
}
