import * as vscode from 'vscode';

export interface Article {
  id: string;
  title: string;
  url: string;
  summary: string;
  tags: string[];
  readTime: number;
  numUpvotes: number;
  numComments: number;
  image?: string;
  author?: string;
}

// Shape the API actually returns — adjust if the schema changes
interface ApiResponse {
  data?: Article[];
}

export class DailyDevApi {
  private static readonly BASE_URL = 'https://api.daily.dev/public/v1';

  static async fetchArticles(query: string): Promise<Article[]> {
    const config = vscode.workspace.getConfiguration('dailyContext');
    const token = config.get<string>('token', '').trim();

    if (!token) {
      throw new Error(
        'daily.dev token not configured. Set dailyContext.token in VS Code settings.'
      );
    }

    const url = `${this.BASE_URL}/recommend/keyword?q=${encodeURIComponent(query)}`;

    let response: Response;
    try {
      response = await fetch(url, {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });
    } catch (error) {
      throw new Error(
        `Network error: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }

    if (response.status === 401) {
      throw new Error(
        'Invalid daily.dev token (401). Check dailyContext.token in VS Code settings.'
      );
    }

    if (response.status === 429) {
      const retryAfter = response.headers.get('retry-after') ?? 'a moment';
      throw new Error(`Rate limited by daily.dev. Retry after ${retryAfter}.`);
    }

    if (!response.ok) {
      throw new Error(`daily.dev API error: ${response.status} ${response.statusText}`);
    }

    const json = (await response.json()) as ApiResponse;

    // TODO: Phase 2 — validate response shape with zod or similar before casting
    return json.data ?? [];
  }
}
