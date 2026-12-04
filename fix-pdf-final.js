const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

console.log('🔧 Fixing OmniContext AI Pro PDF Export...');

// 1. Export HTML
const exportHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>OmniContext Conversation Export</title>
  <link rel="stylesheet" href="export.css">
</head>
<body>
  <div class="no-print top-bar">
    <div class="brand">⚡ <strong>OmniContext AI Pro</strong> — Print / PDF Preview</div>
    <div class="actions">
      <button id="btn-save-pdf" class="btn-pdf">🖨️ Save as PDF / Print</button>
      <button id="btn-close" class="btn-close">✕ Close</button>
    </div>
  </div>
  <div id="export-content" class="report-container">
    <div class="loading" style="text-align:center;padding:40px;color:#64748b;">Loading conversation data...</div>
  </div>
  <script src="export.js"></script>
</body>
</html>`;

// 2. Export JS
const exportJs = `document.addEventListener('DOMContentLoaded', async () => {
  try {
    const data = await chrome.storage.local.get('omnicontext_export_payload');
    const payload = data.omnicontext_export_payload;
    const container = document.getElementById('export-content');
    
    if (!payload || !payload.turns || payload.turns.length === 0) {
      container.innerHTML = '<div style="text-align:center;padding:50px;color:#64748b;"><h3>No conversation data found</h3><p>Please open OmniContext sidepanel on a chat page and click Print / PDF again.</p></div>';
      return;
    }

    const safeTitle = (payload.title || 'Conversation_Export').replace(/[^a-zA-Z0-9_\\-\\s]/g, '').trim().substring(0, 60);
    document.title = (safeTitle || 'OmniContext_Report') + ' - PDF';

    let html = '<header class="report-header">';
    html += '<h1 class="report-title">' + escapeHtml(payload.title || 'AI Conversation Report') + '</h1>';
    html += '<div class="report-meta">';
    html += '<span><strong>Platform:</strong> ' + escapeHtml(payload.platform || 'AI Platform') + '</span>';
    html += '<span><strong>Exported:</strong> ' + new Date(payload.timestamp || Date.now()).toLocaleString() + '</span>';
    html += '<span><strong>Turns:</strong> ' + payload.turns.length + '</span>';
    html += '<span><strong>Words:</strong> ' + (payload.wordCount || 0).toLocaleString() + '</span>';
    html += '</div></header><main class="report-turns">';

    payload.turns.forEach((turn, idx) => {
      const isUser = turn.role === 'user';
      const roleClass = isUser ? 'turn-user' : 'turn-assistant';
      const roleIcon = isUser ? '👤' : '🤖';
      const roleName = isUser ? 'User' : (turn.model || 'Assistant');

      html += '<article class="turn-card ' + roleClass + '">';
      html += '<div class="turn-header">';
      html += '<span class="turn-badge">' + roleIcon + ' #' + (idx + 1) + ' ' + escapeHtml(roleName) + '</span>';
      if (turn.timestamp) html += '<span class="turn-time">' + new Date(turn.timestamp).toLocaleTimeString() + '</span>';
      html += '</div>';
      html += '<div class="turn-body">' + formatContent(turn.content) + '</div>';
      html += '</article>';
    });

    html += '</main><footer class="report-footer"><p>Exported securely via <strong>OmniContext AI Pro</strong> • 100% Local & Private</p></footer>';
    container.innerHTML = html;

    const btnPrint = document.getElementById('btn-save-pdf');
    if (btnPrint) btnPrint.addEventListener('click', () => window.print());

    const btnClose = document.getElementById('btn-close');
    if (btnClose) btnClose.addEventListener('click', () => window.close());

    setTimeout(() => {
      window.print();
    }, 450);

  } catch (err) {
    document.getElementById('export-content').innerHTML = '<div style="color:red;padding:20px;">Error rendering: ' + escapeHtml(err.message) + '</div>';
  }
});

function escapeHtml(str) {
  if (!str) return '';
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function formatContent(text) {
  if (!text) return '';
  let out = escapeHtml(text);
  out = out.replace(/\`\`\`([a-zA-Z0-9_\\-]*)\\n([\\s\\S]*?)\`\`\`/g, '<pre><code>$2</code></pre>');
  out = out.replace(/\`([^\\\`]+)\`/g, '<code>$1</code>');
  out = out.replace(/\\n/g, '<br>');
  return out;
}`;

// 3. Export CSS
const exportCss = `* { box-sizing: border-box; margin: 0; padding: 0; }
body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #f8fafc; color: #0f172a; padding: 20px; font-size: 14px; line-height: 1.6; }
.top-bar { position: sticky; top: 0; z-index: 100; background: #1e293b; color: white; padding: 12px 24px; border-radius: 10px; display: flex; justify-content: space-between; align-items: center; margin-bottom: 24px; box-shadow: 0 4px 12px rgba(0,0,0,0.15); }
.btn-pdf { background: #3b82f6; color: white; border: none; padding: 10px 20px; font-weight: bold; border-radius: 6px; cursor: pointer; font-size: 14px; }
.btn-pdf:hover { background: #2563eb; }
.btn-close { background: #475569; color: white; border: none; padding: 10px 16px; border-radius: 6px; cursor: pointer; margin-left: 10px; }
.report-container { max-width: 900px; margin: 0 auto; background: white; padding: 40px; border-radius: 12px; box-shadow: 0 2px 10px rgba(0,0,0,0.05); }
.report-header { border-bottom: 2px solid #e2e8f0; padding-bottom: 16px; margin-bottom: 24px; }
.report-title { font-size: 24px; color: #1e293b; margin-bottom: 8px; }
.report-meta { display: flex; gap: 16px; flex-wrap: wrap; color: #64748b; font-size: 13px; }
.turn-card { border: 1px solid #e2e8f0; border-radius: 8px; margin-bottom: 18px; overflow: hidden; page-break-inside: avoid; }
.turn-user { border-left: 4px solid #3b82f6; }
.turn-assistant { border-left: 4px solid #10b981; }
.turn-header { background: #f1f5f9; padding: 8px 14px; display: flex; justify-content: space-between; font-weight: 600; font-size: 13px; }
.turn-body { padding: 14px; word-break: break-word; }
pre { background: #0f172a; color: #f8fafc; padding: 12px; border-radius: 6px; overflow-x: auto; margin: 10px 0; font-family: monospace; }
code { background: #e2e8f0; padding: 2px 5px; border-radius: 4px; font-family: monospace; font-size: 12px; }
pre code { background: transparent; padding: 0; color: #f8fafc; }
.report-footer { text-align: center; margin-top: 40px; padding-top: 16px; border-top: 1px solid #e2e8f0; color: #94a3b8; font-size: 12px; }
@media print {
  .no-print { display: none !important; }
  body { background: white; padding: 0; }
  .report-container { box-shadow: none; padding: 0; max-width: 100%; }
  .turn-card { page-break-inside: avoid; border: 1px solid #cbd5e1; }
}`;

// Write files to root, dist, and public
fs.writeFileSync('export.html', exportHtml, 'utf8');
fs.writeFileSync('export.js', exportJs, 'utf8');
fs.writeFileSync('export.css', exportCss, 'utf8');

if (!fs.existsSync('dist')) fs.mkdirSync('dist');
fs.writeFileSync('dist/export.html', exportHtml, 'utf8');
fs.writeFileSync('dist/export.js', exportJs, 'utf8');
fs.writeFileSync('dist/export.css', exportCss, 'utf8');

if (fs.existsSync('public')) {
  fs.writeFileSync('public/export.html', exportHtml, 'utf8');
  fs.writeFileSync('public/export.js', exportJs, 'utf8');
  fs.writeFileSync('public/export.css', exportCss, 'utf8');
}

// 4. Update src/core/exporter.ts
const exporterPath = path.join('src', 'core', 'exporter.ts');
if (fs.existsSync(exporterPath)) {
  let expCode = fs.readFileSync(exporterPath, 'utf8');
  // Replace exportPDF
  expCode = expCode.replace(/static\s+async\s+exportPDF[\s\S]*?\n  \}/m, `static async exportPDF(payload: ExportPayload): Promise<void> {
    try {
      await chrome.storage.local.set({ omnicontext_export_payload: payload });
      const exportUrl = chrome.runtime.getURL('export.html');
      if (typeof chrome !== 'undefined' && chrome.tabs && chrome.tabs.create) {
        await chrome.tabs.create({ url: exportUrl, active: true });
      } else {
        window.open(exportUrl, '_blank');
      }
    } catch (err) {
      console.error('Failed to launch PDF export:', err);
    }
  }`);
  fs.writeFileSync(exporterPath, expCode, 'utf8');
  console.log('✅ Updated src/core/exporter.ts');
}

// 5. Update src/sidepanel/index.ts
const sidepanelPath = path.join('src', 'sidepanel', 'index.ts');
if (fs.existsSync(sidepanelPath)) {
  let spCode = fs.readFileSync(sidepanelPath, 'utf8');
  
  // Replace any createObjectURL for PDF
  spCode = spCode.replace(/const\s+blob\s*=\s*new\s+Blob[\s\S]*?URL\.createObjectURL\(blob\)[^;]*;/g, `
    await chrome.storage.local.set({ omnicontext_export_payload: payload });
    const printUrl = chrome.runtime.getURL('export.html');
    if (chrome.tabs && chrome.tabs.create) {
      chrome.tabs.create({ url: printUrl, active: true });
    } else {
      window.open(printUrl, '_blank');
    }
  `);
  
  // Replace window.open(blobUrl) or direct blob creations
  spCode = spCode.replace(/window\.open\(URL\.createObjectURL\([^)]+\)\)/g, `
    (async () => {
      await chrome.storage.local.set({ omnicontext_export_payload: payload });
      chrome.tabs.create({ url: chrome.runtime.getURL('export.html'), active: true });
    })()
  `);
  
  fs.writeFileSync(sidepanelPath, spCode, 'utf8');
  console.log('✅ Updated src/sidepanel/index.ts');
}

// 6. Update manifest permissions
['manifest.json', 'public/manifest.json', 'dist/manifest.json'].forEach(mfPath => {
  if (fs.existsSync(mfPath)) {
    try {
      const mf = JSON.parse(fs.readFileSync(mfPath, 'utf8'));
      if (!mf.permissions) mf.permissions = [];
      ['storage', 'tabs', 'sidePanel', 'activeTab', 'scripting'].forEach(p => {
        if (!mf.permissions.includes(p)) mf.permissions.push(p);
      });
      mf.web_accessible_resources = [{
        resources: ['export.html', 'export.js', 'export.css', 'sidepanel.html', '*.css', '*.js'],
        matches: ['<all_urls>']
      }];
      fs.writeFileSync(mfPath, JSON.stringify(mf, null, 2), 'utf8');
    } catch (e) {}
  }
});

console.log('📦 Rebuilding extension bundle...');
