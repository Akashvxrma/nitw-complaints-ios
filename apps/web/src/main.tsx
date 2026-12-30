import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from '@tanstack/react-router';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { restoreSession } from './features/auth/api';
import { startOutboxSync } from './features/report/outbox';
import { ApiError } from './lib/errors';
import { sessionStore, setResidence } from './lib/session';
import { ThemeProvider } from './lib/theme';
import { isNative } from './native/platform';
import { startShell } from './native/shell';
import { router } from './router';
import './styles/base.css';
import './styles/shell.css';
import './styles/plan.css';
import './styles/data.css';

/** Moved out since signing in: the session forgets the room, and /register says who can give a new one. */
const roomRequired = (error: unknown) => {
  if (error instanceof ApiError && error.code === 'ROOM_REQUIRED') setResidence(null);
};
const queryClient = new QueryClient({ queryCache: new QueryCache({ onError: roomRequired }), mutationCache: new MutationCache({ onError: roomRequired }) });

/** What one person fetched is never shown to the next. */
let reader: string | undefined;
sessionStore.subscribe(() => {
  const next = sessionStore.get().user?.id;
  if (reader && next !== reader) queryClient.clear();
  reader = next;
});
restoreSession();
startOutboxSync();
const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');

createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <RouterProvider router={router} />
      </ThemeProvider>
    </QueryClientProvider>
  </StrictMode>,
);

startShell(router);

// Development stays uncached; the built site works offline. The installed app already carries its files.
if (import.meta.env.PROD && !isNative && 'serviceWorker' in navigator) {
  void navigator.serviceWorker.register('/sw.js');
}
