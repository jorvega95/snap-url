import { describe, it, expect, afterEach } from "vitest";
import request from "supertest";
import express from "express";
import jwt from "jsonwebtoken";
import { asyncHandler, notFoundHandler, errorHandler, requireAuth } from "./middleware.js";
import { HttpError } from "./errors.js";

function buildApp(router: express.Router) {
  const app = express();
  app.use(express.json());
  app.use(router);
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}

describe("notFoundHandler", () => {
  it("responde 404 para rutas desconocidas", async () => {
    const app = buildApp(express.Router());
    const res = await request(app).get("/ruta-inexistente");
    expect(res.status).toBe(404);
    expect(res.body).toMatchObject({ error: "No encontrado" });
  });
});

describe("errorHandler", () => {
  it("devuelve el statusCode de HttpError", async () => {
    const router = express.Router();
    router.get("/boom", () => {
      throw new HttpError(422, "Unprocessable entity");
    });
    const app = buildApp(router);
    const res = await request(app).get("/boom");
    expect(res.status).toBe(422);
    expect(res.body).toMatchObject({ error: "Unprocessable entity" });
  });

  it("devuelve 500 y no cae ante errores inesperados (modo dev)", async () => {
    const router = express.Router();
    router.get("/crash", asyncHandler(async () => {
      throw new Error("algo salió mal");
    }));
    const app = buildApp(router);
    const res = await request(app).get("/crash");
    expect(res.status).toBe(500);
    expect(res.body).toMatchObject({ error: "algo salió mal" });
  });

  it("oculta el mensaje del error en modo producción", async () => {
    const original = process.env["NODE_ENV"];
    process.env["NODE_ENV"] = "production";
    try {
      const router = express.Router();
      router.get("/crash-prod", asyncHandler(async () => {
        throw new Error("información sensible interna");
      }));
      const app = buildApp(router);
      const res = await request(app).get("/crash-prod");
      expect(res.status).toBe(500);
      expect(res.body).toMatchObject({ error: "Error interno del servidor" });
      expect(res.body.error).not.toBe("información sensible interna");
    } finally {
      process.env["NODE_ENV"] = original;
    }
  });
});

describe("asyncHandler", () => {
  it("propaga excepciones async al error handler", async () => {
    const router = express.Router();
    router.get("/async-boom", asyncHandler(async () => {
      throw new HttpError(400, "Bad input");
    }));
    const app = buildApp(router);
    const res = await request(app).get("/async-boom");
    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ error: "Bad input" });
  });
});

describe("requireAuth", () => {
  const SECRET = "test-secret";

  function buildProtectedApp() {
    const router = express.Router();
    router.get("/protected", requireAuth(SECRET), (req, res) => {
      res.json({ user: req.user });
    });
    return buildApp(router);
  }

  it("request con token válido pasa y adjunta req.user", async () => {
    const token = jwt.sign({ sub: "42", email: "alice@example.com" }, SECRET);
    const res = await request(buildProtectedApp())
      .get("/protected")
      .set("Authorization", `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ id: 42, email: "alice@example.com" });
  });

  it("request sin header Authorization devuelve 401", async () => {
    const res = await request(buildProtectedApp()).get("/protected");

    expect(res.status).toBe(401);
    expect(res.body).toMatchObject({ error: "Se requiere autenticación" });
  });

  it("request con esquema no Bearer devuelve 401", async () => {
    const res = await request(buildProtectedApp())
      .get("/protected")
      .set("Authorization", "Basic dXNlcjpwYXNz");

    expect(res.status).toBe(401);
    expect(res.body).toMatchObject({ error: "Se requiere autenticación" });
  });

  it("request con token malformado devuelve 401", async () => {
    const res = await request(buildProtectedApp())
      .get("/protected")
      .set("Authorization", "Bearer esto.no.es.un.jwt");

    expect(res.status).toBe(401);
    expect(res.body).toMatchObject({ error: "Token inválido o expirado" });
  });

  it("request con token expirado devuelve 401", async () => {
    const expired = jwt.sign(
      { sub: "1", email: "old@example.com" },
      SECRET,
      { expiresIn: -1 }
    );
    const res = await request(buildProtectedApp())
      .get("/protected")
      .set("Authorization", `Bearer ${expired}`);

    expect(res.status).toBe(401);
    expect(res.body).toMatchObject({ error: "Token inválido o expirado" });
  });

  it("request con token firmado con secreto distinto devuelve 401", async () => {
    const token = jwt.sign({ sub: "1", email: "a@b.com" }, "otro-secreto");
    const res = await request(buildProtectedApp())
      .get("/protected")
      .set("Authorization", `Bearer ${token}`);

    expect(res.status).toBe(401);
    expect(res.body).toMatchObject({ error: "Token inválido o expirado" });
  });
});
