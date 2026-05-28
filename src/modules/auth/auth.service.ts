import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { HttpError } from "../../shared/errors.js";
import { User, UserRepository } from "./auth.repository.js";

export interface AuthResult {
  token: string;
  user: { id: number; email: string; name: string };
}

export class AuthService {
  constructor(
    private readonly repo: UserRepository,
    private readonly jwtSecret: string,
    private readonly saltRounds = 10
  ) {}

  async register(
    email: string,
    password: string,
    name: string
  ): Promise<AuthResult> {
    const normalizedEmail = email.toLowerCase();
    const passwordHash = await bcrypt.hash(password, this.saltRounds);

    let user: User;
    try {
      user = this.repo.create(normalizedEmail, passwordHash, name);
    } catch (err) {
      if (err instanceof Error && err.message.includes("UNIQUE")) {
        throw new HttpError(409, "El email ya está en uso");
      }
      throw err;
    }

    return { token: this.signToken(user), user: this.publicUser(user) };
  }

  async login(email: string, password: string): Promise<AuthResult> {
    const normalizedEmail = email.toLowerCase();
    const user = this.repo.findByEmail(normalizedEmail);

    // Mensaje genérico para no revelar qué campo falló
    if (!user) throw new HttpError(401, "Credenciales inválidas");

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) throw new HttpError(401, "Credenciales inválidas");

    return { token: this.signToken(user), user: this.publicUser(user) };
  }

  private signToken(user: User): string {
    return jwt.sign(
      { sub: String(user.id), email: user.email },
      this.jwtSecret,
      { expiresIn: "24h" }
    );
  }

  private publicUser(user: User) {
    return { id: user.id, email: user.email, name: user.name };
  }
}
