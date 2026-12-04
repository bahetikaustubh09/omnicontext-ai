import { Conversation, MessageTurn, CCMFSchema, CompressionLevel, ArenaExportChoice } from '../types';

/**
 * PII & Secret Detection Rules
 */
const SECRET_PATTERNS = [
  { name: 'OpenAI API Key', regex: /sk-(?:proj-)?[a-zA-Z0-9_-]{32,}/g, replacement: '[REDACTED_OPENAI_KEY]' },
  { name: 'Anthropic API Key', regex: /sk-ant-[a-zA-Z0-9_-]{32,}/g, replacement: '[REDACTED_ANTHROPIC_KEY]' },
  { name: 'GitHub Token', regex: /(?:ghp|gho|ghu|ghs|ghr|github_pat)_[a-zA-Z0-9_]{36,}/g, replacement: '[REDACTED_GITHUB_TOKEN]' },
  { name: 'AWS Access Key', regex: /AKIA[0-9A-Z]{16}/g, replacement: '[REDACTED_AWS_KEY]' },
  { name: 'JWT Token', regex: /eyJ[a-zA-Z0-9_-]{10,}\.eyJ[a-zA-Z0-9_-]{10,}\.[a-zA-Z0-9_-]{10,}/g, replacement: '[REDACTED_JWT]' },
  { name: 'Generic Secret Env', regex: /(?:API_KEY|SECRET_KEY|PASSWORD|PRIVATE_KEY|AUTH_TOKEN)\s*[:=]\s*["']?([^\s"']{8,})["']?/gi, replacement: '$1: [REDACTED_SECRET]' },
  { name: 'Email Address', regex: /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, replacement: '[REDACTED_EMAIL]' }
];

export class CompressionEngine {
  /**
   * Redacts sensitive keys, tokens, and PII from text
   */
  public static redactSecrets(text: string): string {
    let sanitized = text;
    for (const pattern of SECRET_PATTERNS) {
      sanitized = sanitized.replace(pattern.regex, pattern.replacement);
    }
    return sanitized;
  }

  /**
   * Filters turns based on LMSYS Arena user choice
   */
  public static filterArenaTurns(turns: MessageTurn[], choice: ArenaExportChoice): MessageTurn[] {
    if (choice === 'model_a') {
      return turns.filter(t => t.role === 'user' || t.role === 'model_a');
    }
    if (choice === 'model_b') {
      return turns.filter(t => t.role === 'user' || t.role === 'model_b');
    }
    return turns;
  }

  /**
   * Deduplicates code blocks across turns to extract the latest working state of each file
   */
  public static extractActiveCodebase(turns: MessageTurn[]): Record<string, string> {
    const fileMap: Record<string, string> = {};
    let unnamedCount = 1;

    for (const turn of turns) {
      for (const block of turn.codeBlocks) {
        let filename = block.filename;
        if (!filename) {
          // Try to detect filename from first line comment (e.g., // src/App.tsx or # filename.py)
          const firstLine = block.code.split('\n')[0]?.trim() || '';
          const match = firstLine.match(/^(?:\/\/|#|\/\*|<!--)\s*([\w.-]+\.[a-zA-Z0-9]+)/);
          if (match && match[1]) {
            filename = match[1];
          } else {
            filename = `snippet_${unnamedCount}.${this.getExtensionFromLang(block.language)}`;
            unnamedCount++;
          }
        }
        // Always overwrite with the latest version in the conversation
        fileMap[filename] = block.code;
      }
    }

    return fileMap;
  }

  /**
   * Compresses conversation to Compact Context Memory Format (CCMF v2.0)
   */
  public static generateCCMF(
    conv: Conversation,
    pinnedNotes: string[],
    openingPrompt: string,
    level: CompressionLevel,
    arenaChoice: ArenaExportChoice,
    redact: boolean
  ): CCMFSchema {
    let turns = this.filterArenaTurns(conv.turns, arenaChoice);
    if (redact) {
      turns = turns.map(t => ({
        ...t,
        content: this.redactSecrets(t.content),
        thinking: t.thinking ? this.redactSecrets(t.thinking) : undefined
      }));
    }

    const activeCodebase = this.extractActiveCodebase(turns);
    const keyFacts = this.extractKeyDecisions(turns);
    const recentTurnsCount = level === 'ultra_ccmf' ? 3 : level === 'balanced' ? 6 : turns.length;
    const recentTurns = turns.slice(-recentTurnsCount).map(t => ({
      role: t.role,
      thinking_summary: t.thinking ? t.thinking.slice(0, 150) + '...' : undefined,
      content: level === 'ultra_ccmf' ? this.pruneText(t.content) : t.content
    }));

    const rawCharCount = conv.turns.map(t => t.content).join(' ').length;
    const originalTokens = Math.ceil(rawCharCount / 4);

    const ccmf: CCMFSchema = {
      ccmf_version: '2.0',
      meta: {
        source_platform: conv.platformName,
        source_url: conv.url,
        exported_at: new Date().toISOString(),
        title: conv.title,
        original_tokens: originalTokens,
        compressed_tokens: 0,
        savings_percent: 0
      },
      pinned_rules: pinnedNotes.filter(n => n.trim().length > 0),
      executive_summary: conv.title,
      key_decisions_and_facts: keyFacts,
      active_codebase_state: activeCodebase,
      recent_verbatim_turns: recentTurns,
      continuation_directive: openingPrompt || 'Continue the conversation with full awareness of the codebase and key decisions above.'
    };

    const ccmfString = JSON.stringify(ccmf);
    const compressedTokens = Math.ceil(ccmfString.length / 4);
    const savings = Math.max(0, Math.round(((originalTokens - compressedTokens) / originalTokens) * 100));

    ccmf.meta.compressed_tokens = compressedTokens;
    ccmf.meta.savings_percent = savings;

    return ccmf;
  }

  /**
   * Prunes conversational filler (apologies, disclaimers, politeness)
   */
  public static pruneText(text: string): string {
    return text
      .replace(/^(Sure|Certainly|Of course|I'd be happy to help|As an AI|I apologize for the confusion).*?[.!\n]/gim, '')
      .replace(/Let me know if you need anything else!/gim, '')
      .replace(/Hope this helps!/gim, '')
      .trim();
  }

  private static extractKeyDecisions(turns: MessageTurn[]): string[] {
    const decisions: string[] = [];
    const decisionKeywords = ['decided to', 'chosen', 'switched to', 'fixed by', 'root cause', 'requirement:'];

    turns.forEach(t => {
      const lines = t.content.split('\n');
      lines.forEach(l => {
        const lower = l.toLowerCase();
        if (decisionKeywords.some(kw => lower.includes(kw)) && l.trim().length > 15 && l.trim().length < 200) {
          decisions.push(l.trim().replace(/^[-*•]\s*/, ''));
        }
      });
    });

    return decisions.slice(0, 10);
  }

  private static getExtensionFromLang(lang: string): string {
    const map: Record<string, string> = {
      typescript: 'ts',
      javascript: 'js',
      python: 'py',
      html: 'html',
      css: 'css',
      json: 'json',
      rust: 'rs',
      cpp: 'cpp',
      c: 'c',
      csharp: 'cs',
      sql: 'sql'
    };
    return map[lang.toLowerCase()] || 'txt';
  }
}