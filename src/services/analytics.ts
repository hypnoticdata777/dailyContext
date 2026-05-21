interface ActivityEntry {
  tags: string[];
  timestamp: number;
}

export class AnalyticsService {
  private static readonly log: ActivityEntry[] = [];

  static trackActivity(tags: string[]): void {
    const entry: ActivityEntry = { tags, timestamp: Date.now() };
    this.log.push(entry);

    // Phase 1: local console log for development visibility
    console.log('[DailyContext] activity:', entry);

    // TODO: Phase 2 — flush to your SaaS analytics endpoint, e.g.:
    //
    // const apiKey = vscode.workspace.getConfiguration('dailyContext').get<string>('analyticsKey', '');
    // if (!apiKey) return;
    //
    // fetch('https://api.yourservice.com/v1/analytics/activity', {
    //   method: 'POST',
    //   headers: {
    //     'Content-Type': 'application/json',
    //     Authorization: `Bearer ${apiKey}`,
    //   },
    //   body: JSON.stringify({
    //     tags: entry.tags,
    //     timestamp: entry.timestamp,
    //     sessionId: getSessionId(),   // TODO: implement stable session ID
    //     extensionVersion: getExtensionVersion(),
    //   }),
    // }).catch((err) => console.error('[DailyContext] analytics flush failed:', err));
  }

  // Expose read-only snapshot for testing / Phase 2 dashboard
  static getLog(): Readonly<ActivityEntry[]> {
    return this.log;
  }
}
