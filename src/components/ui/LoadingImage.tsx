import { useState, type ImgHTMLAttributes } from 'react';
import { isImageLoaded, markImageLoaded } from '@/lib/preload';
import { MiniPotato } from './LogoLoader';

type Props = Omit<ImgHTMLAttributes<HTMLImageElement>, 'src' | 'onLoad' | 'onError'> & {
  src: string;
  /** Size of the potato shown while loading. */
  potato?: string;
};

/**
 * An image that shows a small bouncing potato until it has loaded, then fades in.
 * Fills its parent, which must be `relative` (posters, photos, stills, backdrops).
 */
export function LoadingImage(props: Props) {
  // Keyed by source so a new image starts from the potato again.
  return <Inner key={`${props.src}|${props.srcSet ?? ''}`} {...props} />;
}

function Inner({ src, potato = 'size-8', className = '', ...rest }: Props) {
  const source = { src, srcSet: rest.srcSet, sizes: rest.sizes };
  const [ready, setReady] = useState(() => isImageLoaded(source));
  const done = () => {
    markImageLoaded(source);
    setReady(true);
  };
  return (
    <>
      {!ready && (
        <span aria-hidden className="absolute inset-0 grid place-items-center">
          <MiniPotato className={potato} />
        </span>
      )}
      <img
        {...rest}
        src={src}
        onLoad={done}
        onError={done}
        className={`transition-opacity duration-300 ${ready ? 'opacity-100' : 'opacity-0'} ${className}`}
      />
    </>
  );
}
