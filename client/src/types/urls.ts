export interface ShortUrl {
  id: number;
  code: string;
  original_url: string;
  user_id: number;
  created_at: string;
}

export interface UrlWithClicks {
  id: number;
  code: string;
  original_url: string;
  created_at: string;
  total_clicks: number;
}

export interface DashboardData {
  summary: {
    total_urls: number;
    total_clicks: number;
  };
  urls: UrlWithClicks[];
  trends: {
    urls_by_week: { week: string; created: number }[];
    clicks_by_day: { day: string; clicks: number }[];
  };
}
