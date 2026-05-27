import Database from "better-sqlite3";

export interface ShortUrl {
  id: number;
  code: string;
  original_url: string;
  user_id: number;
  created_at: string;
}

export class UrlRepository {
  constructor(private readonly db: Database.Database) {}

  create(code: string, originalUrl: string, userId: number): ShortUrl {
    return this.db
      .prepare(
        "INSERT INTO urls (code, original_url, user_id) VALUES (?, ?, ?) RETURNING *"
      )
      .get(code, originalUrl, userId) as ShortUrl;
  }

  findByCode(code: string): ShortUrl | undefined {
    return this.db
      .prepare("SELECT * FROM urls WHERE code = ?")
      .get(code) as ShortUrl | undefined;
  }

  findById(id: number): ShortUrl | undefined {
    return this.db
      .prepare("SELECT * FROM urls WHERE id = ?")
      .get(id) as ShortUrl | undefined;
  }

  findAll(): ShortUrl[] {
    return this.db
      .prepare("SELECT * FROM urls ORDER BY id DESC")
      .all() as ShortUrl[];
  }

  deleteById(id: number): void {
    this.db.prepare("DELETE FROM urls WHERE id = ?").run(id);
  }
}
