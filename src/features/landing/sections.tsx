import { JoinButton } from '@/features/access/JoinButton';
import { Link } from 'react-router-dom';
import { useI18n } from '@/i18n/i18n';
import { Card, IconBadge } from './cards';
import { lk, primaryBtn, secondaryBtn } from './shared';

const FEATURES = [
  { id: 'f1', icon: '🎯' },
  { id: 'f2', icon: '💬' },
  { id: 'f3', icon: '👨‍👩‍👧' },
  { id: 'f4', icon: '▶️' },
  { id: 'f5', icon: '🎬' },
  { id: 'f6', icon: '🎛️' },
] as const;
const STEPS = ['1', '2', '3', '4'] as const;

export function FeatureGrid() {
  const { t } = useI18n();
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {FEATURES.map((f) => (
        <li key={f.id} className="flex">
          <Card className="w-full">
            <IconBadge>{f.icon}</IconBadge>
            <h3 className="text-lg font-bold">{t(lk(`${f.id}.title`))}</h3>
            <p className="text-muted text-sm leading-relaxed">{t(lk(`${f.id}.text`))}</p>
          </Card>
        </li>
      ))}
    </ul>
  );
}

export function HowSteps() {
  const { t } = useI18n();
  return (
    <>
      <ol className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
        {STEPS.map((n) => (
          <li key={n} className="flex flex-col gap-3">
            <span className="bg-accent text-bg grid size-10 place-items-center rounded-full text-lg font-extrabold">
              {n}
            </span>
            <h3 className="font-bold">{t(lk(`how.${n}.title`))}</h3>
            <p className="text-muted text-sm leading-relaxed">{t(lk(`how.${n}.text`))}</p>
          </li>
        ))}
      </ol>
      <div className="mt-10 flex flex-wrap justify-center gap-3">
        <JoinButton className={primaryBtn} />
        <Link to="/login" className={secondaryBtn}>
          {t(lk('nav.signin'))}
        </Link>
      </div>
    </>
  );
}
