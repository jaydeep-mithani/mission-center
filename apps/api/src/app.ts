import { isValidTimeZone, type HealthDto } from "@mission-complete/core";
import { Hono, type MiddlewareHandler } from "hono";
import { bodyLimit } from "hono/body-limit";
import { HTTPException } from "hono/http-exception";
import { logger } from "hono/logger";
import { secureHeaders } from "hono/secure-headers";
import { offersEmailSignIn, signInProviders } from "./auth";
import { CatalogUnavailableError } from "./catalog/provider";
import type { AppEnv } from "./context";
import { ApiError, errorBody } from "./errors";
import { catalogRoutes } from "./routes/catalog";
import { meRoutes } from "./routes/me";

export interface AppOptions {
  /**
   * Puts the request's database, catalog and sign-in on the context. The Worker, the local dev
   * server and the tests each bring their own.
   */
  provide: MiddlewareHandler<AppEnv>;
  /** Where "now" comes from. Tests pass a clock they control. */
  clock?: () => Date;
  /** Logs each request. */
  log?: boolean;
}

export function createApp({ provide, clock = () => new Date(), log = false }: AppOptions) {
  const app = new Hono<AppEnv>();

  if (log) {
    // Sign-in providers put a one-time code in the address they return to. It stays out of the log.
    const withoutCode = (line: string) => line.replace(/(\/api\/auth\/callback\/\w+)\?\S*/, "$1");
    app.use(logger((line) => console.log(withoutCode(line))));
  }
  app.use("/api/*", secureHeaders());
  app.use(
    "/api/*",
    bodyLimit({
      maxSize: 16 * 1024,
      onError: (c) => c.json(errorBody("too_large", "That request is too big."), 413),
    }),
  );
  app.use("/api/*", async (c, next) => {
    const zone = c.req.header("X-Timezone");
    c.set("timeZone", zone && isValidTimeZone(zone) ? zone : "UTC");
    c.set("now", clock());
    await next();
  });
  app.use("/api/*", provide);

  app.get("/api/health", (c) => {
    const auth = c.var.auth();
    const email = offersEmailSignIn(auth);
    return c.json<HealthDto>({
      ok: true,
      catalog: c.var.catalog.source,
      signIn: signInProviders(auth),
      email,
      turnstileSiteKey: email ? c.var.turnstileSiteKey : null,
    });
  });
  // Better Auth's own routes: guest and email sign-in, the provider redirects, sessions and
  // sign-out.
  app.on(["GET", "POST"], "/api/auth/*", (c) => c.var.auth().handler(c.req.raw));
  app.route("/api/catalog", catalogRoutes);
  app.route("/api/me", meRoutes);

  app.notFound((c) => c.json(errorBody("not_found", "There's nothing here."), 404));
  app.onError((error, c) => {
    if (error instanceof ApiError) {
      return c.json(errorBody(error.code, error.message), error.status);
    }
    if (error instanceof CatalogUnavailableError) {
      console.error(error);
      return c.json(
        errorBody(
          "catalog_unavailable",
          "The game catalog isn't answering. Try again in a moment.",
        ),
        503,
      );
    }
    if (error instanceof HTTPException) {
      return c.json(
        errorBody("bad_request", error.message || "That request isn't valid."),
        error.status,
      );
    }
    console.error(error);
    return c.json(errorBody("internal", "Something went wrong on our side."), 500);
  });

  return app;
}
