import { Router } from "express";
import Database from "better-sqlite3";
import rateLimit from "express-rate-limit";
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
  // Creado dentro de la función para que cada instancia (incluyendo tests) tenga su propio store
  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    message: { error: "Demasiados intentos. Intenta de nuevo en 15 minutos" },
    standardHeaders: "draft-7",
    legacyHeaders: false,
  });

  const service = new AuthService(new UserRepository(db), jwtSecret, saltRounds);
  const router = Router();

  router.post(
    "/auth/register",
    authLimiter,
    asyncHandler(async (req, res) => {
      const { email, password, name } = req.body as {
        email?: string;
        password?: string;
        name?: string;
      };

      if (!email || !EMAIL_RE.test(email)) {
        throw new HttpError(422, "Se requiere un email válido");
      }
      if (!password || password.length < MIN_PASSWORD_LENGTH) {
        throw new HttpError(
          422,
          `La contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres`
        );
      }
      if (!name || name.trim().length === 0) {
        throw new HttpError(422, "El nombre es requerido");
      }

      const result = await service.register(email, password, name.trim());
      res.status(201).json(result);
    })
  );

  router.post(
    "/auth/login",
    authLimiter,
    asyncHandler(async (req, res) => {
      const { email, password } = req.body as {
        email?: string;
        password?: string;
      };

      if (!email || !EMAIL_RE.test(email)) {
        throw new HttpError(422, "Se requiere un email válido");
      }
      if (!password) {
        throw new HttpError(422, "La contraseña es requerida");
      }

      const result = await service.login(email, password);
      res.json(result);
    })
  );

  return router;
}
