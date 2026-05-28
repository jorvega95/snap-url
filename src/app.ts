import express from "express";
import path from "path";
import Database from "better-sqlite3";
import { healthRouter } from "./modules/health/health.router.js";
import { createUrlsRouter } from "./modules/urls/urls.router.js";
import { createAuthRouter } from "./modules/auth/auth.router.js";
import { notFoundHandler, errorHandler } from "./shared/middleware.js";

export function createApp(
  db: Database.Database,
  jwtSecret = process.env["JWT_SECRET"] ?? "dev-secret",
  saltRounds = 10
) {
  const app = express();

  app.use(express.json());
  app.use(express.static(path.join(process.cwd(), "client/dist")));

  app.use(healthRouter);
  app.use(createUrlsRouter(db, jwtSecret));
  app.use(createAuthRouter(db, jwtSecret, saltRounds));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
