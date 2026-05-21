import * as vscode from 'vscode';
import { Article } from '../services/dailyDevApi';

export class DailyContextWebviewProvider implements vscode.WebviewViewProvider {
  static readonly viewType = 'dailyContextSidebarView';

  private _view?: vscode.WebviewView;
  private _lastArticles: Article[] | null = null;

  constructor(private readonly _extensionUri: vscode.Uri) {}

  resolveWebviewView(
    webviewView: vscode.WebviewView,
    _context: vscode.WebviewViewResolveContext,
    _token: vscode.CancellationToken
  ): void {
    this._view = webviewView;

    webviewView.webview.options = {
      enableScripts: true,
      localResourceRoots: [this._extensionUri],
    };

    webviewView.webview.html = this._buildHtml(webviewView.webview);

    webviewView.onDidDispose(() => {
      this._view = undefined;
    });

    webviewView.webview.onDidReceiveMessage(async (message: { type: string; url?: string }) => {
      switch (message.type) {
        case 'ready':
          // Restore last result when the panel is reopened
          if (this._lastArticles !== null) {
            webviewView.webview.postMessage({
              type: 'setArticles',
              articles: this._lastArticles,
            });
          }
          break;

        case 'openUrl':
          if (message.url) {
            await vscode.env.openExternal(vscode.Uri.parse(message.url));
          }
          break;
      }
    });
  }

  setLoading(loading: boolean): void {
    this._view?.webview.postMessage({ type: 'setLoading', loading });
  }

  setArticles(articles: Article[], hasSelection: boolean = true): void {
  this._lastArticles = articles;
  this._view?.webview.postMessage({ 
    type: 'setArticles', 
    articles,
    hasSelection 
  });
}

  setError(message: string): void {
    this._view?.webview.postMessage({ type: 'setError', message });
  }

  private _buildHtml(webview: vscode.Webview): string {
    const nonce = getNonce();

    return /* html */ `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="Content-Security-Policy"
    content="default-src 'none'; img-src https: data:; style-src 'unsafe-inline'; script-src 'nonce-${nonce}';">
  <title>Daily Context</title>
  <style>
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

    body {
      font-family: var(--vscode-font-family, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif);
      font-size: 13px;
      color: #ffffff;
      background: #0e1217;
      padding: 0;
    }

    /* ── Scrollbar ── */
    ::-webkit-scrollbar { width: 4px; }
    ::-webkit-scrollbar-track { background: transparent; }
    ::-webkit-scrollbar-thumb { background: #21262d; border-radius: 2px; }
    ::-webkit-scrollbar-thumb:hover { background: #30363d; }

    /* ── Layout ── */
    .container { padding: 12px 10px; }

    /* ── Header ── */
    .header { margin-bottom: 14px; }
    .header-title {
      font-size: 14px;
      font-weight: 700;
      color: #fc4f4f;
      letter-spacing: 0.3px;
      margin-bottom: 8px;
    }
    .header-divider {
      height: 1px;
      background: #21262d;
      margin-bottom: 7px;
    }
    .header-subtitle {
      font-size: 11px;
      color: #8b949e;
    }

    /* ── Skeleton loading ── */
    #loading { display: none; flex-direction: column; gap: 8px; }
    #loading.visible { display: flex; }

    .skeleton-card {
      background: #161b22;
      border: 1px solid #21262d;
      border-radius: 8px;
      padding: 12px;
      overflow: hidden;
    }
    .skeleton-line {
      height: 10px;
      background: #21262d;
      border-radius: 4px;
      margin-bottom: 8px;
      position: relative;
      overflow: hidden;
    }
    .skeleton-line:last-child { margin-bottom: 0; }
    .skeleton-line.wide  { width: 85%; }
    .skeleton-line.medium { width: 62%; }
    .skeleton-line.short { width: 38%; }
    .skeleton-line::after {
      content: '';
      position: absolute;
      inset: 0;
      background: linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.06) 50%, transparent 100%);
      transform: translateX(-100%);
      animation: shimmer 1.5s infinite;
    }
    @keyframes shimmer { to { transform: translateX(200%); } }

    /* ── Article cards ── */
    #articles { display: flex; flex-direction: column; gap: 8px; }

    .card {
      background: #161b22;
      border: 1px solid #21262d;
      border-radius: 8px;
      padding: 12px;
      cursor: pointer;
      transition: border-color 0.2s ease, background 0.2s ease;
      animation: fadeIn 0.25s ease both;
    }
    .card:hover {
      border-color: #fc4f4f;
      background: #1c2128;
    }
    @keyframes fadeIn {
      from { opacity: 0; transform: translateY(5px); }
      to   { opacity: 1; transform: translateY(0); }
    }

    .card-title {
      font-size: 13px;
      font-weight: 600;
      color: #ffffff;
      line-height: 1.45;
      margin-bottom: 8px;
    }
    .card-footer {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 5px;
    }
    .tag {
      font-size: 11px;
      padding: 2px 6px;
      background: #21262d;
      color: #fc4f4f;
      border-radius: 4px;
      white-space: nowrap;
    }
    .card-stats {
      margin-left: auto;
      font-size: 11px;
      color: #8b949e;
      white-space: nowrap;
    }

    /* ── Empty state ── */
    #empty {
      display: none;
      flex-direction: column;
      align-items: center;
      text-align: center;
      padding: 32px 16px;
      gap: 8px;
      background: linear-gradient(135deg, rgba(252,79,79,0.08) 0%, rgba(252,79,79,0.02) 100%);
      border: 1px solid rgba(252,79,79,0.25);
      border-radius: 8px;
    }
    #empty.visible { display: flex; }
    .empty-icon { font-size: 26px; line-height: 1; margin-bottom: 2px; }
    .empty-title { font-size: 13px; font-weight: 600; color: #ffffff; }
    .empty-desc  { font-size: 11px; color: #8b949e; line-height: 1.6; }
    .cta-btn {
      margin-top: 8px;
      padding: 7px 18px;
      background: #fc4f4f;
      color: #ffffff;
      border: none;
      border-radius: 6px;
      font-size: 12px;
      font-weight: 600;
      font-family: inherit;
      cursor: pointer;
      transition: opacity 0.15s ease;
    }
    .cta-btn:hover { opacity: 0.82; }

    /* ── Error ── */
    #error {
      display: none;
      padding: 10px 12px;
      background: rgba(252,79,79,0.1);
      border: 1px solid rgba(252,79,79,0.3);
      border-radius: 6px;
      font-size: 11px;
      color: #fc4f4f;
      line-height: 1.5;
    }
    #error.visible { display: block; }

    /* ── Hint (initial state) ── */
    #hint {
      padding: 40px 16px;
      text-align: center;
      color: #8b949e;
      font-size: 12px;
      line-height: 1.7;
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="header-title">&#9889; daily context</div>
      <div class="header-divider"></div>
      <div class="header-subtitle">Highlight code to surface articles</div>
    </div>

    <div id="loading">
      <div class="skeleton-card">
        <div class="skeleton-line wide"></div>
        <div class="skeleton-line medium"></div>
        <div class="skeleton-line short"></div>
      </div>
      <div class="skeleton-card">
        <div class="skeleton-line wide"></div>
        <div class="skeleton-line medium"></div>
        <div class="skeleton-line short"></div>
      </div>
      <div class="skeleton-card">
        <div class="skeleton-line wide"></div>
        <div class="skeleton-line medium"></div>
        <div class="skeleton-line short"></div>
      </div>
    </div>

    <div id="error"></div>
    <div id="articles"></div>

    <div id="empty">
      <div class="empty-icon">&#9997;</div>
      <div class="empty-title">No articles found for this code</div>
      <div class="empty-desc">Be the first to write about it</div>
      <button class="cta-btn" id="write-btn">Write the First Article</button>
    </div>

    <div id="hint">Highlight any code block to surface relevant daily.dev articles</div>
  </div>

  <script nonce="${nonce}">
    const vscode = acquireVsCodeApi();

    const $ = (id) => document.getElementById(id);
    const loadingEl  = $('loading');
    const articlesEl = $('articles');
    const emptyEl    = $('empty');
    const hintEl     = $('hint');
    const errorEl    = $('error');

    $('write-btn').addEventListener('click', () => {
      vscode.postMessage({ type: 'openUrl', url: 'https://daily.dev/new' });
    });

    function resetState() {
      loadingEl.classList.remove('visible');
      emptyEl.classList.remove('visible');
      errorEl.classList.remove('visible');
      hintEl.style.display = 'none';
      articlesEl.innerHTML = '';
    }

    window.addEventListener('message', ({ data }) => {
      switch (data.type) {
        case 'setLoading':
          if (data.loading) {
            resetState();
            loadingEl.classList.add('visible');
          } else {
            loadingEl.classList.remove('visible');
          }
          break;

        case 'setArticles':
  resetState();
  if (!data.hasSelection) {
    hintEl.style.display = 'block';  // Show hint when nothing selected
  } else if (!data.articles || data.articles.length === 0) {
    emptyEl.classList.add('visible');  // Show CTA when API returned nothing
  } else {
    renderArticles(data.articles);
  }
  break;
      }
    });

    function renderArticles(articles) {
      articlesEl.innerHTML = articles.map((a, i) => {
        const tags = (a.tags || []).slice(0, 3)
          .map((t) => '<span class="tag">' + esc(t) + '</span>')
          .join('');
        const parts = [];
        if (a.readTime) { parts.push('&#9201; ' + a.readTime + ' min'); }
        if (a.numUpvotes != null) { parts.push('&#9650; ' + a.numUpvotes); }
        const stats = parts.length
          ? '<span class="card-stats">' + parts.join(' &middot; ') + '</span>'
          : '';
        return (
          '<div class="card" data-url="' + escAttr(a.url) + '" style="animation-delay:' + (i * 0.06) + 's">' +
            '<div class="card-title">' + esc(a.title) + '</div>' +
            '<div class="card-footer">' + tags + stats + '</div>' +
          '</div>'
        );
      }).join('');

      articlesEl.querySelectorAll('.card').forEach((card) => {
        card.addEventListener('click', () => {
          vscode.postMessage({ type: 'openUrl', url: card.dataset.url });
        });
      });
    }

    function esc(s) {
      return String(s ?? '')
        .replace(/&/g, '&amp;').replace(/</g, '&lt;')
        .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }
    function escAttr(s) {
      return String(s ?? '').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }

    vscode.postMessage({ type: 'ready' });
  </script>
</body>
</html>`;
  }
}

function getNonce(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  return Array.from({ length: 32 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
}
