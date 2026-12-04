import { CCMFSchema, CompressionLevel, Conversation, MessageTurn } from '../types';

export class CompressionEngine {
  // Regex patterns to scrub sensitive data before exporting
  private static readonly SECRET_PATTERNS = [
    /sk-[a-zA-Z0-9]{20,T3BlbkFJ[a-zA-Z0-9]{20,}/g, // OpenAI
    /sk-ant-api03-[a-zA-Z0-9\-_]{80,}/g,           // Anthropic
    /ghp_[a-zA-Z0-9]{36}/g,                        // GitHub PAT
    /gho_[a-zA-Z0-9]{36}/g,                        // GitHub OAuth
    /AKIA[0-9A-Z]{16}/g,                           // AWS Access Key
    /ey[A-Za-z0-9-_=]+\.[A-Za-z0-9-_=]+\.?[A-Za-z0-9-_.+/=]*/g, // JWT Tokens
    /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g,          // Emails
  ];

  public static redactSecrets(text: string): string {
    let sanitized = text;
    for (const pattern of this.SECRET_PATTERNS) {
      sanitized = sanitized.replace(pattern, '[REDACTED_SECRET]');
    }
    return sanitized;
  }

  public static filterArenaTurns(turns: MessageTurn[], choice: 'both' | 'model_a' | 'model_b'): MessageTurn[] {
    if (choice === 'both') return turns;
    const targetTag = choice === 'model_a' ? 'Model A' : 'Model B';
    return turns.filter((t) => t.role === 'user' || t.modelTag === targetTag || !t.modelTag);
  }

  public static extractActiveCodebase(turns: MessageTurn[]): Record<string, string> {
    const codebase: Record<string, string> = {};
    let fallbackCount = 1;

    turns.forEach((turn) => {
      if (!turn.codeBlocks) return;
      turn.codeBlocks.forEach((block) => {
        const filename = block.filename || `snippet_${fallbackCount++}.${block.language || 'txt'}`;
        codebase[filename] = block.code;
      });
    });

    return codebase;
  }

  public static generateCCMF(
    conv: Conversation,
    level: CompressionLevel = 'balanced',
    shouldRedact: boolean = true,
    pinnedInput?: string | string[]
  ): CCMFSchema {
    // FIX: Safely parse pinned rules whether string or array
    let safePinnedRules: string[] = [];
    if (Array.isArray(pinnedInput)) {
      safePinnedRules = pinnedInput.map((r) => String(r).trim()).filter(Boolean);
    } else if (typeof pinnedInput === 'string' && pinnedInput.trim().length > 0) {
      safePinnedRules = pinnedInput
        .split('\n')
        .map((r) => r.trim())
        .filter(Boolean);
    }

    const activeCodebase = this.extractActiveCodebase(conv.turns);

    // Filter turns based on compression level
    let targetTurns: MessageTurn[] = [];
    if (level === 'ultra_ccmf') {
      targetTurns = conv.turns.slice(-3); // Last 3 turns only
    } else if (level === 'balanced') {
      targetTurns = conv.turns.slice(-6); // Last 6 turns
    } else {
      targetTurns = conv.turns; // Raw: all turns
    }

    const processedTurns = targetTurns.map((t) => ({
      role: t.role,
      content: shouldRedact ? this.redactSecrets(t.content) : t.content,
      modelTag: t.modelTag,
    }));

    const originalTokens = conv.turns.reduce(
      (acc, t) => acc + Math.ceil(t.content.split(/\s+/).length * 1.33),
      0
    );

    const compressedContentLength =
      processedTurns.reduce((acc, t) => acc + t.content.split(/\s+/).length, 0) +
      Object.values(activeCodebase).reduce((acc, code) => acc + code.split(/\s+/).length, 0);

    const compressedTokens = Math.ceil(compressedContentLength * 1.33);
    const reductionPct =
      originalTokens > 0
        ? Math.max(0, Math.round(((originalTokens - compressedTokens) / originalTokens) * 100))
        : 0;

    return {
      version: '2.0',
      meta: {
        title: conv.title,
        source_platform: conv.platform,
        exported_at: new Date().toISOString(),
      },
      pinned_rules: safePinnedRules,
      active_codebase_state: activeCodebase,
      key_decisions: [
        `Captured from ${conv.platform} session with ${conv.turns.length} total dialogue turns.`,
        `Active files extracted: ${Object.keys(activeCodebase).join(', ') || 'None'}.`,
      ],
      turns: processedTurns,
      metrics: {
        original_estimated_tokens: originalTokens,
        compressed_estimated_tokens: compressedTokens,
        token_reduction_pct: reductionPct,
      },
    };
  }
}