import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';

console.log('🚀 Running Complete Fix for Print / PDF Export...');

// 1. Update manifest.json
try {
  const manifestPath = path.resolve('manifest.json');
  if (fs.existsSync(manifestPath)) {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    manifest.permissions = Array.from(new Set([...(manifest.permissions || []), 'storage', 'tabs', 'activeTab', 'scripting']));
    manifest.web_accessible_resources = [
      {
        resources: ['export.html', 'export.css', 'export.js', 'icons/*'],
        matches: ['<all_urls>']
      }
    ];
    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), 'utf8');
    console.log('✅ manifest.json permissions & resources updated.');
  }
} catch (e) {
  console.error('Error updating manifest:', e);
}

// 2. export.html
const exportHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>OmniContext AI Pro - Chat Export</title>
  <link rel="stylesheet" href="export.css">
</head>
<body>
  <div id="export-toolbar" class="no-print">
    <div class="brand">
      <span class="logo">⚡</span>
      <span class="title">OmniContext AI Pro</span>
      <span id="turn-badge" class="badge">Loading...</span>
    </div>
    <div class="actions">
      <button id="btn-print" class="btn btn-primary">🖨️ Print / Save as PDF</button>
      <button id="btn-html" class="btn btn-secondary">📥 Download HTML</button>
      <button id="btn-close" class="btn btn-danger">✖ Close</button>
    </div>
  </div>

  <div id="notice-bar" class="no-print banner">
    💡 Select <strong>Destination: Save as PDF</strong> in Chrome's print window. Check <strong>Background graphics</strong> for color styling.
  </div>

  <main class="container">
    <div id="loading" class="loading-state">
      <h2>Generating high-fidelity document...</h2>
      <p>Formatting turns and model responses.</p>
    </div>
    <div id="content" class="content-body" style="display:none;"></div>
  </main>

  <script src="export.js"></script>
</body>
</html>`;

fs.writeFileSync(path.resolve('export.html'), exportHtml, 'utf8');
console.log('✅ export.html written.');

// 3. export.css
const exportCss = `@charset "UTF-8";

:root {
  --bg: #f8fafc;
  --text: #0f172a;
  --muted: #64748b;
  --border: #e2e8f0;
  --primary: #2563eb;
  --primary-hover: #1d4ed8;
  --user-bg: #f1f5f9;
  --ai-bg: #ffffff;
  --code-bg: #1e293b;
  --code-text: #f8fafc;
  --font-sans: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
  --font-mono: "Fira Code", Consolas, Monaco, "Courier New", monospace;
}

* { box-sizing: border-box; margin: 0; padding: 0; }

body {
  font-family: var(--font-sans);
  background-color: var(--bg);
  color: var(--text);
  line-height: 1.6;
  font-size: 14px;
}

#export-toolbar {
  position: sticky;
  top: 0;
  z-index: 1000;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 24px;
  background: #ffffff;
  border-bottom: 2px solid var(--border);
  box-shadow: 0 2px 10px rgba(0,0,0,0.06);
}

.brand {
  display: flex;
  align-items: center;
  gap: 10px;
}

.logo { font-size: 22px; }
.title { font-weight: 800; font-size: 16px; color: var(--primary); }
.badge {
  background: #e0e7ff;
  color: #3730a3;
  padding: 3px 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
}

.actions { display: flex; gap: 8px; }

.btn {
  padding: 8px 16px;
  border-radius: 6px;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  border: 1px solid transparent;
  transition: all 0.15s;
}

.btn-primary { background: var(--primary); color: #fff; }
.btn-primary:hover { background: var(--primary-hover); }
.btn-secondary { background: #fff; border-color: #cbd5e1; color: #334155; }
.btn-secondary:hover { background: #f1f5f9; }
.btn-danger { background: #fee2e2; color: #b91c1c; border-color: #fca5a5; }
.btn-danger:hover { background: #fecaca; }

.banner {
  background: #eff6ff;
  border-bottom: 1px solid #bfdbfe;
  color: #1e40af;
  padding: 8px 24px;
  font-size: 12.5px;
  text-align: center;
}

.container {
  max-width: 900px;
  margin: 30px auto;
  padding: 0 20px 60px 20px;
}

.loading-state {
  text-align: center;
  padding: 80px 20px;
  color: var(--muted);
}

.header-card {
  margin-bottom: 24px;
  padding-bottom: 18px;
  border-bottom: 2px solid var(--border);
}

.header-card h1 {
  font-size: 24px;
  font-weight: 800;
  margin-bottom: 10px;
}

.meta-row {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  font-size: 13px;
  color: var(--muted);
}

.turn-box {
  margin-bottom: 20px;
  border: 1px solid var(--border);
  border-radius: 8px;
  overflow: hidden;
  background: #fff;
}

.turn-head {
  padding: 8px 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12px;
  font-weight: 700;
  text-transform: uppercase;
}

.turn-user .turn-head {
  background: #e2e8f0;
  color: #334155;
}

.turn-assistant .turn-head {
  background: #ede9fe;
  color: #5b21b6;
}

.turn-text {
  padding: 16px;
  font-size: 14px;
  line-height: 1.7;
}

.turn-text pre {
  background: var(--code-bg);
  color: var(--code-text);
  padding: 12px;
  border-radius: 6px;
  overflow-x: auto;
  font-family: var(--font-mono);
  font-size: 13px;
  margin: 12px 0;
  white-space: pre-wrap;
  word-break: break-word;
}

.turn-text code {
  font-family: var(--font-mono);
  font-size: 12.5px;
  background: #e2e8f0;
  color: #0f172a;
  padding: 2px 5px;
  border-radius: 4px;
}

.turn-text pre code {
  background: transparent;
  color: inherit;
  padding: 0;
}

.turn-text p {
  margin-bottom: 10px;
}
.turn-text p:last-child {
  margin-bottom: 0;
}

@media print {
  .no-print { display: none !important; }
  body { background: #fff !important; color: #000 !important; }
  .container { max-width: 100% !important; margin: 0 !important; padding: 0 !important; }
  .turn-box { border: 1px solid #cbd5e1 !important; page-break-inside: avoid !important; margin-bottom: 14px !important; }
  pre { background: #f1f5f9 !important; color: #0f172a !important; border: 1px solid #cbd5e1 !important; page-break-inside: avoid !important; }
  @page { margin: 12mm 15mm; size: auto; }
}`;

fs.writeFileSync(path.resolve('export.css'), exportCss, 'utf8');
console.log('✅ export.css written.');

// 4. export.js
const exportJs = `(function() {
  function escape(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function formatText(raw) {
    if (!raw) return '';
    const parts = raw.split(/(\`\`\`[\\s\\S]*?\`\`\`)/g);
    return parts.map(function(part) {
      if (part.startsWith('\`\`\`') && part.endsWith('\`\`\`')) {
        const firstLineEnd = part.indexOf('\\n');
        let lang = 'code';
        let code = '';
        if (firstLineEnd !== -1) {
          lang = part.substring(3, firstLineEnd).trim() || 'code';
          code = part.substring(firstLineEnd + 1, part.length - 3);
        } else {
          code = part.substring(3, part.length - 3);
        }
        return '<pre><code>' + escape(code) + '</code></pre>';
      } else {
        const paragraphs = part.split(/\\n\\n+/);
        return paragraphs.map(function(p) {
          const t = p.trim();
          if (!t) return '';
          const withCode = escape(t).replace(/\`([^\`]+)\`/g, '<code>$1</code>');
          return '<p>' + withCode.replace(/\\n/g, '<br>') + '</p>';
        }).join('');
      }
    }).join('');
  }

  function render(payload) {
    const loading = document.getElementById('loading');
    const content = document.getElementById('content');
    const badge = document.getElementById('turn-badge');

    if (loading) loading.style.display = 'none';
    if (content) content.style.display = 'block';

    const turns = (payload && payload.turns) || [];
    const title = (payload && payload.title) || 'Chat Export';
    const platform = (payload && payload.platform) || 'OmniContext AI';
    const model = (payload && payload.model) || 'AI';
    const time = (payload && payload.exportTime) || new Date().toLocaleString();

    document.title = title + ' - ' + platform;
    if (badge) badge.textContent = turns.length + ' Turns • ' + platform;

    let html = '';
    html += '<div class="header-card">';
    html += '<h1>' + escape(title) + '</h1>';
    html += '<div class="meta-row">';
    html += '<div><strong>Platform:</strong> ' + escape(platform) + '</div>';
    html += '<div><strong>Model:</strong> ' + escape(model) + '</div>';
    html += '<div><strong>Turns:</strong> ' + turns.length + '</div>';
    html += '<div><strong>Date:</strong> ' + escape(time) + '</div>';
    html += '</div></div>';

    turns.forEach(function(turn, i) {
      const isUser = turn.role === 'user';
      const roleCls = isUser ? 'turn-user' : 'turn-assistant';
      const roleName = isUser ? '👤 User' : ('🤖 ' + escape(turn.model || model || 'Assistant'));

      html += '<div class="turn-box ' + roleCls + '">';
      html += '<div class="turn-head">';
      html += '<span>#' + (i + 1) + ' ' + roleName + '</span>';
      if (turn.timestamp) {
        html += '<span>' + escape(turn.timestamp) + '</span>';
      }
      html += '</div>';
      html += '<div class="turn-text">' + formatText(turn.content) + '</div>';
      html += '</div>';
    });

    if (content) content.innerHTML = html;

    // Trigger Print after brief paint delay
    setTimeout(function() {
      try {
        window.print();
      } catch (e) {
        console.warn('Auto print was blocked, click Print button:', e);
      }
    }, 450);
  }

  function init() {
    const btnPrint = document.getElementById('btn-print');
    const btnHtml = document.getElementById('btn-html');
    const btnClose = document.getElementById('btn-close');

    if (btnPrint) btnPrint.onclick = function() { window.print(); };
    if (btnClose) btnClose.onclick = function() { window.close(); };
    if (btnHtml) {
      btnHtml.onclick = function() {
        const fullHtml = '<!DOCTYPE html>\\n' + document.documentElement.outerHTML;
        const blob = new Blob([fullHtml], { type: 'text/html;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = (document.title || 'chat-export').replace(/[\\\\/:*?"<>|]/g, '_') + '.html';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      };
    }

    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      chrome.storage.local.get(['omnicontext_export_payload'], function(res) {
        if (res && res.omnicontext_export_payload) {
          render(res.omnicontext_export_payload);
        } else {
          const l = document.getElementById('loading');
          if (l) l.innerHTML = '<h2>No conversation payload found.</h2><p>Please click Print / PDF in OmniContext AI sidepanel again.</p>';
        }
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();`;

fs.writeFileSync(path.resolve('export.js'), exportJs, 'utf8');
console.log('✅ export.js written.');

// 5. Update src/core/exporter.ts
const exporterTsPath = path.resolve('src/core/exporter.ts');
const exporterTs = `export interface ChatTurn {
  role: 'user' | 'assistant' | 'system';
  content: string;
  model?: string;
  timestamp?: string;
  turnIndex?: number;
}

export interface ConversationPayload {
  id?: string;
  title?: string;
  platform?: string;
  model?: string;
  turns: ChatTurn[];
  wordCount?: number;
  tokenCount?: number;
  extractedAt?: string;
  url?: string;
}

export class ChatExporter {
  static async exportPdf(data: ConversationPayload, printImmediately: boolean = true): Promise<void> {
    const payload = {
      title: (data.title || 'Conversation Export').replace(/[\\\\/:*?"<>|]/g, ' '),
      platform: data.platform || 'OmniContext AI',
      model: data.model || 'AI Assistant',
      turns: data.turns || [],
      exportTime: new Date().toLocaleString(),
      url: data.url || ''
    };

    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      await chrome.storage.local.set({ omnicontext_export_payload: payload });
    }

    const exportUrl = typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getURL
      ? chrome.runtime.getURL('export.html')
      : 'export.html';

    if (typeof chrome !== 'undefined' && chrome.tabs && chrome.tabs.create) {
      await chrome.tabs.create({ url: exportUrl, active: true });
    } else {
      window.open(exportUrl, '_blank');
    }
  }

  static async exportPDF(data: ConversationPayload, printImmediately: boolean = true): Promise<void> {
    return this.exportPdf(data, printImmediately);
  }

  static exportMarkdown(data: ConversationPayload): void {
    const lines: string[] = [];
    lines.push(\`# \${data.title || 'Chat Export'}\`);
    lines.push(\`**Platform:** \${data.platform || 'AI'} | **Model:** \${data.model || 'Universal'} | **Exported:** \${new Date().toLocaleString()}\`);
    lines.push('');
    lines.push('---');
    lines.push('');

    (data.turns || []).forEach((turn, idx) => {
      const speaker = turn.role === 'user' ? 'User' : (turn.model || data.model || 'Assistant');
      lines.push(\`### Turn \${idx + 1}: \${speaker}\`);
      lines.push('');
      lines.push(turn.content);
      lines.push('');
    });

    const blob = new Blob([lines.join('\\n')], { type: 'text/markdown;charset=utf-8' });
    this.downloadBlob(blob, \`\${(data.title || 'chat-export').replace(/[\\\\/:*?"<>|]/g, '_')}.md\`);
  }

  static exportJson(data: ConversationPayload): void {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' });
    this.downloadBlob(blob, \`\${(data.title || 'chat-export').replace(/[\\\\/:*?"<>|]/g, '_')}.json\`);
  }

  static exportCsv(data: ConversationPayload): void {
    const rows = [['Turn', 'Role', 'Model', 'Timestamp', 'Content']];
    (data.turns || []).forEach((t, i) => {
      rows.push([
        String(i + 1),
        t.role,
        t.model || data.model || '',
        t.timestamp || '',
        '"' + (t.content || '').replace(/"/g, '""') + '"'
      ]);
    });
    const csvContent = rows.map(r => r.join(',')).join('\\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8' });
    this.downloadBlob(blob, \`\${(data.title || 'chat-export').replace(/[\\\\/:*?"<>|]/g, '_')}.csv\`);
  }

  private static downloadBlob(blob: Blob, filename: string): void {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }
}

export const Exporter = ChatExporter;
`;

fs.writeFileSync(exporterTsPath, exporterTs, 'utf8');
console.log('✅ src/core/exporter.ts written.');

// 6. Update src/sidepanel/index.ts
const sidepanelIndexPath = path.resolve('src/sidepanel/index.ts');
if (fs.existsSync(sidepanelIndexPath)) {
  let sidepanelCode = fs.readFileSync(sidepanelIndexPath, 'utf8');
  const exportPdfRegex = /async\s+exportPDF\s*\([^)]*\)\s*\{[\s\S]*?\n\s*\}/;
  const newExportPdfMethod = `async exportPDF() {
    try {
      let conv = this.getEffective ? this.getEffective() : this.currentConversation;
      if (!conv || !conv.turns || conv.turns.length === 0) {
        this.showToast("Extracting active chat turns for PDF...");
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (tab && tab.id) {
          const resp = await chrome.tabs.sendMessage(tab.id, { type: 'EXTRACT_CHAT' });
          if (resp && resp.conversation) {
            this.currentConversation = resp.conversation;
            if (this.renderConversation) this.renderConversation();
            conv = this.getEffective ? this.getEffective() : this.currentConversation;
          }
        }
      }

      if (!conv || !conv.turns || conv.turns.length === 0) {
        this.showToast("⚠️ No turns found to export. Please open an active chat tab.");
        return;
      }

      this.showToast("🖨️ Opening PDF Print View tab...");
      await ChatExporter.exportPdf(conv, true);
    } catch (err: any) {
      console.error("PDF Export error:", err);
      this.showToast("⚠️ Export Error: " + (err.message || err));
    }
  }`;

  if (exportPdfRegex.test(sidepanelCode)) {
    sidepanelCode = sidepanelCode.replace(exportPdfRegex, newExportPdfMethod);
    fs.writeFileSync(sidepanelIndexPath, sidepanelCode, 'utf8');
    console.log('✅ src/sidepanel/index.ts updated.');
  }
}

// 7. Run Build
console.log('⚙️ Compiling extension via npm run build...');
execSync('npm run build', { stdio: 'inherit' });

// 8. Copy to dist/
const distDir = path.resolve('dist');
if (fs.existsSync(distDir)) {
  fs.copyFileSync(path.resolve('export.html'), path.resolve('dist', 'export.html'));
  fs.copyFileSync(path.resolve('export.css'), path.resolve('dist', 'export.css'));
  fs.copyFileSync(path.resolve('export.js'), path.resolve('dist', 'export.js'));
  console.log('✅ Copied export.html, export.css, export.js to dist/');
}

console.log('\n🎉 BUILD SUCCESSFUL! PDF & PRINT ENGINE IS READY.');
