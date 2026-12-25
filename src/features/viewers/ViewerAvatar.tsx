import { Avatar } from '@/components/Avatar';
import { useAuth } from '@/features/auth/auth-context';
import { AVATAR_VIEWBOX, avatarInner, readViewerAvatars, type AvatarId } from './avatars';

/** One of the ready-made pictures. `className` gives the size. */
export function AvatarArt({ id, className = '' }: { id: AvatarId; className?: string }) {
  return (
    <svg
      viewBox={AVATAR_VIEWBOX}
      aria-hidden
      className={`shrink-0 rounded-full ${className}`}
      // Our own constants (avatars.ts), never user input.
      dangerouslySetInnerHTML={{ __html: avatarInner(id) }}
    />
  );
}

/** A viewer's picture, or the initials when none was chosen. */
export function ViewerAvatar({
  viewer,
  className = 'size-11',
  letters = 'text-sm',
}: {
  viewer: { id: string; name: string };
  className?: string;
  /** Size of the initials. */
  letters?: string;
}) {
  const { user } = useAuth();
  const id = readViewerAvatars(user?.user_metadata)[viewer.id];
  return id ? (
    <AvatarArt id={id} className={className} />
  ) : (
    <Avatar name={viewer.name} size="own" className={`${className} ${letters}`} />
  );
}
