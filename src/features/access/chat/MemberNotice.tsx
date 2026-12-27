import { useLocation } from 'react-router-dom';
import { ChatNotice } from './ChatNotice';
import { useMyUnread } from './hooks';

/** The notice inside the app, clear of the phone's tabs and never over a video. */
export function MemberNotice() {
  const { pathname } = useLocation();
  const { unread } = useMyUnread();
  if (!unread || pathname === '/chat') return null;
  return (
    <ChatNotice className="bottom-[calc(5rem+env(safe-area-inset-bottom))] md:bottom-4 [.cp-playing_&]:hidden" />
  );
}
