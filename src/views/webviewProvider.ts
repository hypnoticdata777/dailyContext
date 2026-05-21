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

  setArticles(articles: Article[]): void {
    this._lastArticles = articles;
    this._view?.webview.postMessage({ type: 'setArticles', articles });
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
    :root {
      --card-bg: var(--vscode-editor-inactiveSelectionBackground);
      --border: var(--vscode-panel-border, #404040);
      --text: var(--vscode-foreground);
      --muted: var(--vscode-descriptionForeground);
      --accent: var(--vscode-textLink-foreground);
      --tag-bg: var(--vscode-badge-background);
      --tag-fg: var(--vscode-badge-foreground);
      --btn-bg: var(--vscode-button-background);
      --btn-fg: var(--vscode-button-foreground);
      --btn-hover: var(--vscode-button-hoverBackground);
      --error-bg: var(--vscode-inputValidation-errorBackground);
      --error-border: var(--vscode-inputValidation-errorBorder);
      --error-fg: var(--vscode-inputValidation-errorForeground);
    }
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: var(--vscode-font-family);
      font-size: var(--vscode-font-size);
      color: var(--text);
      background: transparent;
      padding: 8px;
    }
    /* ── Loading ── */
    #loading {
      display: none;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 40px 0;
      gap: 12px;
      color: var(--muted);
      font-size: 12px;
    }
    #loading.visible { display: flex; }
    .spinner {
      width: 22px; height: 22px;
      border: 2px solid var(--border);
      border-top-color: var(--accent);
      border-radius: 50%;
      animation: spin 0.75s linear infinite;
    }
    @keyframes spin { to { transform: rotate(360deg); } }
    /* ── Articles ── */
    #articles { display: flex; flex-direction: column; gap: 8px; }
    .card {
      display: block;
      padding: 10px 12px;
      background: var(--card-bg);
      border: 1px solid var(--border);
      border-radius: 6px;
      cursor: pointer;
      text-decoration: none;
      color: inherit;
      transition: border-color 0.12s ease;
    }
    .card:hover { border-color: var(--accent); }
    .card-title {
      font-size: 12px;
      font-weight: 600;
      line-height: 1.45;
      margin-bottom: 7px;
      color: var(--text);
    }
    .card-meta {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px;
    }
    .tag {
      font-size: 10px;
      padding: 1px 6px;
      background: var(--tag-bg);
      color: var(--tag-fg);
      border-radius: 10px;
      white-space: nowrap;
    }
    .card-stats {
      margin-left: auto;
      font-size: 10px;
      color: var(--muted);
      white-space: nowrap;
    }
    /* ── Empty state ── */
    #empty {
      display: none;
      flex-direction: column;
      align-items: center;
      text-align: center;
      padding: 36px 20px;
      gap: 10px;
    }
    #empty.visible { display: flex; }
    .empty-icon { font-size: 30px; line-height: 1; }
    .empty-title { font-size: 13px; font-weight: 600; }
    .empty-desc { font-size: 11px; color: var(--muted); line-height: 1.6; max-width: 200px; }
    .cta-btn {
      margin-top: 6px;
      padding: 6px 16px;
      background: var(--btn-bg);
      color: var(--btn-fg);
      border: none;
      border-radius: 4px;
      font-size: 12px;
      font-family: inherit;
      cursor: pointer;
    }
    .cta-btn:hover { background: var(--btn-hover); }
    /* ── Error ── */
    #error {
      display: none;
      padding: 10px 12px;
      background: var(--error-bg);
      border: 1px solid var(--error-border);
      border-radius: 4px;
      font-size: 11px;
      color: var(--error-fg);
      line-height: 1.5;
    }
    #error.visible { display: block; }
    /* ── Hint (initial state) ── */
    #hint {
      padding: 40px 20px;
      text-align: center;
      color: var(--muted);
      font-size: 12px;
      line-height: 1.6;
    }
  </style>
</head>
<body>
  <div id="loading"><div class="spinner"></div><span>Searching daily.dev…</span></div>
  <div id="error"></div>
  <div id="articles"></div>
  <div id="empty">
    <div class="empty-icon">&#128221;</div>
    <div class="empty-title">No articles found yet</div>
    <div class="empty-desc">Be the first to write about this topic on daily.dev</div>
    <button class="cta-btn" id="write-btn">Write the First Article</button>
  </div>
  <div id="hint">Highlight any code block to surface relevant daily.dev articles</div>

  <script nonce="${nonce}">
    const vscode = acquireVsCodeApi();

    const $ = (id) => document.getElementById(id);
    const loadingEl = $('loading');
    const articlesEl = $('articles');
    const emptyEl = $('empty');
    const hintEl = $('hint');
    const errorEl = $('error');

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
          if (!data.articles || data.articles.length === 0) {
            emptyEl.classList.add('visible');
          } else {
            renderArticles(data.articles);
          }
          break;

        case 'setError':
          resetState();
          errorEl.textContent = data.message;
          errorEl.classList.add('visible');
          break;
      }
    });

    function renderArticles(articles) {
      articlesEl.innerHTML = articles.map((a) => {
        const tags = (a.tags || []).slice(0, 3)
          .map((t) => '<span class="tag">' + esc(t) + '</span>')
          .join('');
        const parts = [];
        if (a.readTime) { parts.push(a.readTime + ' min'); }
        if (a.numUpvotes != null) { parts.push('↑ ' + a.numUpvotes); }
        const stats = parts.length
          ? '<span class="card-stats">' + esc(parts.join(' · ')) + '</span>'
          : '';
        return (
          '<div class="card" data-url="' + escAttr(a.url) + '">' +
            '<div class="card-title">' + esc(a.title) + '</div>' +
            '<div class="card-meta">' + tags + stats + '</div>' +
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

    // Signal ready so the extension can restore previous state on panel reopen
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
