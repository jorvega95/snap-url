import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { HttpError } from "./errors.js";

declare global {
  namespace Express {
    interface Request {
      user?: { id: number; email: string };
    }
  }
}

type AsyncRequestHandler = (
  req: Request,
  res: Response,
  next: NextFunction
) => Promise<void>;

export function asyncHandler(fn: AsyncRequestHandler) {
  return (req: Request, res: Response, next: NextFunction) => {
    fn(req, res, next).catch(next);
  };
}

export function requireAuth(jwtSecret: string) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const header = req.headers["authorization"];
    if (!header?.startsWith("Bearer ")) {
      next(new HttpError(401, "Se requiere autenticación"));
      return;
    }
    const token = header.slice(7);
    try {
      const payload = jwt.verify(token, jwtSecret) as {
        sub: string;
        email: string;
      };
      req.user = { id: Number(payload.sub), email: payload.email };
      next();
    } catch {
      next(new HttpError(401, "Token inválido o expirado"));
    }
  };
}

export function notFoundHandler(_req: Request, res: Response): void {
  res.status(404).json({ error: "No encontrado" });
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  _next: NextFunction
): void {
  if (err instanceof HttpError) {
    res.status(err.statusCode).json({ error: err.message });
    return;
  }

  const isDev = process.env["NODE_ENV"] !== "production";
  const message =
    isDev && err instanceof Error ? err.message : "Error interno del servidor";
  console.error(err);
  res.status(500).json({ error: message });
}