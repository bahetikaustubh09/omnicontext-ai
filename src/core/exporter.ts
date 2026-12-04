import JSZip from 'jszip';
import { Conversation, MessageTurn } from '../types';
import { CompressionEngine } from './compression';

const CODE_FENCE = String.fromCharCode(96, 96, 96);

export class ChatExporter {
  // FIX: Guarantees raw string is converted to a Blob so createObjectURL never throws
  public static triggerDownload(content: Blob | string, filename: string, mimeType: string = 'text/plain'): void {
    const blob = content instanceof Blob ? content : new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 200);
  }

  public static exportMarkdown(
    conv: Conversation,
    options: { includeFrontmatter?: boolean; includeThinking?: boolean; shouldRedact?: boolean } = {}
  ): string {
    const { includeFrontmatter = true, includeThinking = true, shouldRedact = true } = options;
    const lines: string[] = [];

    if (includeFrontmatter) {
      lines.push('---');
      lines.push(`title: "${conv.title.replace(/"/g, '\\"')}"`);
      lines.push(`source: "${conv.platform}"`);
      lines.push(`url: "${conv.url}"`);
      lines.push(`date: "${new Date(conv.timestamp).toISOString()}"`);
      lines.push(`turns: ${conv.turns.length}`);
      lines.push('tags: [omnicontext, ai-chat, export]');
      lines.push('---\n');
    }

    lines.push(`# ${conv.title}\n`);

    conv.turns.forEach((turn, idx) => {
      const author = turn.modelTag ? `${turn.authorName || turn.role} (${turn.modelTag})` : turn.authorName || turn.role;
      lines.push(`### [${author.toUpperCase()}]`);

      if (includeThinking && turn.thinking) {
        lines.push('<details>');
        lines.push('<summary>💭 Extended Thinking / Reasoning Trace</summary>\n');
        lines.push(shouldRedact ? CompressionEngine.redactSecrets(turn.thinking) : turn.thinking);
        lines.push('\n</details>\n');
      }

      const content = shouldRedact ? CompressionEngine.redactSecrets(turn.content) : turn.content;
      lines.push(content);
      lines.push('\n---\n');
    });

    return lines.join('\n');
  }

  public static async exportZip(
    conv: Conversation,
    options: { includeFrontmatter?: boolean; includeThinking?: boolean; shouldRedact?: boolean } = {}
  ): Promise<Blob> {
    const zip = new JSZip();

    // 1. Full conversation Markdown
    const md = this.exportMarkdown(conv, options);
    zip.file('conversation.md', md);

    // 2. Compact Context Memory JSON (CCMF v2.0)
    const ccmf = CompressionEngine.generateCCMF(conv, 'balanced', options.shouldRedact ?? true);
    zip.file('ccmf_memory.json', JSON.stringify(ccmf, null, 2));

    // 3. Extracted Codebase folder
    const codeFolder = zip.folder('code');
    if (codeFolder) {
      const codebase = CompressionEngine.extractActiveCodebase(conv.turns);
      for (const [filename, code] of Object.entries(codebase)) {
        codeFolder.file(filename, code);
      }
    }

    const blob = await zip.generateAsync({ type: 'blob' });
    this.triggerDownload(blob, `${conv.title.replace(/[^a-z0-9]/gi, '_').toLowerCase()}_bundle.zip`, 'application/zip');
    return blob;
  }

  public static exportCSV(conv: Conversation, shouldRedact: boolean = true): string {
    const headers = ['TurnIndex', 'Role', 'ModelTag', 'ContentLength', 'Content'];
    const rows: string[] = [headers.join(',')];

    conv.turns.forEach((turn, idx) => {
      let content = shouldRedact ? CompressionEngine.redactSecrets(turn.content) : turn.content;
      content = `"${content.replace(/"/g, '""')}"`;
      const row = [idx + 1, turn.role, turn.modelTag || 'N/A', turn.content.length, content];
      rows.push(row.join(','));
    });

    return rows.join('\n');
  }
}