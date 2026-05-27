import { Router } from "express";
import Database from "better-sqlite3";
import { asyncHandler } from "../../shared/middleware.js";
import { HttpError } from "../../shared/errors.js";
import { UserRepository } from "./auth.repository.js";
import { AuthService } from "./auth.service.js";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LENGTH = 6;

export function createAuthRouter(
  db: Database.Database,
  jwtSecret: string,
  saltRounds = 10
): Router {
  const service = new AuthService(new UserRepository(db), jwtSecret, saltRounds);
  const router = Router();

  router.post(
    "/auth/register",
    asyncHandler(async (req, res) => {
      const { email, password, name } = req.body as {
        email?: string;
        password?: string;
        name?: string;
      };

      if (!email || !EMAIL_RE.test(email)) {
        throw new HttpError(422, "A valid email is required");
      }
      if (!password || password.length < MIN_PASSWORD_LENGTH) {
        throw new HttpError(
          422,
          `Password must be at least ${MIN_PASSWORD_LENGTH} characters`
        );
      }
      if (!name || name.trim().length === 0) {
        throw new HttpError(422, "name is required");
      }

      const result = await service.register(email, password, name.trim());
      res.status(201).json(result);
    })
  );

  router.post(
    "/auth/login",
    asyncHandler(async (req, res) => {
      const { email, password } = req.body as {
        email?: string;
        password?: string;
      };

      if (!email || !EMAIL_RE.test(email)) {
        throw new HttpError(422, "A valid email is required");
      }
      if (!password) {
        throw new HttpError(422, "password is required");
      }

      const result = await service.login(email, password);
      res.json(result);
    })
  );

  return router;
}
