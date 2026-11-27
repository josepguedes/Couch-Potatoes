import { useI18n } from '@/i18n/i18n';
import { passwordStrength } from '@/features/auth/passwordStrength';

const COLORS = ['', 'bg-red-500', 'bg-orange-400', 'bg-yellow-300', 'bg-emerald-400'];

/** Four bars that fill as the password gets stronger. */
export function StrengthMeter({ password }: { password: string }) {
  const { t } = useI18n();
  const score = passwordStrength(password);
  if (!password) return null;
  return (
    <div className="flex items-center gap-3" aria-live="polite">
      <div className="flex flex-1 gap-1.5" aria-hidden>
        {[1, 2, 3, 4].map((n) => (
          <span key={n} className="bg-border h-1.5 flex-1 overflow-hidden rounded-full">
            <span
              className={`block h-full rounded-full transition-all duration-500 ${COLORS[score]} ${
                n <= score ? 'w-full' : 'w-0'
              }`}
            />
          </span>
        ))}
      </div>
      <span className="text-muted w-14 text-right text-xs">
        {t(`auth.strength.${score}` as 'auth.strength.1')}
      </span>
    </div>
  );
}
