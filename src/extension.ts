import * as vscode from 'vscode';
import { ContextParser } from './parser/contextParser';
import { DailyDevApi } from './services/dailyDevApi';
import { AnalyticsService } from './services/analytics';
import { DailyContextWebviewProvider } from './views/webviewProvider';

export function activate(context: vscode.ExtensionContext) {
  const provider = new DailyContextWebviewProvider(context.extensionUri);

  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider(
      DailyContextWebviewProvider.viewType,
      provider,
      { webviewOptions: { retainContextWhenHidden: true } }
    )
  );

  let debounceTimer: ReturnType<typeof setTimeout> | undefined;

  context.subscriptions.push(
    vscode.window.onDidChangeTextEditorSelection(async (event) => {
      clearTimeout(debounceTimer);

      debounceTimer = setTimeout(async () => {
        const selection = event.textEditor.selection;
        if (selection.isEmpty) {
  // Clear the sidebar here instead of just returning
provider.setArticles([], false);  // false = no selection  return;
}

        const selectedText = event.textEditor.document.getText(selection).trim();
        if (!selectedText) {
          return;
        }

        const keywords = ContextParser.extractKeywords(selectedText);
        if (keywords.length === 0) {
          return;
        }

        const query = keywords.join(' ');
        provider.setLoading(true);

        try {
          const articles = await DailyDevApi.fetchArticles(query);
          AnalyticsService.trackActivity(articles.flatMap((a) => a.tags));
          provider.setArticles(articles);
        } catch (error) {
          const message = error instanceof Error ? error.message : 'Failed to fetch articles';
          provider.setError(message);
          vscode.window.showErrorMessage(`Daily Context: ${message}`);
        } finally {
          provider.setLoading(false);
        }
      }, 800);
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('daily-context.search', () => {
      // TODO: Phase 2 — open a QuickPick input for manual search and deep-link to daily.dev results
      vscode.window.showInformationMessage(
        'Daily Context: Highlight any code to surface relevant articles.'
      );
    })
  );
}

export function deactivate() {}
