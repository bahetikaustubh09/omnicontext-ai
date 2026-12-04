import JSZip from 'jszip';
import { Conversation, MessageTurn } from '../types';
import { CompressionEngine } from './compression';

export class ChatExporter {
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

  // --- NATIVE HIGH-RESOLUTION CHROME PDF EXPORT ---
  public static exportPdf(conv: Conversation, shouldRedact: boolean = true): void {
    const turnsHtml = conv.turns.map((turn, idx) => {
      let content = shouldRedact ? CompressionEngine.redactSecrets(turn.content) : turn.content;
      const formattedContent = this.formatMarkdownToHtml(content);

      const roleClass = turn.role === 'user' ? 'role-user' : 'role-assistant';
      const roleName = turn.modelTag ? `${turn.authorName || turn.role} [${turn.modelTag}]` : turn.authorName || turn.role;

      let thinkingHtml = '';
      if (turn.thinking) {
        const thinkingContent = shouldRedact ? CompressionEngine.redactSecrets(turn.thinking) : turn.thinking;
        thinkingHtml = `
          <div class="thinking-box">
            <div class="thinking-header">💭 Extended Reasoning Trace:</div>
            <div class="thinking-body">${this.escapeHtml(thinkingContent).replace(/\n/g, '<br/>')}</div>
          </div>
        `;
      }

      return `
        <div class="turn-card ${roleClass}">
          <div class="turn-header">
            <span class="turn-badge">${roleName.toUpperCase()}</span>
            <span class="turn-index">Turn #${idx + 1}</span>
          </div>
          ${thinkingHtml}
          <div class="turn-content">${formattedContent}</div>
        </div>
      `;
    }).join('\n');

    const totalWords = conv.turns.reduce((acc, t) => acc + t.content.split(/\s+/).length, 0);

    const fullHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>${this.escapeHtml(conv.title)} - OmniContext AI Report</title>
  <style>
    @page {
      size: A4;
      margin: 16mm 14mm 16mm 14mm;
      @bottom-right {
        content: counter(page);
      }
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      color: #0f172a;
      background: #f8fafc;
      padding: 24px;
      line-height: 1.6;
      font-size: 13.5px;
    }
    .no-print-bar {
      position: sticky;
      top: 0;
      background: #0f172a;
      color: white;
      padding: 12px 24px;
      margin: -24px -24px 24px -24px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      box-shadow: 0 4px 12px rgba(0,0,0,0.15);
      z-index: 1000;
    }
    .btn-print {
      background: #0284c7;
      color: white;
      border: none;
      padding: 8px 18px;
      border-radius: 6px;
      font-weight: 700;
      font-size: 13px;
      cursor: pointer;
    }
    .btn-print:hover { background: #0369a1; }
    .doc-container {
      max-width: 860px;
      margin: 0 auto;
      background: #ffffff;
      padding: 36px 42px;
      border-radius: 12px;
      box-shadow: 0 2px 10px rgba(0,0,0,0.05);
    }
    .doc-header {
      border-bottom: 2px solid #e2e8f0;
      padding-bottom: 20px;
      margin-bottom: 28px;
    }
    .platform-tag {
      background: #0284c7;
      color: #ffffff;
      font-size: 11px;
      font-weight: 800;
      padding: 3px 10px;
      border-radius: 9999px;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      display: inline-block;
      margin-bottom: 8px;
    }
    .doc-title {
      font-size: 24px;
      font-weight: 800;
      color: #0f172a;
      line-height: 1.3;
      margin-bottom: 12px;
    }
    .doc-meta {
      display: flex;
      flex-wrap: wrap;
      gap: 16px;
      color: #64748b;
      font-size: 12px;
      font-weight: 500;
    }
    .turn-card {
      margin-bottom: 22px;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 16px 20px;
      background: #ffffff;
      page-break-inside: avoid;
      break-inside: avoid;
    }
    .turn-card.role-user {
      background: #f8fafc;
      border-left: 4px solid #0284c7;
    }
    .turn-card.role-assistant {
      border-left: 4px solid #10b981;
    }
    .turn-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 10px;
      border-bottom: 1px solid #f1f5f9;
      padding-bottom: 6px;
    }
    .turn-badge {
      font-size: 11px;
      font-weight: 700;
      color: #334155;
    }
    .turn-index {
      font-size: 11px;
      color: #94a3b8;
    }
    .turn-content {
      color: #1e293b;
      word-break: break-word;
    }
    .turn-content p {
      margin-bottom: 10px;
    }
    .thinking-box {
      background: #f1f5f9;
      border-left: 3px solid #94a3b8;
      padding: 10px 14px;
      border-radius: 4px;
      margin-bottom: 12px;
      font-size: 12px;
    }
    .thinking-header {
      font-weight: 700;
      color: #475569;
      margin-bottom: 4px;
    }
    .thinking-body {
      color: #64748b;
      font-family: monospace;
    }
    pre {
      background: #0f172a;
      color: #f8fafc;
      padding: 12px 16px;
      border-radius: 6px;
      overflow-x: auto;
      font-family: Consolas, Monaco, "Courier New", monospace;
      font-size: 12px;
      line-height: 1.45;
      margin: 12px 0;
      page-break-inside: avoid;
      break-inside: avoid;
    }
    code {
      font-family: Consolas, Monaco, "Courier New", monospace;
      font-size: 12px;
      background: #e2e8f0;
      color: #0f172a;
      padding: 2px 5px;
      border-radius: 4px;
    }
    pre code {
      background: transparent;
      color: inherit;
      padding: 0;
    }
    @media print {
      body { background: #ffffff; padding: 0; }
      .no-print-bar { display: none !important; }
      .doc-container { box-shadow: none; padding: 0; max-width: 100%; }
      .turn-card { page-break-inside: avoid; break-inside: avoid; }
    }
  </style>
</head>
<body>
  <div class="no-print-bar">
    <div>⚡ <strong>OmniContext AI Pro</strong> — Print-Ready PDF Preview</div>
    <button class="btn-print" onclick="window.print()">🖨️ Save as PDF / Print</button>
  </div>
  <div class="doc-container">
    <div class="doc-header">
      <span class="platform-tag">${this.escapeHtml(conv.platform)}</span>
      <h1 class="doc-title">${this.escapeHtml(conv.title)}</h1>
      <div class="doc-meta">
        <span>📅 ${new Date(conv.timestamp).toLocaleDateString()} ${new Date(conv.timestamp).toLocaleTimeString()}</span>
        <span>💬 ${conv.turns.length} Interaction Turns</span>
        <span>📝 ~${totalWords.toLocaleString()} Words</span>
        <span>🔗 ${this.escapeHtml(conv.url || 'Web Chat Session')}</span>
      </div>
    </div>
    <div class="turns-body">
      ${turnsHtml}
    </div>
  </div>
  <script>
    // Automatically trigger Chrome Print dialog once loaded
    window.addEventListener('load', () => {
      setTimeout(() => {
        window.print();
      }, 500);
    });
  </script>
</body>
</html>`;

    const blob = new Blob([fullHtml], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    chrome.tabs.create({ url });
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

    const md = this.exportMarkdown(conv, options);
    zip.file('conversation.md', md);

    const ccmf = CompressionEngine.generateCCMF(conv, 'balanced', options.shouldRedact ?? true);
    zip.file('ccmf_memory.json', JSON.stringify(ccmf, null, 2));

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

  private static formatMarkdownToHtml(md: string): string {
    let html = this.escapeHtml(md);

    // Code blocks
    html = html.replace(/```([a-z0-9_-]*)\n([\s\S]*?)```/gi, (_, lang, code) => {
      return `<pre><code>${code.trim()}</code></pre>`;
    });

    // Inline code
    html = html.replace(/`([^`]+)`/g, '<code>$1</code>');

    // Bold & Italics
    html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    html = html.replace(/\*([^*]+)\*/g, '<em>$1</em>');

    // Headers
    html = html.replace(/^### (.*$)/gim, '<h4>$1</h4>');
    html = html.replace(/^## (.*$)/gim, '<h3>$1</h3>');
    html = html.replace(/^# (.*$)/gim, '<h2>$1</h2>');

    // Line breaks
    html = html.replace(/\n\n+/g, '</p><p>');
    html = html.replace(/\n/g, '<br/>');

    return `<p>${html}</p>`;
  }

  private static escapeHtml(str: string): string {
    return str.replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m] || m));
  }
}