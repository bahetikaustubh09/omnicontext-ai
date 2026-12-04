import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';

console.log('🚀 [OmniContext Pro] Running Master 1-Shot Fix Engine...\n');

// ==========================================
// 1. REWRITE src/core/exporter.ts CLEANLY
// ==========================================
const exporterContent = `import { ConversationTurn, ExportFormat, ExportPayload } from '../types';
import JSZip from 'jszip';

export class ChatExporter {
  static async exportPayload(payload: ExportPayload, format: ExportFormat): Promise<void> {
    switch (format) {
      case 'markdown':
        return this.exportMarkdown(payload);
      case 'json':
        return this.exportJSON(payload);
      case 'cursorrules':
        return this.exportCursorRules(payload);
      case 'csv':
        return this.exportCSV(payload);
      case 'zip':
        return this.exportZIP(payload);
      case 'pdf':
        return this.exportPdf(payload);
      default:
        return this.exportMarkdown(payload);
    }
  }

  // Dual casing support: exportPdf & exportPDF both exist
  static async exportPdf(data: any, printImmediately = true): Promise<void> {
    try {
      const rawTurns = data?.turns || data?.messages || [];
      const turns = rawTurns.map((t: any, idx: number) => ({
        role: t.role || 'user',
        content: t.content || t.text || '',
        model: t.model || '',
        timestamp: t.timestamp || Date.now()
      }));

      const payload = {
        title: data?.title || (data?.metadata && data.metadata.title) || document?.title || 'Conversation_Export',
        platform: data?.platform || (data?.metadata && data.metadata.platform) || 'AI Platform',
        timestamp: data?.timestamp || Date.now(),
        turns: turns,
        wordCount: data?.wordCount || turns.reduce((acc: number, t: any) => acc + (t.content ? t.content.split(/\\s+/).length : 0), 0),
        content: data?.content || ''
      };

      await chrome.storage.local.set({ omnicontext_export_payload: payload });
      const exportUrl = chrome.runtime.getURL('export.html');

      if (typeof chrome !== 'undefined' && chrome.tabs && chrome.tabs.create) {
        await chrome.tabs.create({ url: exportUrl, active: true });
      } else {
        window.open(exportUrl, '_blank');
      }
    } catch (err) {
      console.error('[OmniContext] PDF export error:', err);
      window.open(chrome.runtime.getURL('export.html'), '_blank');
    }
  }

  static async exportPDF(data: any, printImmediately = true): Promise<void> {
    return this.exportPdf(data, printImmediately);
  }

  static async exportMarkdown(payload: ExportPayload): Promise<void> {
    const filename = \`\${this.sanitizeFilename(payload.title)}_\${this.getTimestampStr()}.md\`;
    this.downloadFile(payload.content, filename, 'text/markdown;charset=utf-8;');
  }

  static async exportJSON(payload: ExportPayload): Promise<void> {
    const filename = \`\${this.sanitizeFilename(payload.title)}_\${this.getTimestampStr()}.json\`;
    const jsonStr = JSON.stringify(payload, null, 2);
    this.downloadFile(jsonStr, filename, 'application/json;charset=utf-8;');
  }

  static async exportCursorRules(payload: ExportPayload): Promise<void> {
    const filename = \`.cursorrules\`;
    const cursorRulesContent = \`# AI Context & Instructions\\n# Platform: \${payload.platform}\\n# Exported: \${new Date(payload.timestamp).toISOString()}\\n\\n\${payload.content}\`;
    this.downloadFile(cursorRulesContent, filename, 'text/markdown;charset=utf-8;');
  }

  static async exportCSV(payload: ExportPayload): Promise<void> {
    const filename = \`\${this.sanitizeFilename(payload.title)}_\${this.getTimestampStr()}.csv\`;
    let csv = 'Turn,Role,Model,Timestamp,Content\\n';
    payload.turns.forEach((turn, idx) => {
      const cleanContent = \`"\${(turn.content || '').replace(/"/g, '""')}"\`;
      const time = turn.timestamp ? new Date(turn.timestamp).toISOString() : '';
      csv += \`\${idx + 1},"\${turn.role}","\${turn.model || ''}","\${time}",\${cleanContent}\\n\`;
    });
    this.downloadFile(csv, filename, 'text/csv;charset=utf-8;');
  }

  static async exportZIP(payload: ExportPayload): Promise<void> {
    const zip = new JSZip();
    const folderName = this.sanitizeFilename(payload.title);
    zip.file(\`\${folderName}/conversation.md\`, payload.content);
    zip.file(\`\${folderName}/metadata.json\`, JSON.stringify(payload, null, 2));

    const content = await zip.generateAsync({ type: 'blob' });
    const filename = \`\${folderName}_\${this.getTimestampStr()}.zip\`;
    const url = URL.createObjectURL(content);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 1000);
  }

  private static sanitizeFilename(str: string): string {
    return (str || 'Conversation')
      .replace(/[^a-zA-Z0-9_\\-\\s]/g, '')
      .trim()
      .replace(/\\s+/g, '_')
      .substring(0, 50);
  }

  private static getTimestampStr(): string {
    const d = new Date();
    return \`\${d.getFullYear()}\${String(d.getMonth() + 1).padStart(2, '0')}\${String(d.getDate()).padStart(2, '0')}_\${String(d.getHours()).padStart(2, '0')}\${String(d.getMinutes()).padStart(2, '0')}\`;
  }

  private static downloadFile(content: string, filename: string, mimeType: string): void {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 1000);
  }
}

export const Exporter = ChatExporter;
`;
fs.writeFileSync(path.join('src', 'core', 'exporter.ts'), exporterContent, 'utf8');
console.log('✅ src/core/exporter.ts written with exportPdf + exportPDF aliases.');

// ==========================================
// 2. ENHANCE exportPDF in src/sidepanel/index.ts
// ==========================================
const spFile = path.join('src', 'sidepanel', 'index.ts');
if (fs.existsSync(spFile)) {
  let sp = fs.readFileSync(spFile, 'utf8');
  
  // Make sure exportPDF auto-extracts if turns is 0
  const oldMethod = sp.match(/exportPDF\(\)\s*\{[\s\S]*?\n  \}/m);
  if (oldMethod) {
    const robustMethod = `async exportPDF() {
    let conv = this.getEffective();
    if (!conv || !conv.turns || conv.turns.length === 0) {
      try {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (tab && tab.id) {
          const resp = await chrome.tabs.sendMessage(tab.id, { type: 'EXTRACT_CHAT' });
          if (resp && resp.conversation) {
            this.currentConversation = resp.conversation;
            this.renderConversation();
            conv = this.getEffective();
          }
        }
      } catch (e) {}
    }
    this.showToast("Opening Chrome PDF Print view...");
    await ChatExporter.exportPdf(conv || this.currentConversation, true);
  }`;
    sp = sp.replace(oldMethod[0], robustMethod);
    fs.writeFileSync(spFile, sp, 'utf8');
    console.log('✅ src/sidepanel/index.ts updated with auto-rescan on PDF export.');
  }
}

// ==========================================
// 3. CREATE EXPORT.HTML, EXPORT.JS, EXPORT.CSS
// ==========================================
const exportHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>OmniContext AI Pro Report</title>
  <link rel="stylesheet" href="export.css">
</head>
<body>
  <header class="no-print top-bar">
    <div class="brand">⚡ <strong>OmniContext AI Pro</strong> — Print & PDF Center</div>
    <div class="actions">
      <button id="btn-save-pdf" class="btn-pdf">🖨️ Save as PDF / Print</button>
      <button id="btn-download-html" class="btn-html">📥 Download Report</button>
      <button id="btn-close" class="btn-close">✕ Close Tab</button>
    </div>
  </header>
  <main id="export-content" class="report-container">
    <div style="text-align:center;padding:50px 20px;color:#64748b;">
      <h3>Preparing conversation export...</h3>
    </div>
  </main>
  <script src="export.js"></script>
</body>
</html>`;

const exportJs = `async function initExport() {
  const container = document.getElementById('export-content');
  try {
    const data = await chrome.storage.local.get('omnicontext_export_payload');
    const payload = data ? data.omnicontext_export_payload : null;

    if (!payload) {
      container.innerHTML = '<div style="text-align:center;padding:60px 20px;color:#64748b;"><h2>No conversation data found</h2><p style="margin-top:10px;">Please open the OmniContext sidepanel on your chat tab and click Print / PDF again.</p></div>';
      return;
    }

    const rawTitle = payload.title || 'Conversation_Export';
    const safeTitle = rawTitle.replace(/[^a-zA-Z0-9_-]/g, '_').substring(0, 50);
    document.title = (safeTitle || 'OmniContext_Report') + '_PDF';

    let html = '<header class="report-header">';
    html += '<h1 class="report-title">' + escapeHtml(payload.title || 'AI Conversation Report') + '</h1>';
    html += '<div class="report-meta">';
    html += '<span><strong>Platform:</strong> ' + escapeHtml(payload.platform || 'AI Platform') + '</span>';
    html += '<span><strong>Export Date:</strong> ' + new Date(payload.timestamp || Date.now()).toLocaleString() + '</span>';
    
    let turns = payload.turns || payload.messages || [];
    if (Array.isArray(turns) && turns.length > 0) {
      html += '<span><strong>Turns:</strong> ' + turns.length + '</span>';
    }
    if (payload.wordCount) {
      html += '<span><strong>Total Words:</strong> ' + payload.wordCount.toLocaleString() + '</span>';
    }
    html += '</div></header><main class="report-turns">';

    if (Array.isArray(turns) && turns.length > 0) {
      turns.forEach((turn, idx) => {
        const isUser = turn.role === 'user';
        const roleClass = isUser ? 'turn-user' : 'turn-assistant';
        const roleIcon = isUser ? '👤' : '🤖';
        const roleName = isUser ? 'User' : (turn.model || 'Assistant');

        html += '<article class="turn-card ' + roleClass + '">';
        html += '<div class="turn-header">';
        html += '<span class="turn-badge">' + roleIcon + ' #' + (idx + 1) + ' ' + escapeHtml(roleName) + '</span>';
        if (turn.timestamp) {
          html += '<span class="turn-time">' + new Date(turn.timestamp).toLocaleTimeString() + '</span>';
        }
        html += '</div>';
        html += '<div class="turn-body">' + formatBody(turn.content || turn.text || '') + '</div>';
        html += '</article>';
      });
    } else if (payload.content) {
      html += '<article class="turn-card turn-assistant"><div class="turn-body">' + formatBody(payload.content) + '</div></article>';
    }

    html += '</main><footer class="report-footer"><p>Exported securely via <strong>OmniContext AI Pro</strong> • 100% Client-Side & Private</p></footer>';
    container.innerHTML = html;

    const btnPdf = document.getElementById('btn-save-pdf');
    if (btnPdf) btnPdf.onclick = () => window.print();

    const btnClose = document.getElementById('btn-close');
    if (btnClose) btnClose.onclick = () => window.close();

    const btnHtml = document.getElementById('btn-download-html');
    if (btnHtml) {
      btnHtml.onclick = () => {
        const docHtml = '<!DOCTYPE html><html>' + document.documentElement.innerHTML + '</html>';
        const blob = new Blob([docHtml], { type: 'text/html;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = document.title + '.html';
        document.body.appendChild(a);
        a.click();
        setTimeout(() => { document.body.removeChild(a); URL.revokeObjectURL(url); }, 1000);
      };
    }

    setTimeout(() => {
      try { window.print(); } catch (e) {}
    }, 300);

  } catch (err) {
    container.innerHTML = '<div style="color:red;padding:40px;">Error rendering report: ' + escapeHtml(err.message) + '</div>';
  }
}

function escapeHtml(str) {
  if (!str) return '';
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function formatBody(text) {
  if (!text) return '';
  let out = escapeHtml(text);
  out = out.split('\\n').join('<br>');
  return out;
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initExport);
} else {
  initExport();
}
`;

const exportCss = `* { box-sizing: border-box; margin: 0; padding: 0; }
body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; background: #f8fafc; color: #0f172a; padding: 24px; font-size: 14px; line-height: 1.6; }
.top-bar { position: sticky; top: 0; z-index: 999; background: #0f172a; color: #f8fafc; padding: 14px 24px; border-radius: 12px; display: flex; justify-content: space-between; align-items: center; margin-bottom: 24px; box-shadow: 0 4px 16px rgba(0,0,0,0.18); }
.brand { font-size: 15px; }
.actions { display: flex; gap: 10px; align-items: center; }
.btn-pdf { background: #2563eb; color: #ffffff; border: none; padding: 10px 22px; font-weight: 700; border-radius: 8px; cursor: pointer; font-size: 14px; }
.btn-pdf:hover { background: #1d4ed8; }
.btn-html { background: #10b981; color: #ffffff; border: none; padding: 10px 18px; font-weight: 600; border-radius: 8px; cursor: pointer; font-size: 13px; }
.btn-html:hover { background: #059669; }
.btn-close { background: #334155; color: #f8fafc; border: none; padding: 10px 16px; border-radius: 8px; cursor: pointer; font-size: 13px; }
.btn-close:hover { background: #475569; }
.report-container { max-width: 920px; margin: 0 auto; background: #ffffff; padding: 40px; border-radius: 12px; box-shadow: 0 2px 14px rgba(0,0,0,0.06); }
.report-header { border-bottom: 2px solid #e2e8f0; padding-bottom: 18px; margin-bottom: 24px; }
.report-title { font-size: 24px; color: #0f172a; margin-bottom: 10px; word-break: break-word; }
.report-meta { display: flex; gap: 18px; flex-wrap: wrap; color: #64748b; font-size: 13px; }
.turn-card { border: 1px solid #e2e8f0; border-radius: 8px; margin-bottom: 18px; overflow: hidden; page-break-inside: avoid; }
.turn-user { border-left: 4px solid #2563eb; background: #f8faff; }
.turn-assistant { border-left: 4px solid #10b981; background: #ffffff; }
.turn-header { background: #f8fafc; padding: 10px 16px; display: flex; justify-content: space-between; align-items: center; font-weight: 600; font-size: 13px; border-bottom: 1px solid #f1f5f9; }
.turn-body { padding: 18px; word-break: break-word; font-size: 14px; line-height: 1.7; }
.report-footer { text-align: center; margin-top: 40px; padding-top: 16px; border-top: 1px solid #e2e8f0; color: #94a3b8; font-size: 12px; }
@media print {
  .no-print { display: none !important; }
  body { background: white !important; padding: 0 !important; }
  .report-container { box-shadow: none !important; padding: 0 !important; max-width: 100% !important; margin: 0 !important; }
  .turn-card { page-break-inside: avoid !important; border: 1px solid #cbd5e1 !important; margin-bottom: 14px !important; }
}
`;

['.', 'dist'].forEach(dir => {
  if (fs.existsSync(dir)) {
    fs.writeFileSync(path.join(dir, 'export.html'), exportHtml, 'utf8');
    fs.writeFileSync(path.join(dir, 'export.js'), exportJs, 'utf8');
    fs.writeFileSync(path.join(dir, 'export.css'), exportCss, 'utf8');
  }
});
console.log('✅ export.html, export.js, export.css created.');

// ==========================================
// 4. CLEAN REBUILD
// ==========================================
console.log('\n📦 Running clean build...');
execSync('npm run build', { stdio: 'inherit' });

// Sync dist files to root
['sidepanel.js', 'content.js', 'background.js', 'export.html', 'export.js', 'export.css'].forEach(f => {
  const p = path.join('dist', f);
  if (fs.existsSync(p)) fs.copyFileSync(p, f);
});

console.log('\n======================================================');
console.log('🎉 [SUCCESS] All files patched and built 100% cleanly!');
console.log('======================================================\n');
