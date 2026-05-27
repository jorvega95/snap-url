import Database from "better-sqlite3";

export interface UrlWithClicks {
  id: number;
  code: string;
  original_url: string;
  created_at: string;
  total_clicks: number;
}

export interface WeeklyUrlCreation {
  week: string;
  created: number;
}

export interface DailyClicks {
  day: string;
  clicks: number;
}

export interface DashboardSummary {
  total_urls: number;
  total_clicks: number;
}

export class ClickRepository {
  constructor(private readonly db: Database.Database) {}

  record(urlId: number): void {
    this.db.prepare("INSERT INTO clicks (url_id) VALUES (?)").run(urlId);
  }

  getSummary(userId: number): DashboardSummary {
    return this.db
      .prepare(
        `SELECT COUNT(DISTINCT u.id) AS total_urls,
                COUNT(c.id)          AS total_clicks
         FROM urls u
         LEFT JOIN clicks c ON c.url_id = u.id
         WHERE u.user_id = ?`
      )
      .get(userId) as DashboardSummary;
  }

  getUrlsWithClicks(userId: number): UrlWithClicks[] {
    return this.db
      .prepare(
        `SELECT u.id, u.code, u.original_url, u.created_at,
                COUNT(c.id) AS total_clicks
         FROM urls u
         LEFT JOIN clicks c ON c.url_id = u.id
         WHERE u.user_id = ?
         GROUP BY u.id
         ORDER BY u.created_at DESC`
      )
      .all(userId) as UrlWithClicks[];
  }

  getUrlsByWeek(userId: number): WeeklyUrlCreation[] {
    return this.db
      .prepare(
        `SELECT strftime('%Y-W%W', created_at) AS week,
                COUNT(*) AS created
         FROM urls
         WHERE user_id = ?
           AND created_at >= datetime('now', '-56 days')
         GROUP BY week
         ORDER BY week`
      )
      .all(userId) as WeeklyUrlCreation[];
  }

  getClicksByDay(userId: number): DailyClicks[] {
    return this.db
      .prepare(
        `SELECT date(c.clicked_at) AS day,
                COUNT(*)            AS clicks
         FROM clicks c
         JOIN urls u ON u.id = c.url_id
         WHERE u.user_id = ?
           AND c.clicked_at >= datetime('now', '-30 days')
         GROUP BY day
         ORDER BY day`
      )
      .all(userId) as DailyClicks[];
  }
}
