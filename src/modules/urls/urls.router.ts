import { Router } from "express";
import { randomBytes } from "crypto";
import Database from "better-sqlite3";
import { asyncHandler, requireAuth } from "../../shared/middleware.js";
import { HttpError, NotFoundError } from "../../shared/errors.js";
import { UrlRepository } from "./urls.repository.js";
import { ClickRepository } from "./clicks.repository.js";

const ALIAS_RE = /^[a-zA-Z0-9-]+$/;
const ALIAS_MIN = 3;
const ALIAS_MAX = 20;
const RESERVED_ALIASES = new Set([
  "health", "urls", "dashboard", "auth", "login", "register",
]);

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
      const { url, alias } = req.body as { url?: string; alias?: string };
      if (!url) throw new HttpError(422, "La URL es requerida");
      try {
        new URL(url);
      } catch {
        throw new HttpError(422, "La URL debe ser una dirección válida");
      }

      let code: string;
      if (alias && alias.trim() !== "") {
        const trimmed = alias.trim();
        if (!ALIAS_RE.test(trimmed)) {
          throw new HttpError(422, "El alias solo puede contener letras, números y guiones");
        }
        if (trimmed.length < ALIAS_MIN || trimmed.length > ALIAS_MAX) {
          throw new HttpError(422, `El alias debe tener entre ${ALIAS_MIN} y ${ALIAS_MAX} caracteres`);
        }
        if (RESERVED_ALIASES.has(trimmed.toLowerCase())) {
          throw new HttpError(422, "Este alias está reservado");
        }
        code = trimmed;
      } else {
        code = generateCode();
      }

      let record;
      try {
        record = repo.create(code, url, req.user!.id);
      } catch (err) {
        if (err instanceof Error && err.message.includes("UNIQUE")) {
          throw new HttpError(409, "El alias ya está en uso");
        }
        throw err;
      }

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
      if (record.user_id !== req.user!.id) throw new HttpError(403, "Acceso denegado");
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
