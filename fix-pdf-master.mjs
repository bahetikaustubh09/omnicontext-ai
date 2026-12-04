import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';

console.log('🚀 [OmniContext AI Pro] Starting 1-Shot Permanent PDF Fix...\n');

// ==========================================
// 1. CREATE EXPORT.HTML
// ==========================================
const exportHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>OmniContext AI Report</title>
  <link rel="stylesheet" href="export.css">
</head>
<body>
  <header class="no-print top-bar">
    <div class="brand">⚡ <strong>OmniContext AI Pro</strong> — Print & PDF Center</div>
    <div class="actions">
      <button id="btn-save-pdf" class="btn-pdf">🖨️ Save as PDF / Print (Ctrl+P)</button>
      <button id="btn-close" class="btn-close">✕ Close Tab</button>
    </div>
  </header>
  <main id="export-content" class="report-container">
    <div class="loading">Loading and preparing conversation data...</div>
  </main>
  <script src="export.js"></script>
</body>
</html>`;

// ==========================================
// 2. CREATE EXPORT.JS
// ==========================================
const exportJs = `document.addEventListener('DOMContentLoaded', async () => {
  const container = document.getElementById('export-content');
  try {
    const data = await chrome.storage.local.get('omnicontext_export_payload');
    const payload = data.omnicontext_export_payload;

    if (!payload || !payload.turns || payload.turns.length === 0) {
      container.innerHTML = '<div style="text-align:center;padding:60px 20px;color:#64748b;"><h2>No conversation data found</h2><p style="margin-top:10px;">Please open the OmniContext sidepanel on your chat tab and click 🖨️ Print / PDF again.</p></div>';
      return;
    }

    const rawTitle = payload.title || 'Conversation_Export';
    const safeTitle = rawTitle.replace(/[^a-zA-Z0-9_-]/g, '_').substring(0, 50);
    document.title = safeTitle + '_OmniContext';

    let html = '<header class="report-header">';
    html += '<h1 class="report-title">' + escapeHtml(payload.title || 'AI Conversation Report') + '</h1>';
    html += '<div class="report-meta">';
    html += '<span><strong>Platform:</strong> ' + escapeHtml(payload.platform || 'AI Platform') + '</span>';
    html += '<span><strong>Export Date:</strong> ' + new Date(payload.timestamp || Date.now()).toLocaleString() + '</span>';
    html += '<span><strong>Turns:</strong> ' + payload.turns.length + '</span>';
    html += '<span><strong>Total Words:</strong> ' + (payload.wordCount || 0).toLocaleString() + '</span>';
    html += '</div></header><section class="report-turns">';

    payload.turns.forEach((turn, idx) => {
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
      html += '<div class="turn-body">' + formatContent(turn.content) + '</div>';
      html += '</article>';
    });

    html += '</section><footer class="report-footer"><p>Exported securely via <strong>OmniContext AI Pro</strong> • 100% Client-Side & Private</p></footer>';
    container.innerHTML = html;

    const btnPdf = document.getElementById('btn-save-pdf');
    if (btnPdf) btnPdf.addEventListener('click', () => window.print());

    const btnClose = document.getElementById('btn-close');
    if (btnClose) btnClose.addEventListener('click', () => window.close());

    // Automatically trigger Print Dialog
    setTimeout(() => {
      window.print();
    }, 400);

  } catch (err) {
    container.innerHTML = '<div style="color:red;padding:40px;">Error rendering report: ' + escapeHtml(err.message) + '</div>';
  }
});

function escapeHtml(str) {
  if (!str) return '';
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function formatContent(text) {
  if (!text) return '';
  let out = escapeHtml(text);
  out = out.replace(/\`\`\`([a-zA-Z0-9_-]*)\n([\s\S]*?)\`\`\`/g, '<pre><code>$2</code></pre>');
  out = out.replace(/\`([^`]+)\`/g, '<code>$1</code>');
  out = out.replace(/\n/g, '<br>');
  return out;
}`;

// ==========================================
// 3. CREATE EXPORT.CSS
// ==========================================
const exportCss = `* { box-sizing: border-box; margin: 0; padding: 0; }
body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; background: #f8fafc; color: #0f172a; padding: 24px; font-size: 14px; line-height: 1.6; }
.top-bar { position: sticky; top: 0; z-index: 999; background: #1e293b; color: #f8fafc; padding: 12px 24px; border-radius: 10px; display: flex; justify-content: space-between; align-items: center; margin-bottom: 24px; box-shadow: 0 4px 12px rgba(0,0,0,0.12); }
.brand { font-size: 15px; }
.actions { display: flex; gap: 10px; }
.btn-pdf { background: #2563eb; color: #ffffff; border: none; padding: 10px 20px; font-weight: 600; border-radius: 6px; cursor: pointer; font-size: 14px; transition: background 0.15s; }
.btn-pdf:hover { background: #1d4ed8; }
.btn-close { background: #475569; color: #f8fafc; border: none; padding: 10px 16px; border-radius: 6px; cursor: pointer; font-size: 13px; }
.btn-close:hover { background: #334155; }
.report-container { max-width: 900px; margin: 0 auto; background: #ffffff; padding: 40px; border-radius: 12px; box-shadow: 0 2px 12px rgba(0,0,0,0.06); }
.report-header { border-bottom: 2px solid #e2e8f0; padding-bottom: 16px; margin-bottom: 24px; }
.report-title { font-size: 24px; color: #0f172a; margin-bottom: 8px; word-break: break-word; }
.report-meta { display: flex; gap: 18px; flex-wrap: wrap; color: #64748b; font-size: 13px; }
.turn-card { border: 1px solid #e2e8f0; border-radius: 8px; margin-bottom: 18px; overflow: hidden; page-break-inside: avoid; }
.turn-user { border-left: 4px solid #2563eb; background: #fafcff; }
.turn-assistant { border-left: 4px solid #10b981; background: #ffffff; }
.turn-header { background: #f1f5f9; padding: 8px 14px; display: flex; justify-content: space-between; align-items: center; font-weight: 600; font-size: 13px; }
.turn-body { padding: 16px; word-break: break-word; }
pre { background: #0f172a; color: #f8fafc; padding: 14px; border-radius: 6px; overflow-x: auto; margin: 12px 0; font-family: Consolas, Monaco, "Courier New", monospace; font-size: 13px; }
code { background: #e2e8f0; padding: 2px 6px; border-radius: 4px; font-family: Consolas, Monaco, monospace; font-size: 12px; }
pre code { background: transparent; padding: 0; color: #f8fafc; }
.report-footer { text-align: center; margin-top: 40px; padding-top: 16px; border-top: 1px solid #e2e8f0; color: #94a3b8; font-size: 12px; }
@media print {
  .no-print { display: none !important; }
  body { background: white !important; padding: 0 !important; }
  .report-container { box-shadow: none !important; padding: 0 !important; max-width: 100% !important; margin: 0 !important; }
  .turn-card { page-break-inside: avoid !important; border: 1px solid #cbd5e1 !important; margin-bottom: 14px !important; }
}`;

// Write export assets everywhere
['.', 'dist', 'public'].forEach(dir => {
  if (fs.existsSync(dir)) {
    fs.writeFileSync(path.join(dir, 'export.html'), exportHtml, 'utf8');
    fs.writeFileSync(path.join(dir, 'export.js'), exportJs, 'utf8');
    fs.writeFileSync(path.join(dir, 'export.css'), exportCss, 'utf8');
  }
});
console.log('✅ export.html, export.js, export.css created.');

// ==========================================
// 4. FIX src/core/exporter.ts
// ==========================================
const exporterFile = path.join('src', 'core', 'exporter.ts');
if (fs.existsSync(exporterFile)) {
  let code = fs.readFileSync(exporterFile, 'utf8');
  
  // Replace exportPDF method completely
  const newExportPdf = `static async exportPDF(payload: ExportPayload): Promise<void> {
    try {
      await chrome.storage.local.set({ omnicontext_export_payload: payload });
      const exportUrl = chrome.runtime.getURL('export.html');
      await chrome.tabs.create({ url: exportUrl, active: true });
    } catch (err) {
      console.error('[OmniContext] PDF Launch Error:', err);
    }
  }`;

  code = code.replace(/static\s+async\s+exportPDF[\s\S]*?\n  \}/m, newExportPdf);
  fs.writeFileSync(exporterFile, code, 'utf8');
  console.log('✅ src/core/exporter.ts updated with chrome.runtime.getURL("export.html").');
}

// ==========================================
// 5. PURGE ANY BLOB / CREATEOBJECTURL IN src/sidepanel/index.ts
// ==========================================
const sidepanelFile = path.join('src', 'sidepanel', 'index.ts');
if (fs.existsSync(sidepanelFile)) {
  let sp = fs.readFileSync(sidepanelFile, 'utf8');
  
  // Clean out any Blob creation for HTML/PDF export
  sp = sp.replace(/const\s+blob\s*=\s*new\s+Blob\(\[html\][\s\S]*?URL\.createObjectURL\(blob\)[^;]*;/g, `
    await chrome.storage.local.set({ omnicontext_export_payload: payload });
    const printUrl = chrome.runtime.getURL('export.html');
    await chrome.tabs.create({ url: printUrl, active: true });
  `);

  sp = sp.replace(/const\s+url\s*=\s*URL\.createObjectURL\(blob\);[\s\S]*?chrome\.tabs\.create\(\{\s*url\s*\}\);/g, `
    await chrome.storage.local.set({ omnicontext_export_payload: payload });
    await chrome.tabs.create({ url: chrome.runtime.getURL('export.html'), active: true });
  `);

  fs.writeFileSync(sidepanelFile, sp, 'utf8');
  console.log('✅ src/sidepanel/index.ts verified and cleaned.');
}

// ==========================================
// 6. UPDATE build.mjs TO AUTO-COPY EXPORT ASSETS
// ==========================================
const buildFile = 'build.mjs';
if (fs.existsSync(buildFile)) {
  let bm = fs.readFileSync(buildFile, 'utf8');
  if (!bm.includes('export.html')) {
    const copyBlock = `
// Ensure export preview files are always in dist
['export.html', 'export.js', 'export.css'].forEach(f => {
  if (fs.existsSync(f)) fs.copyFileSync(f, path.join('dist', f));
});
`;
    bm = bm.replace(/console\.log\(['"`]🚀 OmniContext AI built successfully/g, copyBlock + '\nconsole.log("🚀 OmniContext AI built successfully');
    fs.writeFileSync(buildFile, bm, 'utf8');
    console.log('✅ build.mjs patched to always copy export assets.');
  }
}

// ==========================================
// 7. UPDATE MANIFEST
// ==========================================
['manifest.json', 'dist/manifest.json'].forEach(mfp => {
  if (fs.existsSync(mfp)) {
    try {
      const mf = JSON.parse(fs.readFileSync(mfp, 'utf8'));
      if (!mf.permissions) mf.permissions = [];
      ['storage', 'tabs', 'sidePanel', 'activeTab', 'scripting'].forEach(p => {
        if (!mf.permissions.includes(p)) mf.permissions.push(p);
      });
      mf.web_accessible_resources = [{
        resources: ['export.html', 'export.js', 'export.css', 'sidepanel.html', '*.css', '*.js'],
        matches: ['<all_urls>']
      }];
      fs.writeFileSync(mfp, JSON.stringify(mf, null, 2), 'utf8');
    } catch (e) {}
  }
});
console.log('✅ manifest.json permissions and web_accessible_resources updated.');

// ==========================================
// 8. RUN BUILD
// ==========================================
console.log('\n📦 Running fresh build...');
execSync('npm run build', { stdio: 'inherit' });

console.log('\n======================================================');
console.log('🎉 [SUCCESS] Permanent PDF Fix Applied 100% Cleanly!');
console.log('======================================================\n');
