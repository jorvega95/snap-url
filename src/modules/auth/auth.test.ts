import { describe, it, expect, beforeEach } from "vitest";
import jwt from "jsonwebtoken";
import { createDb, migrate } from "../../shared/db.js";
import { UserRepository } from "./auth.repository.js";
import { AuthService } from "./auth.service.js";
import { HttpError } from "../../shared/errors.js";

const TEST_SECRET = "test-secret";
// 1 ronda de bcrypt para que los tests sean rápidos
const SALT_ROUNDS = 1;

function buildService() {
  const db = createDb(":memory:");
  migrate(db);
  const repo = new UserRepository(db);
  return new AuthService(repo, TEST_SECRET, SALT_ROUNDS);
}

describe("AuthService.register", () => {
  it("registro exitoso devuelve token JWT y datos públicos del usuario", async () => {
    const service = buildService();
    const result = await service.register("Alice@Example.com", "pass123", "Alice");

    expect(result.user.email).toBe("alice@example.com"); // normalizado
    expect(result.user.name).toBe("Alice");
    expect(typeof result.user.id).toBe("number");
    expect(result.user).not.toHaveProperty("password_hash");

    const decoded = jwt.verify(result.token, TEST_SECRET) as {
      sub: string;
      email: string;
      exp: number;
    };
    expect(decoded.email).toBe("alice@example.com");
    expect(decoded.sub).toBe(String(result.user.id));
    // expira en ~24h (margen de 1 segundo para la ejecución del test)
    expect(decoded.exp - Math.floor(Date.now() / 1000)).toBeGreaterThan(
      24 * 60 * 60 - 5
    );
  });

  it("registro con email duplicado lanza HttpError 409", async () => {
    const service = buildService();
    await service.register("dup@example.com", "pass", "User 1");

    await expect(
      service.register("dup@example.com", "other", "User 2")
    ).rejects.toMatchObject({ statusCode: 409, message: "El email ya está en uso" });
  });

  it("email duplicado es insensible a mayúsculas", async () => {
    const service = buildService();
    await service.register("dup@example.com", "pass", "User 1");

    await expect(
      service.register("DUP@EXAMPLE.COM", "other", "User 2")
    ).rejects.toMatchObject({ statusCode: 409 });
  });
});

describe("AuthService.login", () => {
  it("login exitoso devuelve token JWT y datos públicos del usuario", async () => {
    const service = buildService();
    await service.register("bob@example.com", "secret", "Bob");

    const result = await service.login("bob@example.com", "secret");

    expect(result.user.email).toBe("bob@example.com");
    expect(result.user.name).toBe("Bob");
    expect(result.user).not.toHaveProperty("password_hash");
    expect(() => jwt.verify(result.token, TEST_SECRET)).not.toThrow();
  });

  it("login con password incorrecto lanza HttpError 401", async () => {
    const service = buildService();
    await service.register("carol@example.com", "correct", "Carol");

    await expect(
      service.login("carol@example.com", "wrong")
    ).rejects.toMatchObject({ statusCode: 401, message: "Credenciales inválidas" });
  });

  it("login con email inexistente lanza HttpError 401", async () => {
    const service = buildService();

    await expect(
      service.login("nobody@example.com", "pass")
    ).rejects.toMatchObject({ statusCode: 401, message: "Credenciales inválidas" });
  });

  it("login con email en mayúsculas funciona igual que en minúsculas", async () => {
    const service = buildService();
    await service.register("dave@example.com", "mypass", "Dave");

    const result = await service.login("DAVE@EXAMPLE.COM", "mypass");

    expect(result.user.email).toBe("dave@example.com");
    expect(() => jwt.verify(result.token, TEST_SECRET)).not.toThrow();
  });

  it("el mensaje de error es idéntico para email y password incorrectos (no filtra cuál falló)", async () => {
    const service = buildService();
    await service.register("eve@example.com", "pass", "Eve");

    const errUnknown = await service
      .login("ghost@example.com", "pass")
      .catch((e: HttpError) => e);
    const errWrongPass = await service
      .login("eve@example.com", "bad")
      .catch((e: HttpError) => e);

    expect((errUnknown as HttpError).message).toBe(
      (errWrongPass as HttpError).message
    );
  });
});
