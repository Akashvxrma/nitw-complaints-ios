import { createRootRoute, createRoute, createRouter, lazyRouteComponent } from '@tanstack/react-router';
import { AppShell } from './components/AppShell';
import { RouteError } from './components/RouteError';
import { safeRedirect } from './features/auth/roles';
import { parseBuildingSearch } from './features/building/search';
import { FeedPage } from './features/feed/FeedPage';
import { parseFeedSearch } from './features/feed/search';
import { parseReportSearch } from './features/report/search';

const rootRoute = createRootRoute({ component: AppShell, errorComponent: RouteError });
const page = { getParentRoute: () => rootRoute, errorComponent: RouteError } as const;

// The filters live in the address, so a floor of the feed can be linked to and Back undoes a filter.
const feedRoute = createRoute({ ...page, path: '/', validateSearch: parseFeedSearch, component: FeedPage });
const authRoute = createRoute({
  ...page,
  path: '/auth',
  validateSearch: (search: Record<string, unknown>): { redirect?: string } => ({ redirect: safeRedirect(search.redirect) }),
  component: lazyRouteComponent(() => import('./features/auth/AuthPage'), 'AuthPage'),
});
const registerRoute = createRoute({ ...page, path: '/register', component: lazyRouteComponent(() => import('./features/residence/RegisterPage'), 'RegisterPage') });
// QR tags on washroom and cooler doors link to /report?place=<placeId>.
const reportRoute = createRoute({ ...page, path: '/report', validateSearch: parseReportSearch, component: lazyRouteComponent(() => import('./features/report/ReportPage'), 'ReportPage') });
const issueRoute = createRoute({ ...page, path: '/i/$issueId', component: lazyRouteComponent(() => import('./features/issue/IssuePage'), 'IssuePage') });
const buildingRoute = createRoute({ ...page, path: '/building', validateSearch: parseBuildingSearch, component: lazyRouteComponent(() => import('./features/building/BuildingPage'), 'BuildingPage') });
// Recharts ships only with this page.
const metricsRoute = createRoute({ ...page, path: '/metrics', component: lazyRouteComponent(() => import('./features/metrics/MetricsPage'), 'MetricsPage') });
const myRoomRoute = createRoute({ ...page, path: '/my-room', component: lazyRouteComponent(() => import('./features/my-room/MyRoomPage'), 'MyRoomPage') });
const scanRoute = createRoute({ ...page, path: '/scan', component: lazyRouteComponent(() => import('./features/scan/ScanPage'), 'ScanPage') });
const directoryRoute = createRoute({ ...page, path: '/directory', component: lazyRouteComponent(() => import('./features/directory/DirectoryPage'), 'DirectoryPage') });
// These pages refuse everyone else themselves; the API enforces it.
const triageRoute = createRoute({ ...page, path: '/triage', component: lazyRouteComponent(() => import('./features/triage/TriagePage'), 'TriagePage') });
const adminRoute = createRoute({ ...page, path: '/admin', component: lazyRouteComponent(() => import('./features/admin/AdminPage'), 'AdminPage') });
const adminComplaintsRoute = createRoute({ ...page, path: '/admin/complaints', component: lazyRouteComponent(() => import('./features/admin/ComplaintsPage'), 'ComplaintsPage') });
const adminRolesRoute = createRoute({ ...page, path: '/admin/roles', component: lazyRouteComponent(() => import('./features/admin/RolesPage'), 'RolesPage') });
const adminContactsRoute = createRoute({ ...page, path: '/admin/contacts', component: lazyRouteComponent(() => import('./features/admin/ContactsPage'), 'ContactsPage') });

export const router = createRouter({
  // Pages scroll inside <main>: a new page opens at its top, Back returns to where it was left.
  scrollRestoration: true,
  scrollToTopSelectors: ['#content'],
  // Pages cross over; a change of filter within a page does not.
  defaultViewTransition: { types: ({ pathChanged }) => (pathChanged ? ['page'] : false) },
  routeTree: rootRoute.addChildren([
    feedRoute, authRoute, registerRoute, reportRoute, issueRoute, buildingRoute, metricsRoute, myRoomRoute, scanRoute, directoryRoute,
    triageRoute, adminRoute, adminComplaintsRoute, adminRolesRoute, adminContactsRoute,
  ]),
});

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
