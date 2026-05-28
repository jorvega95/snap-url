import { describe, it, expect } from "vitest";
import request from "supertest";
import { createDb, migrate } from "../../shared/db.js";
import { createApp } from "../../app.js";

const TEST_SECRET = "test-secret";

function buildTestApp() {
  const db = createDb(":memory:");
  migrate(db);
  return createApp(db, TEST_SECRET, 1); // saltRounds=1 para velocidad en tests
}

/** Registra un usuario y devuelve su JWT. */
async function getAuthToken(
  app: ReturnType<typeof buildTestApp>,
  email = "user@example.com",
  password = "pass123",
  name = "Test User"
): Promise<string> {
  const res = await request(app)
    .post("/auth/register")
    .send({ email, password, name });
  return res.body.token as string;
}

// ---------------------------------------------------------------------------
// POST /urls  (protegido)
// ---------------------------------------------------------------------------

describe("POST /urls", () => {
  it("crea una URL corta y devuelve 201 con el registro", async () => {
    const app = buildTestApp();
    const token = await getAuthToken(app);

    const res = await request(app)
      .post("/urls")
      .set("Authorization", `Bearer ${token}`)
      .send({ url: "https://example.com/very/long/path" });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      original_url: "https://example.com/very/long/path",
    });
    expect(typeof res.body.code).toBe("string");
    expect(res.body.code.length).toBeGreaterThan(0);
    expect(typeof res.body.id).toBe("number");
    expect(typeof res.body.user_id).toBe("number");
  });

  it("devuelve 401 sin token de autenticación", async () => {
    const app = buildTestApp();
    const res = await request(app)
      .post("/urls")
      .send({ url: "https://example.com" });

    expect(res.status).toBe(401);
  });

  it("devuelve 422 si falta el campo url", async () => {
    const app = buildTestApp();
    const token = await getAuthToken(app);

    const res = await request(app)
      .post("/urls")
      .set("Authorization", `Bearer ${token}`)
      .send({});

    expect(res.status).toBe(422);
    expect(res.body).toMatchObject({ error: "La URL es requerida" });
  });

  it("devuelve 422 si la URL no tiene formato válido", async () => {
    const app = buildTestApp();
    const token = await getAuthToken(app);

    const res = await request(app)
      .post("/urls")
      .set("Authorization", `Bearer ${token}`)
      .send({ url: "no-es-una-url" });

    expect(res.status).toBe(422);
    expect(res.body).toMatchObject({ error: "La URL debe ser una dirección válida" });
  });

  it("cada creación genera un código distinto", async () => {
    const app = buildTestApp();
    const token = await getAuthToken(app);

    const [r1, r2] = await Promise.all([
      request(app)
        .post("/urls")
        .set("Authorization", `Bearer ${token}`)
        .send({ url: "https://a.example.com" }),
      request(app)
        .post("/urls")
        .set("Authorization", `Bearer ${token}`)
        .send({ url: "https://b.example.com" }),
    ]);

    expect(r1.body.code).not.toBe(r2.body.code);
  });
});

// ---------------------------------------------------------------------------
// DELETE /urls/:id  (protegido)
// ---------------------------------------------------------------------------

describe("DELETE /urls/:id", () => {
  it("borra la propia URL y devuelve 204", async () => {
    const app = buildTestApp();
    const token = await getAuthToken(app);

    const create = await request(app)
      .post("/urls")
      .set("Authorization", `Bearer ${token}`)
      .send({ url: "https://borrar.example.com" });
    const { id } = create.body as { id: number };

    const res = await request(app)
      .delete(`/urls/${id}`)
      .set("Authorization", `Bearer ${token}`);

    expect(res.status).toBe(204);
  });

  it("la URL desaparece de la lista tras borrarla", async () => {
    const app = buildTestApp();
    const token = await getAuthToken(app);

    const create = await request(app)
      .post("/urls")
      .set("Authorization", `Bearer ${token}`)
      .send({ url: "https://desaparecer.example.com" });
    const { id } = create.body as { id: number };

    await request(app)
      .delete(`/urls/${id}`)
      .set("Authorization", `Bearer ${token}`);

    const list = await request(app).get("/urls");
    const ids = (list.body as { id: number }[]).map((r) => r.id);
    expect(ids).not.toContain(id);
  });

  it("devuelve 401 sin token", async () => {
    const app = buildTestApp();
    const res = await request(app).delete("/urls/1");

    expect(res.status).toBe(401);
  });

  it("devuelve 404 si la URL no existe", async () => {
    const app = buildTestApp();
    const token = await getAuthToken(app);

    const res = await request(app)
      .delete("/urls/9999")
      .set("Authorization", `Bearer ${token}`);

    expect(res.status).toBe(404);
  });

  it("devuelve 403 si la URL pertenece a otro usuario", async () => {
    const app = buildTestApp();
    const ownerToken = await getAuthToken(app, "owner@example.com");
    const otherToken = await getAuthToken(app, "other@example.com");

    const create = await request(app)
      .post("/urls")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ url: "https://ajena.example.com" });
    const { id } = create.body as { id: number };

    const res = await request(app)
      .delete(`/urls/${id}`)
      .set("Authorization", `Bearer ${otherToken}`);

    expect(res.status).toBe(403);
    expect(res.body).toMatchObject({ error: "Acceso denegado" });
  });
});

// ---------------------------------------------------------------------------
// GET /:code  (público)
// ---------------------------------------------------------------------------

describe("GET /:code", () => {
  it("redirige 301 a la URL original", async () => {
    const app = buildTestApp();
    const token = await getAuthToken(app);

    const create = await request(app)
      .post("/urls")
      .set("Authorization", `Bearer ${token}`)
      .send({ url: "https://destino.example.com" });
    const { code } = create.body as { code: string };

    const res = await request(app).get(`/${code}`).redirects(0);

    expect(res.status).toBe(301);
    expect(res.headers["location"]).toBe("https://destino.example.com");
  });

  it("devuelve 404 para un código desconocido", async () => {
    const app = buildTestApp();
    const res = await request(app).get("/xxxxxx").redirects(0);

    expect(res.status).toBe(404);
    expect(res.body).toMatchObject({ error: "URL no encontrada" });
  });
});

// ---------------------------------------------------------------------------
// GET /dashboard  (protegido)
// ---------------------------------------------------------------------------

describe("GET /dashboard", () => {
  it("devuelve 401 sin token de autenticación", async () => {
    const app = buildTestApp();
    const res = await request(app).get("/dashboard");
    expect(res.status).toBe(401);
  });

  it("devuelve zeros para un usuario sin URLs", async () => {
    const app = buildTestApp();
    const token = await getAuthToken(app);

    const res = await request(app)
      .get("/dashboard")
      .set("Authorization", `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.summary).toEqual({ total_urls: 0, total_clicks: 0 });
    expect(res.body.urls).toEqual([]);
    expect(res.body.trends.urls_by_week).toEqual([]);
    expect(res.body.trends.clicks_by_day).toEqual([]);
  });

  it("devuelve totales y tendencias correctas con URLs y clicks", async () => {
    const app = buildTestApp();
    const token = await getAuthToken(app);

    const createRes = await request(app)
      .post("/urls")
      .set("Authorization", `Bearer ${token}`)
      .send({ url: "https://dashboard.example.com" });
    const { code } = createRes.body as { code: string };

    await request(app).get(`/${code}`).redirects(0);
    await request(app).get(`/${code}`).redirects(0);
    await request(app).get(`/${code}`).redirects(0);

    const res = await request(app)
      .get("/dashboard")
      .set("Authorization", `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.summary).toEqual({ total_urls: 1, total_clicks: 3 });
    expect(res.body.urls).toHaveLength(1);
    expect(res.body.urls[0]).toMatchObject({
      code,
      original_url: "https://dashboard.example.com",
      total_clicks: 3,
    });
    expect(res.body.trends.urls_by_week).toHaveLength(1);
    expect(res.body.trends.clicks_by_day).toHaveLength(1);
    expect(res.body.trends.clicks_by_day[0].clicks).toBe(3);
  });

  it("solo devuelve datos del usuario autenticado", async () => {
    const app = buildTestApp();
    const tokenA = await getAuthToken(app, "a@example.com");
    const tokenB = await getAuthToken(app, "b@example.com");

    const createRes = await request(app)
      .post("/urls")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ url: "https://solo-usuario-a.example.com" });
    const { code } = createRes.body as { code: string };
    await request(app).get(`/${code}`).redirects(0);

    const res = await request(app)
      .get("/dashboard")
      .set("Authorization", `Bearer ${tokenB}`);

    expect(res.status).toBe(200);
    expect(res.body.summary).toEqual({ total_urls: 0, total_clicks: 0 });
    expect(res.body.urls).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// GET /urls  (público)
// ---------------------------------------------------------------------------

describe("GET /urls", () => {
  it("devuelve array vacío cuando no hay URLs", async () => {
    const app = buildTestApp();
    const res = await request(app).get("/urls");

    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it("devuelve todas las URLs creadas", async () => {
    const app = buildTestApp();
    const token = await getAuthToken(app);
    await request(app)
      .post("/urls")
      .set("Authorization", `Bearer ${token}`)
      .send({ url: "https://a.example.com" });
    await request(app)
      .post("/urls")
      .set("Authorization", `Bearer ${token}`)
      .send({ url: "https://b.example.com" });

    const res = await request(app).get("/urls");

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);
    const originals = (res.body as { original_url: string }[]).map(
      (r) => r.original_url
    );
    expect(originals).toContain("https://a.example.com");
    expect(originals).toContain("https://b.example.com");
  });

  it("cada elemento tiene id, code, original_url, user_id y created_at", async () => {
    const app = buildTestApp();
    const token = await getAuthToken(app);
    await request(app)
      .post("/urls")
      .set("Authorization", `Bearer ${token}`)
      .send({ url: "https://check.example.com" });

    const res = await request(app).get("/urls");
    const [item] = res.body as {
      id: number;
      code: string;
      original_url: string;
      user_id: number;
      created_at: string;
    }[];

    expect(typeof item.id).toBe("number");
    expect(typeof item.code).toBe("string");
    expect(item.original_url).toBe("https://check.example.com");
    expect(typeof item.user_id).toBe("number");
    expect(typeof item.created_at).toBe("string");
  });
});

// ---------------------------------------------------------------------------
// POST /urls — alias opcional
// ---------------------------------------------------------------------------

describe("POST /urls — alias opcional", () => {
  it("usa el alias como código cuando se proporciona", async () => {
    const app = buildTestApp();
    const token = await getAuthToken(app);

    const res = await request(app)
      .post("/urls")
      .set("Authorization", `Bearer ${token}`)
      .send({ url: "https://example.com", alias: "mi-link" });

    expect(res.status).toBe(201);
    expect(res.body.code).toBe("mi-link");
  });

  it("el alias queda accesible como código de redirección", async () => {
    const app = buildTestApp();
    const token = await getAuthToken(app);

    await request(app)
      .post("/urls")
      .set("Authorization", `Bearer ${token}`)
      .send({ url: "https://destino.example.com", alias: "mi-alias" });

    const res = await request(app).get("/mi-alias").redirects(0);
    expect(res.status).toBe(301);
    expect(res.headers["location"]).toBe("https://destino.example.com");
  });

  it("genera código aleatorio cuando no se proporciona alias", async () => {
    const app = buildTestApp();
    const token = await getAuthToken(app);

    const res = await request(app)
      .post("/urls")
      .set("Authorization", `Bearer ${token}`)
      .send({ url: "https://example.com" });

    expect(res.status).toBe(201);
    expect(typeof res.body.code).toBe("string");
    expect(res.body.code.length).toBeGreaterThan(0);
  });

  it("genera código aleatorio cuando alias es string vacío", async () => {
    const app = buildTestApp();
    const token = await getAuthToken(app);

    const res = await request(app)
      .post("/urls")
      .set("Authorization", `Bearer ${token}`)
      .send({ url: "https://example.com", alias: "" });

    expect(res.status).toBe(201);
    expect(res.body.code).not.toBe("");
  });

  it("devuelve 409 si el alias ya está en uso", async () => {
    const app = buildTestApp();
    const token = await getAuthToken(app);

    await request(app)
      .post("/urls")
      .set("Authorization", `Bearer ${token}`)
      .send({ url: "https://example.com/first", alias: "duplicado" });

    const res = await request(app)
      .post("/urls")
      .set("Authorization", `Bearer ${token}`)
      .send({ url: "https://example.com/second", alias: "duplicado" });

    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ error: "El alias ya está en uso" });
  });

  it("devuelve 422 si el alias contiene caracteres inválidos", async () => {
    const app = buildTestApp();
    const token = await getAuthToken(app);

    const res = await request(app)
      .post("/urls")
      .set("Authorization", `Bearer ${token}`)
      .send({ url: "https://example.com", alias: "alias inválido!" });

    expect(res.status).toBe(422);
    expect(res.body.error).toMatch(/letras, números y guiones/);
  });

  it("devuelve 422 si el alias es demasiado corto (< 3 caracteres)", async () => {
    const app = buildTestApp();
    const token = await getAuthToken(app);

    const res = await request(app)
      .post("/urls")
      .set("Authorization", `Bearer ${token}`)
      .send({ url: "https://example.com", alias: "ab" });

    expect(res.status).toBe(422);
    expect(res.body.error).toMatch(/3 y 20/);
  });

  it("devuelve 422 si el alias es demasiado largo (> 20 caracteres)", async () => {
    const app = buildTestApp();
    const token = await getAuthToken(app);

    const res = await request(app)
      .post("/urls")
      .set("Authorization", `Bearer ${token}`)
      .send({ url: "https://example.com", alias: "a".repeat(21) });

    expect(res.status).toBe(422);
    expect(res.body.error).toMatch(/3 y 20/);
  });

  it("devuelve 422 si el alias es una palabra reservada", async () => {
    const app = buildTestApp();
    const token = await getAuthToken(app);

    for (const reserved of ["dashboard", "urls", "health", "login", "register"]) {
      const res = await request(app)
        .post("/urls")
        .set("Authorization", `Bearer ${token}`)
        .send({ url: "https://example.com", alias: reserved });

      expect(res.status).toBe(422);
      expect(res.body.error).toMatch(/reservado/);
    }
  });

  it("acepta alias de exactamente 3 y 20 caracteres (bordes válidos)", async () => {
    const app = buildTestApp();
    const token = await getAuthToken(app);

    const r1 = await request(app)
      .post("/urls")
      .set("Authorization", `Bearer ${token}`)
      .send({ url: "https://a.example.com", alias: "abc" });
    expect(r1.status).toBe(201);
    expect(r1.body.code).toBe("abc");

    const r2 = await request(app)
      .post("/urls")
      .set("Authorization", `Bearer ${token}`)
      .send({ url: "https://b.example.com", alias: "a".repeat(20) });
    expect(r2.status).toBe(201);
    expect(r2.body.code).toBe("a".repeat(20));
  });
});
