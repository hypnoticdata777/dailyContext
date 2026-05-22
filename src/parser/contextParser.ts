export class ContextParser {
  // ========================================
  // PATTERN 1: IMPORT STATEMENTS (EXPANDED)
  // ========================================

  // JavaScript/TypeScript ES6 imports
  private static readonly ES6_IMPORT_RE =
    /import\s+(?:[\w*{}\s,]+\s+from\s+)?['"]([^'"]+)['"]/g;

  // JavaScript/TypeScript CommonJS
  private static readonly COMMONJS_REQUIRE_RE = /require\s*\(\s*['"]([^'"]+)['"]\s*\)/g;

  // Python imports: import X, from X import Y
  private static readonly PYTHON_IMPORT_RE =
    /(?:from\s+([a-zA-Z0-9_.]+)\s+import|import\s+([a-zA-Z0-9_.]+))/g;

  // Go imports: import "pkg" or import ("pkg1" "pkg2")
  private static readonly GO_IMPORT_RE = /import\s+(?:\([\s\S]*?\)|['"]([^'"]+)['"])/g;

  // Rust use statements: use std::collections::HashMap;
  private static readonly RUST_USE_RE = /use\s+([\w:]+)(?:::[\w]+)*/g;

  // Java imports: import java.util.ArrayList;
  private static readonly JAVA_IMPORT_RE = /import\s+([\w.]+);?/g;

  // ========================================
  // PATTERN 2: ERROR/EXCEPTION NAMES
  // ========================================
  private static readonly ERROR_NAME_RE =
    /\b([A-Z][a-zA-Z]*(?:Error|Exception|Failure|Fault))\b/g;

  // ========================================
  // PATTERN 3: CODE KEYWORDS (EXPANDED)
  // ========================================
  private static readonly CODE_KEYWORDS_RE =
    /\b(async|await|fetch|axios|request|response|api|http|https|rest|graphql|promise|callback|json|xml|data|query|mutation|endpoint|route|handler|controller|middleware|auth|token|jwt|oauth|cors|webhook|websocket|socket|redis|mongodb|postgres|mysql|sqlite|docker|kubernetes|react|vue|angular|django|flask|fastapi|express|nextjs|nestjs|spring|springboot|gin|gorm|tokio|serde|pandas|numpy|sklearn|tensorflow|pytorch|useState|useEffect|useContext|useReducer|useMemo|useCallback)\b/gi;

  // ========================================
  // NOISE WORDS TO FILTER OUT
  // ========================================
  private static readonly NOISE_WORDS = new Set([
    'import', 'from', 'require', 'use', 'const', 'let', 'var', 'function',
    'export', 'default', 'class', 'interface', 'type', 'enum',
    'the', 'a', 'an', 'is', 'are', 'was', 'were', 'be', 'been',
    'if', 'else', 'for', 'while', 'do', 'switch', 'case', 'break',
    'return', 'new', 'this', 'super', 'static', 'public', 'private',
    'protected', 'void', 'int', 'string', 'boolean', 'true', 'false'
  ]);

  static extractKeywords(rawText: string): string[] {
    const keywords = new Set<string>();

    // Pattern 1a: ES6 import statements — extract package name (strip scoped prefix only for display)
    for (const match of rawText.matchAll(this.ES6_IMPORT_RE)) {
      const pkg = this._normalizePackageName(match[1]);
      if (pkg) {
        keywords.add(pkg);
      }
    }

    // Pattern 1b: CommonJS require() calls
    for (const match of rawText.matchAll(this.COMMONJS_REQUIRE_RE)) {
      const pkg = this._normalizePackageName(match[1]);
      if (pkg) {
        keywords.add(pkg);
      }
    }

    // Pattern 1c: Python imports
    for (const match of rawText.matchAll(this.PYTHON_IMPORT_RE)) {
      const pkg = match[1] || match[2];
      if (pkg) {
        // Extract first part before dot: pandas.core → pandas
        const basePkg = pkg.split('.')[0];
        keywords.add(basePkg);
      }
    }

    // Pattern 1d: Go imports
    for (const match of rawText.matchAll(this.GO_IMPORT_RE)) {
      if (match[1]) {
        // Extract package name from path: github.com/gin-gonic/gin → gin
        const parts = match[1].split('/');
        const pkgName = parts[parts.length - 1];
        keywords.add(pkgName);
      }
    }

    // Pattern 1e: Rust use statements
    for (const match of rawText.matchAll(this.RUST_USE_RE)) {
      // Extract components: std::collections::HashMap → std, collections, HashMap
      const components = match[1].split('::');
      components.forEach(comp => {
        if (comp && comp.length > 2) {
          keywords.add(comp);
        }
      });
    }

    // Pattern 1f: Java imports
    for (const match of rawText.matchAll(this.JAVA_IMPORT_RE)) {
      // Extract class name: java.util.ArrayList → ArrayList
      const parts = match[1].split('.');
      const className = parts[parts.length - 1];
      if (className && className.length > 2) {
        keywords.add(className);
      }
      // Also add middle parts for frameworks: org.springframework.boot.SpringApplication → spring, boot, SpringApplication
      if (parts.length > 2) {
        for (let i = 1; i < parts.length; i++) {
          const part = parts[i];
          if (part && part.length > 2 && /^[a-z]/.test(part)) {
            keywords.add(part);
          }
        }
      }
    }

    // Pattern 2: Exception / Error class names
    for (const match of rawText.matchAll(this.ERROR_NAME_RE)) {
      keywords.add(match[1]);
    }

    // Pattern 3: Code keywords (async, fetch, etc.)
    for (const match of rawText.matchAll(this.CODE_KEYWORDS_RE)) {
      keywords.add(match[1].toLowerCase());
    }

    // Pattern 4: Fallback for short selections (LOWERED THRESHOLD from 200 to 100)
    if (keywords.size === 0 && rawText.trim().length < 100) {
      rawText
        .trim()
        .split(/\s+/)
        .filter((word) => /^[a-zA-Z][a-zA-Z0-9_-]{1,}$/.test(word)) // Changed from {2,} to {1,} to catch 2-letter words
        .forEach((word) => keywords.add(word));
    }

    // ========================================
    // POST-PROCESSING: CLEAN & FILTER
    // ========================================

    const cleanedKeywords = new Set<string>();

    for (let keyword of keywords) {
      // Strip special characters: ; : . { } ( ) [ ]
      keyword = keyword.replace(/[;:.\{\}\(\)\[\]]/g, '');

      // Skip if empty after cleaning
      if (!keyword) continue;

      // Skip noise words
      if (this.NOISE_WORDS.has(keyword.toLowerCase())) continue;

      // Skip single characters
      if (keyword.length < 2) continue;

      // Add to cleaned set
      cleanedKeywords.add(keyword);
    }

    return Array.from(cleanedKeywords);
  }

  // Strips leading ./ ../ path segments and keeps the bare package name.
  // Preserves scoped package names like @tanstack/react-query as-is.
  private static _normalizePackageName(raw: string): string {
    if (raw.startsWith('.')) {
      return '';
    }
    // For scoped packages keep the full scope/name (e.g. @tanstack/react-query)
    if (raw.startsWith('@')) {
      const parts = raw.split('/');
      return parts.length >= 2 ? `${parts[0]}/${parts[1]}` : raw;
    }
    return raw.split('/')[0];
  }
}
