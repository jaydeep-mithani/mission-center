import { createRootRoute, createRoute, createRouter } from "@tanstack/react-router";
import { AppShell } from "./components/AppShell";
import { AcquirePage } from "./pages/AcquirePage";
import { ErrorPage } from "./pages/ErrorPage";
import { HangarPage, parseHangarTab } from "./pages/HangarPage";
import { HqPage } from "./pages/HqPage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { PrivacyPage } from "./pages/PrivacyPage";
import { RecordPage, parseRecordView, type RecordView } from "./pages/RecordPage";
import { ShelfPage } from "./pages/ShelfPage";

const rootRoute = createRootRoute({ component: AppShell, notFoundComponent: NotFoundPage });

const hqRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  component: HqPage,
  staticData: { needsPlayer: true },
});

const hangarRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/hangar",
  component: HangarPage,
  staticData: { needsPlayer: true },
  validateSearch: (search: Record<string, unknown>) => ({ tab: parseHangarTab(search.tab) }),
});

const acquireRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/acquire",
  component: AcquirePage,
});

const shelfRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/acquire/$shelf",
  component: ShelfPage,
});

const recordRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/record",
  component: RecordPage,
  staticData: { needsPlayer: true },
  validateSearch: (search: Record<string, unknown>): { view?: Exclude<RecordView, "stats"> } => {
    const view = parseRecordView(search.view);
    return view ? { view } : {};
  },
});

const privacyRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/privacy",
  component: PrivacyPage,
});

const routeTree = rootRoute.addChildren([
  hqRoute,
  hangarRoute,
  acquireRoute,
  shelfRoute,
  recordRoute,
  privacyRoute,
]);

export const router = createRouter({
  routeTree,
  defaultPreload: "intent",
  defaultErrorComponent: ErrorPage,
  scrollRestoration: true,
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
  interface StaticDataRouteOption {
    /** The page shows a player's own data, so visitors see the welcome screen instead. */
    needsPlayer?: boolean;
  }
}
