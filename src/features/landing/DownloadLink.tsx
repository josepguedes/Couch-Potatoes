import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { loginPath } from '@/features/auth/redirect';
import { useDownloadAccess } from './useDownloadAccess';

/** A download button: the file for approved members, sign-in or the notice for everyone else. */
export function DownloadLink({
  href,
  className,
  children,
}: {
  href: string;
  className?: string;
  children: ReactNode;
}) {
  const access = useDownloadAccess();
  if (access === 'member') {
    return (
      <a href={href} className={className}>
        {children}
      </a>
    );
  }
  return (
    <Link to={access === 'guest' ? loginPath('/download') : '/download'} className={className}>
      {children}
    </Link>
  );
}
