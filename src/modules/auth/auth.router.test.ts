import { describe, it, expect } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";
import { createDb, migrate } from "../../shared/db.js";
import { createApp } from "../../app.js";

const TEST_SECRET = "test-secret";

function buildTestApp() {
  const db = createDb(":memory:");
  migrate(db);
  return createApp(db, TEST_SECRET, 1); // saltRounds=1 para velocidad
}

// ---------------------------------------------------------------------------
// POST /auth/register
// ---------------------------------------------------------------------------

describe("POST /auth/register", () => {
  it("registro exitoso devuelve 201 con token JWT y datos del usuario", async () => {
    const app = buildTestApp();
    const res = await request(app).post("/auth/register").send({
      email: "Alice@Example.com",
      password: "secret123",
      name: "Alice",
    });

    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({
      email: "alice@example.com", // normalizado
      name: "Alice",
    });
    expect(typeof res.body.user.id).toBe("number");
    expect(res.body.user).not.toHaveProperty("password_hash");

    // Token verificable con el secreto correcto
    const decoded = jwt.verify(res.body.token, TEST_SECRET) as {
      sub: string;
      email: string;
    };
    expect(decoded.email).toBe("alice@example.com");
    expect(decoded.sub).toBe(String(res.body.user.id));
  });

  it("devuelve 409 si el email ya está registrado", async () => {
    const app = buildTestApp();
    await request(app)
      .post("/auth/register")
      .send({ email: "dup@example.com", password: "pass123", name: "User 1" });

    const res = await request(app)
      .post("/auth/register")
      .send({ email: "dup@example.com", password: "pass456", name: "User 2" });

    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ error: "El email ya está en uso" });
  });

  it("devuelve 409 aunque el duplicado use distinta capitalización", async () => {
    const app = buildTestApp();
    await request(app)
      .post("/auth/register")
      .send({ email: "dup@example.com", password: "pass123", name: "User 1" });

    const res = await request(app)
      .post("/auth/register")
      .send({ email: "DUP@EXAMPLE.COM", password: "pass456", name: "User 2" });

    expect(res.status).toBe(409);
  });

  it("devuelve 422 si falta el email", async () => {
    const app = buildTestApp();
    const res = await request(app)
      .post("/auth/register")
      .send({ password: "pass123", name: "Alice" });

    expect(res.status).toBe(422);
    expect(res.body).toMatchObject({ error: "Se requiere un email válido" });
  });

  it("devuelve 422 si el email tiene formato inválido", async () => {
    const app = buildTestApp();
    const res = await request(app)
      .post("/auth/register")
      .send({ email: "no-es-un-email", password: "pass123", name: "Alice" });

    expect(res.status).toBe(422);
    expect(res.body).toMatchObject({ error: "Se requiere un email válido" });
  });

  it("devuelve 422 si el password es demasiado corto", async () => {
    const app = buildTestApp();
    const res = await request(app)
      .post("/auth/register")
      .send({ email: "alice@example.com", password: "abc", name: "Alice" });

    expect(res.status).toBe(422);
    expect(res.body.error).toMatch(/al menos \d+ caracteres/);
  });

  it("devuelve 422 si falta el nombre", async () => {
    const app = buildTestApp();
    const res = await request(app)
      .post("/auth/register")
      .send({ email: "alice@example.com", password: "pass123" });

    expect(res.status).toBe(422);
    expect(res.body).toMatchObject({ error: "El nombre es requerido" });
  });

  it("devuelve 422 si el nombre es solo espacios en blanco", async () => {
    const app = buildTestApp();
    const res = await request(app)
      .post("/auth/register")
      .send({ email: "alice@example.com", password: "pass123", name: "   " });

    expect(res.status).toBe(422);
    expect(res.body).toMatchObject({ error: "El nombre es requerido" });
  });
});

// ---------------------------------------------------------------------------
// POST /auth/login
// ---------------------------------------------------------------------------

describe("POST /auth/login", () => {
  it("login exitoso devuelve 200 con token JWT y datos del usuario", async () => {
    const app = buildTestApp();
    await request(app)
      .post("/auth/register")
      .send({ email: "bob@example.com", password: "secret123", name: "Bob" });

    const res = await request(app)
      .post("/auth/login")
      .send({ email: "bob@example.com", password: "secret123" });

    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({
      email: "bob@example.com",
      name: "Bob",
    });
    expect(res.body.user).not.toHaveProperty("password_hash");
    expect(() => jwt.verify(res.body.token, TEST_SECRET)).not.toThrow();
  });

  it("devuelve 401 con credenciales incorrectas (password erróneo)", async () => {
    const app = buildTestApp();
    await request(app)
      .post("/auth/register")
      .send({ email: "carol@example.com", password: "correct!", name: "Carol" });

    const res = await request(app)
      .post("/auth/login")
      .send({ email: "carol@example.com", password: "wrong" });

    expect(res.status).toBe(401);
    expect(res.body).toMatchObject({ error: "Credenciales inválidas" });
  });

  it("devuelve 401 con email inexistente", async () => {
    const app = buildTestApp();
    const res = await request(app)
      .post("/auth/login")
      .send({ email: "nobody@example.com", password: "pass123" });

    expect(res.status).toBe(401);
    expect(res.body).toMatchObject({ error: "Credenciales inválidas" });
  });

  it("login con email en mayúsculas funciona y devuelve email normalizado", async () => {
    const app = buildTestApp();
    await request(app)
      .post("/auth/register")
      .send({ email: "dave@example.com", password: "mypass1", name: "Dave" });

    const res = await request(app)
      .post("/auth/login")
      .send({ email: "DAVE@EXAMPLE.COM", password: "mypass1" });

    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe("dave@example.com");
  });

  it("devuelve 422 si falta el email", async () => {
    const app = buildTestApp();
    const res = await request(app)
      .post("/auth/login")
      .send({ password: "pass123" });

    expect(res.status).toBe(422);
    expect(res.body).toMatchObject({ error: "Se requiere un email válido" });
  });

  it("devuelve 422 si el email tiene formato inválido", async () => {
    const app = buildTestApp();
    const res = await request(app)
      .post("/auth/login")
      .send({ email: "malformed", password: "pass123" });

    expect(res.status).toBe(422);
    expect(res.body).toMatchObject({ error: "Se requiere un email válido" });
  });

  it("devuelve 422 si falta el password", async () => {
    const app = buildTestApp();
    const res = await request(app)
      .post("/auth/login")
      .send({ email: "eve@example.com" });

    expect(res.status).toBe(422);
    expect(res.body).toMatchObject({ error: "La contraseña es requerida" });
  });
});
