import { useId, useState, type InputHTMLAttributes } from 'react';
import { useI18n } from '@/i18n/i18n';

type Props = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  hint?: string;
  error?: string;
};

const Eye = ({ off }: { off: boolean }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className="size-5"
    aria-hidden
  >
    <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
    <circle cx="12" cy="12" r="3" />
    {off && <path d="m4 4 16 16" />}
  </svg>
);

export function TextField({ label, hint, error, id, className = '', type, ...rest }: Props) {
  const { t } = useI18n();
  const autoId = useId();
  const inputId = id ?? autoId;
  const describedBy = error ? `${inputId}-error` : hint ? `${inputId}-hint` : undefined;
  const isPassword = type === 'password';
  const [shown, setShown] = useState(false);

  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <label htmlFor={inputId} className="text-text text-sm font-medium">
        {label}
      </label>
      <div className="relative">
        <input
          id={inputId}
          type={isPassword && shown ? 'text' : type}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={`border-border bg-surface text-text placeholder:text-muted/70 focus:border-accent aria-invalid:border-danger app:min-h-12 app:rounded-xl app:border-transparent app:bg-text/[0.07] app:px-4 app:focus:border-accent min-h-11 w-full rounded-lg border px-3 py-2 transition-[border-color,box-shadow] duration-200 focus:shadow-[0_0_0_4px_rgba(245,181,68,0.16)] focus:outline-none disabled:opacity-60 ${
            isPassword ? 'pr-11' : ''
          }`}
          {...rest}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setShown((v) => !v)}
            aria-label={t(shown ? 'auth.hidePassword' : 'auth.showPassword')}
            aria-pressed={shown}
            className="text-muted hover:text-text absolute inset-y-0 right-0 grid w-11 place-items-center rounded-r-lg"
          >
            <Eye off={shown} />
          </button>
        )}
      </div>
      {error ? (
        <p id={`${inputId}-error`} className="text-danger text-xs">
          {error}
        </p>
      ) : hint ? (
        <p id={`${inputId}-hint`} className="text-muted text-xs">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
