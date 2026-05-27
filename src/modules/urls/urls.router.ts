import { Router } from "express";
import { randomBytes } from "crypto";
import Database from "better-sqlite3";
import { asyncHandler, requireAuth } from "../../shared/middleware.js";
import { HttpError, NotFoundError } from "../../shared/errors.js";
import { UrlRepository } from "./urls.repository.js";
import { ClickRepository } from "./clicks.repository.js";

function generateCode(): string {
  return randomBytes(4).toString("base64url").slice(0, 6);
}

export function createUrlsRouter(db: Database.Database, jwtSecret: string): Router {
  const repo = new UrlRepository(db);
  const clickRepo = new ClickRepository(db);
  const auth = requireAuth(jwtSecret);
  const router = Router();

  router.post(
    "/urls",
    auth,
    asyncHandler(async (req, res) => {
      const { url } = req.body as { url?: string };
      if (!url) throw new HttpError(422, "url is required");
      try {
        new URL(url);
      } catch {
        throw new HttpError(422, "url must be a valid URL");
      }
      const record = repo.create(generateCode(), url, req.user!.id);
      res.status(201).json(record);
    })
  );

  router.get("/urls", asyncHandler(async (_req, res) => {
    res.json(repo.findAll());
  }));

  router.delete(
    "/urls/:id",
    auth,
    asyncHandler(async (req, res) => {
      const id = Number(req.params["id"]);
      const record = repo.findById(id);
      if (!record) throw new NotFoundError("URL");
      if (record.user_id !== req.user!.id) throw new HttpError(403, "Forbidden");
      repo.deleteById(id);
      res.status(204).send();
    })
  );

  router.get(
    "/dashboard",
    auth,
    asyncHandler(async (req, res) => {
      const userId = req.user!.id;
      const summary = clickRepo.getSummary(userId);
      const urls = clickRepo.getUrlsWithClicks(userId);
      const urls_by_week = clickRepo.getUrlsByWeek(userId);
      const clicks_by_day = clickRepo.getClicksByDay(userId);
      res.json({ summary, urls, trends: { urls_by_week, clicks_by_day } });
    })
  );

  // /:code must come after /urls and /dashboard to avoid shadowing those routes
  router.get(
    "/:code",
    asyncHandler(async (req, res) => {
      const record = repo.findByCode(req.params["code"]!);
      if (!record) throw new NotFoundError("URL");
      clickRepo.record(record.id);
      res.redirect(301, record.original_url);
    })
  );

  return router;
}
