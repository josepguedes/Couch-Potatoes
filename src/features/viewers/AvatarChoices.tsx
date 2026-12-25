import type { ReactNode } from 'react';
import { useI18n } from '@/i18n/i18n';
import { AVATAR_IDS, type AvatarId } from './avatars';
import { AvatarArt } from './ViewerAvatar';

/** The ready-made pictures, to click on. */
export function AvatarChoices({
  value,
  onPick,
  disabled,
  before,
}: {
  value?: AvatarId | null;
  onPick: (id: AvatarId) => void;
  disabled?: boolean;
  /** An extra first choice. */
  before?: ReactNode;
}) {
  const { t } = useI18n();
  return (
    <ul
      aria-label={t('viewers.avatar')}
      className="grid w-full grid-cols-[repeat(auto-fill,minmax(4.25rem,1fr))] justify-items-center gap-3 gap-y-4"
    >
      {before && <li>{before}</li>}
      {AVATAR_IDS.map((id, i) => (
        <li key={id}>
          <button
            type="button"
            disabled={disabled}
            aria-pressed={value === id}
            aria-label={`${t('viewers.avatar')} ${i + 1}`}
            onClick={() => onPick(id)}
            className={choiceClass(value === id)}
          >
            <AvatarArt id={id} className="size-16" />
          </button>
        </li>
      ))}
    </ul>
  );
}

// eslint-disable-next-line react-refresh/only-export-components -- shared with the extra choice
export const choiceClass = (on: boolean) =>
  `block rounded-full transition-[transform,box-shadow,opacity] duration-200 hover:scale-110 active:scale-95 disabled:opacity-50 ${
    on ? 'ring-3 ring-white ring-offset-3 ring-offset-black' : 'opacity-85 hover:opacity-100'
  }`;
