import Database from "better-sqlite3";

export interface User {
  id: number;
  email: string;
  password_hash: string;
  name: string;
  created_at: string;
}

export class UserRepository {
  constructor(private readonly db: Database.Database) {}

  create(email: string, passwordHash: string, name: string): User {
    return this.db
      .prepare(
        "INSERT INTO users (email, password_hash, name) VALUES (?, ?, ?) RETURNING *"
      )
      .get(email, passwordHash, name) as User;
  }

  findByEmail(email: string): User | undefined {
    return this.db
      .prepare("SELECT * FROM users WHERE email = ?")
      .get(email) as User | undefined;
  }
}
