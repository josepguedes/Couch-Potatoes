import { createContext, useContext } from 'react';
import type { Viewer } from '@/lib/database.types';

export type ViewerState = {
  viewers: Viewer[];
  /** The viewer using the app right now (null until the list has loaded). */
  active: Viewer | null;
  /** True when this session hasn't picked who is watching yet. */
  needsPick: boolean;
  pick: (id: string) => void;
  /** Go back to "Who's watching?". */
  switchViewer: () => void;
  loading: boolean;
};

export const ViewerContext = createContext<ViewerState | null>(null);

export function useViewers(): ViewerState {
  const ctx = useContext(ViewerContext);
  if (!ctx) throw new Error('useViewers must be used inside <ViewerProvider>');
  return ctx;
}

/** The id of the viewer using the app, or null while it loads. */
export function useActiveViewerId(): string | null {
  return useContext(ViewerContext)?.active?.id ?? null;
}

export const viewerKeys = { all: (userId: string) => ['viewers', userId] as const };
