import { createRootRoute, createRoute, createRouter } from "@tanstack/react-router";
import { AppShell } from "./components/AppShell";
import { AcquirePage } from "./pages/AcquirePage";
import { ErrorPage } from "./pages/ErrorPage";
import { HangarPage, parseHangarTab } from "./pages/HangarPage";
import { HqPage } from "./pages/HqPage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { RecordPage } from "./pages/RecordPage";

const rootRoute = createRootRoute({ component: AppShell, notFoundComponent: NotFoundPage });

const hqRoute = createRoute({ getParentRoute: () => rootRoute, path: "/", component: HqPage });

const hangarRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/hangar",
  component: HangarPage,
  validateSearch: (search: Record<string, unknown>) => ({ tab: parseHangarTab(search.tab) }),
});

const acquireRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/acquire",
  component: AcquirePage,
});

const recordRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/record",
  component: RecordPage,
});

const routeTree = rootRoute.addChildren([hqRoute, hangarRoute, acquireRoute, recordRoute]);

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
}
