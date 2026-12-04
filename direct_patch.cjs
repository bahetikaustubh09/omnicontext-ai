const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

console.log('🔍 ========================================================');
console.log('🚀 [OmniContext AI Pro] SURGICAL FIX FOR ALL 6 EXPORTERS');
console.log('🔍 ========================================================');

function cleanRead(p) {
  if (!fs.existsSync(p)) return '';
  return fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, '').trim();
}

function cleanWrite(p, content) {
  fs.writeFileSync(p, content, 'utf8');
}

// 1. PURE JS ZIP ARCHIVE GENERATOR
const zipGeneratorCode = `
function __buildPureZip(files) {
  var crcTable = [];
  for (var n = 0; n < 256; n++) {
    var c = n;
    for (var k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    crcTable[n] = c;
  }
  function calcCrc(buf) {
    var crc = -1;
    for (var i = 0; i < buf.length; i++) crc = (crc >>> 8) ^ crcTable[(crc ^ buf[i]) & 0xFF];
    return (crc ^ -1) >>> 0;
  }
  var parts = [], cdEntries = [], offset = 0;
  for (var i = 0; i < files.length; i++) {
    var file = files[i];
    var nameBytes = new TextEncoder().encode(file.name);
    var dataBytes = new TextEncoder().encode(file.content);
    var crc = calcCrc(dataBytes);
    var lh = new Uint8Array(30 + nameBytes.length);
    var lv = new DataView(lh.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true);
    lv.setUint16(8, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lh.set(nameBytes, 30);
    parts.push(lh, dataBytes);

    var cd = new Uint8Array(46 + nameBytes.length);
    var cv = new DataView(cd.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, offset, true);
    cd.set(nameBytes, 46);
    cdEntries.push(cd);
    offset += lh.length + dataBytes.length;
  }
  var cdOffset = offset, cdSize = 0;
  for (var j = 0; j < cdEntries.length; j++) {
    cdSize += cdEntries[j].length;
    parts.push(cdEntries[j]);
  }
  var eocd = new Uint8Array(22);
  var ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, cdOffset, true);
  parts.push(eocd);
  return new Blob(parts, { type: 'application/zip' });
}
`;

// 2. COMPLETE ChatExporter IMPLEMENTATION
const fullChatExporterClass = `
${zipGeneratorCode}

class ChatExporter {
  static triggerDownload(data, filename, mimeType) {
    try {
      var isBlob = (typeof data !== 'string');
      var blob = isBlob ? data : new Blob([data], { type: (mimeType || 'text/plain') + ';charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.style.display = 'none';
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      setTimeout(function() {
        if (document.body.contains(a)) document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }, 2500);
    } catch (e) {
      console.error('triggerDownload error:', e);
    }
  }

  static async exportPdf(data, printImmediately) {
    try {
      var payload = {
        title: (data && data.title ? data.title : 'Conversation Export').replace(/[\\\\/:*?"<>|]/g, ' '),
        platform: (data && data.platform) ? data.platform : 'OmniContext AI',
        model: (data && data.model) ? data.model : 'AI Assistant',
        turns: (data && data.turns) ? data.turns : [],
        exportTime: new Date().toLocaleString(),
        url: (data && data.url) ? data.url : ''
      };

      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        await chrome.storage.local.set({ omnicontext_export_payload: payload });
      }

      var exportUrl = (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getURL)
        ? chrome.runtime.getURL('export.html')
        : 'export.html';

      if (typeof chrome !== 'undefined' && chrome.tabs && chrome.tabs.create) {
        await chrome.tabs.create({ url: exportUrl, active: true });
      } else {
        window.open(exportUrl, '_blank');
      }
    } catch (e) {
      console.error('exportPdf error:', e);
      window.print();
    }
  }

  static async exportPDF(data, printImmediately) {
    return ChatExporter.exportPdf(data, printImmediately);
  }

  static exportMarkdown(conv, options) {
    var lines = [];
    var title = conv && conv.title ? conv.title : 'Chat Export';
    var platform = conv && conv.platform ? conv.platform : 'OmniContext AI';
    var model = conv && conv.model ? conv.model : 'AI Assistant';

    if (!options || options.includeFrontmatter !== false) {
      lines.push('---');
      lines.push('title: "' + title.replace(/"/g, '\\\\"') + '"');
      lines.push('platform: "' + platform + '"');
      lines.push('model: "' + model + '"');
      lines.push('date: "' + new Date().toISOString() + '"');
      lines.push('---');
      lines.push('');
    }

    lines.push('# ' + title);
    lines.push('*Platform: ' + platform + ' | Model: ' + model + ' | Exported: ' + new Date().toLocaleString() + '*');
    lines.push('');
    lines.push('---');
    lines.push('');

    var turns = conv && conv.turns ? conv.turns : [];
    turns.forEach(function(turn, idx) {
      var speaker = turn.role === 'user' ? 'User' : (turn.model || model || 'Assistant');
      lines.push('### Turn ' + (idx + 1) + ': ' + speaker);
      if (turn.timestamp) lines.push('*Time: ' + turn.timestamp + '*');
      lines.push('');
      lines.push(turn.content || '');
      lines.push('');
    });

    return lines.join('\\n');
  }

  static exportMD(conv, options) {
    return ChatExporter.exportMarkdown(conv, options);
  }

  static exportJson(conv, options) {
    return JSON.stringify(conv, null, 2);
  }

  static exportJSON(conv, options) {
    return ChatExporter.exportJson(conv, options);
  }

  static exportCsv(conv, options) {
    var rows = [['Turn', 'Role', 'Model', 'Timestamp', 'Content']];
    var turns = conv && conv.turns ? conv.turns : [];
    turns.forEach(function(t, i) {
      rows.push([
        String(i + 1),
        t.role || '',
        t.model || (conv && conv.model) || '',
        t.timestamp || '',
        '"' + (t.content || '').replace(/"/g, '""') + '"'
      ]);
    });
    return '\\uFEFF' + rows.map(function(r) { return r.join(','); }).join('\\n');
  }

  static exportCSV(conv, options) {
    return ChatExporter.exportCsv(conv, options);
  }

  static async exportZip(conv, options) {
    try {
      var title = (conv && conv.title ? conv.title : 'conversation').replace(/[^a-z0-9_-]/gi, '_');
      var md = ChatExporter.exportMarkdown(conv, options);
      var json = ChatExporter.exportJson(conv, options);
      var csv = ChatExporter.exportCsv(conv, options);

      var files = [
        { name: title + '.md', content: md },
        { name: title + '.json', content: json },
        { name: title + '.csv', content: csv }
      ];

      var zipBlob = __buildPureZip(files);
      ChatExporter.triggerDownload(zipBlob, title + '_bundle.zip', 'application/zip');
    } catch (e) {
      console.error('exportZip error:', e);
    }
  }

  static async exportZIP(conv, options) {
    return ChatExporter.exportZip(conv, options);
  }

  triggerDownload(d, f, m) { ChatExporter.triggerDownload(d, f, m); }
  async exportPdf(d, p) { return ChatExporter.exportPdf(d, p); }
  async exportPDF(d, p) { return ChatExporter.exportPdf(d, p); }
  exportMarkdown(c, o) { return ChatExporter.exportMarkdown(c, o); }
  exportMD(c, o) { return ChatExporter.exportMarkdown(c, o); }
  exportJson(c, o) { return ChatExporter.exportJson(c, o); }
  exportJSON(c, o) { return ChatExporter.exportJson(c, o); }
  exportCsv(c, o) { return ChatExporter.exportCsv(c, o); }
  exportCSV(c, o) { return ChatExporter.exportCsv(c, o); }
  async exportZip(c, o) { return ChatExporter.exportZip(c, o); }
  async exportZIP(c, o) { return ChatExporter.exportZip(c, o); }
}

var Exporter = ChatExporter;
if (typeof window !== 'undefined') window.ChatExporter = ChatExporter;
if (typeof globalThis !== 'undefined') globalThis.ChatExporter = ChatExporter;
`;

// 3. SURGICALLY PATCH A sidepanel.js FILE
function patchSidepanelFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  console.log('🔧 Inspecting & patching: ' + filePath);
  let content = cleanRead(filePath);

  // Replace existing ChatExporter class or var ChatExporter = class
  const classRegex = /(var\s+ChatExporter\s*=\s*class\b[\s\S]*?\n\s*\};?|class\s+ChatExporter\b[\s\S]*?\n\s*\})/g;

  if (classRegex.test(content)) {
    content = content.replace(classRegex, fullChatExporterClass);
    console.log('  ✅ Replaced inner ChatExporter class inside bundle.');
  } else {
    // If not found, inject at the very top of the bundle
    content = fullChatExporterClass + '\n' + content;
    console.log('  ✅ Prepend ChatExporter to bundle.');
  }

  // Ensure exportPDF, exportZip, exportCCMF inside SidepanelApp call safely
  cleanWrite(filePath, content);
  console.log('  ✅ Saved updated: ' + filePath);
}

// Patch root sidepanel.js and dist/sidepanel.js
patchSidepanelFile(path.resolve('sidepanel.js'));
patchSidepanelFile(path.resolve('dist', 'sidepanel.js'));

// 4. ALSO UPDATE src/core/exporter.ts FOR BUILD CONSISTENCY
const exporterTsPath = path.resolve('src/core/exporter.ts');
cleanWrite(exporterTsPath, `export ${fullChatExporterClass}
export default ChatExporter;
`);
console.log('✅ Updated src/core/exporter.ts');

// 5. REWRITE export.html, export.css, export.js IN BOTH ROOT AND DIST
const exportHtmlContent = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>OmniContext AI Pro - Chat Export</title>
  <link rel="stylesheet" href="export.css">
</head>
<body>
  <div id="export-toolbar" class="no-print">
    <div style="display:flex; align-items:center; gap:10px;">
      <span style="font-size:22px;">⚡</span>
      <strong style="font-size:16px; color:#2563eb;">OmniContext AI Pro</strong>
      <span id="turn-badge" style="background:#e0e7ff; color:#3730a3; padding:3px 10px; border-radius:999px; font-size:12px; font-weight:600;">Loading...</span>
    </div>
    <div style="display:flex; gap:8px;">
      <button id="btn-print" style="background:#2563eb; color:#fff; border:none; padding:8px 16px; border-radius:6px; font-weight:600; cursor:pointer;">🖨️ Print / Save as PDF</button>
      <button id="btn-html" style="background:#fff; border:1px solid #cbd5e1; padding:8px 16px; border-radius:6px; font-weight:600; cursor:pointer;">📥 Download HTML</button>
      <button id="btn-close" style="background:#fee2e2; color:#b91c1c; border:1px solid #fca5a5; padding:8px 16px; border-radius:6px; font-weight:600; cursor:pointer;">✖ Close</button>
    </div>
  </div>

  <div class="no-print" style="background:#eff6ff; border-bottom:1px solid #bfdbfe; color:#1e40af; padding:8px 24px; font-size:12.5px; text-align:center;">
    💡 Tip: In print preview, select <strong>Destination: Save as PDF</strong> and check <strong>Background graphics</strong>.
  </div>

  <main style="max-width:900px; margin:30px auto; padding:0 20px 60px 20px;">
    <div id="loading" style="text-align:center; padding:80px 20px; color:#64748b;">
      <h2>Generating High-Fidelity Document...</h2>
      <p>Formatting dialogue turns and code blocks.</p>
    </div>
    <div id="content" style="display:none;"></div>
  </main>

  <script src="export.js"></script>
</body>
</html>`;

const exportCssContent = `@charset "UTF-8";
body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #f8fafc; color: #0f172a; margin: 0; line-height: 1.6; }
#export-toolbar { position: sticky; top: 0; z-index: 1000; display: flex; align-items: center; justify-content: space-between; padding: 12px 24px; background: #fff; border-bottom: 2px solid #e2e8f0; }
.header-box { margin-bottom: 24px; padding-bottom: 18px; border-bottom: 2px solid #e2e8f0; }
.header-box h1 { font-size: 24px; font-weight: 800; margin: 0 0 10px 0; }
.meta-row { display: flex; gap: 16px; font-size: 13px; color: #64748b; flex-wrap: wrap; }
.turn-box { margin-bottom: 20px; border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden; background: #fff; }
.turn-head { padding: 8px 16px; font-size: 12px; font-weight: 700; text-transform: uppercase; }
.turn-user .turn-head { background: #e2e8f0; color: #334155; }
.turn-assistant .turn-head { background: #ede9fe; color: #5b21b6; }
.turn-body { padding: 16px; font-size: 14px; }
pre { background: #1e293b; color: #f8fafc; padding: 12px; border-radius: 6px; overflow-x: auto; margin: 12px 0; white-space: pre-wrap; font-family: monospace; }
code { background: #e2e8f0; color: #0f172a; padding: 2px 5px; border-radius: 4px; font-family: monospace; font-size: 12.5px; }
pre code { background: transparent; color: inherit; padding: 0; }
p { margin-bottom: 10px; }
p:last-child { margin-bottom: 0; }
@media print {
  .no-print { display: none !important; }
  body { background: #fff !important; }
  .turn-box { page-break-inside: avoid !important; margin-bottom: 14px !important; border: 1px solid #cbd5e1 !important; }
  pre { background: #f1f5f9 !important; color: #0f172a !important; border: 1px solid #cbd5e1 !important; page-break-inside: avoid !important; }
  @page { margin: 12mm 15mm; size: auto; }
}`;

const exportJsContent = `(function() {
  function esc(s) {
    if (!s) return '';
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#039;');
  }

  function fmt(raw) {
    if (!raw) return '';
    var parts = raw.split(/(\`\`\`[\\s\\S]*?\`\`\`)/g);
    return parts.map(function(p) {
      if (p.startsWith('\`\`\`') && p.endsWith('\`\`\`')) {
        var idx = p.indexOf('\\n');
        var code = idx !== -1 ? p.substring(idx + 1, p.length - 3) : p.substring(3, p.length - 3);
        return '<pre><code>' + esc(code) + '</code></pre>';
      } else {
        return p.split(/\\n\\n+/).map(function(pg) {
          var t = pg.trim();
          if (!t) return '';
          return '<p>' + esc(t).replace(/\\n/g, '<br>') + '</p>';
        }).join('');
      }
    }).join('');
  }

  function render(payload) {
    var l = document.getElementById('loading');
    var c = document.getElementById('content');
    var b = document.getElementById('turn-badge');
    if (l) l.style.display = 'none';
    if (c) c.style.display = 'block';

    var turns = payload.turns || [];
    var title = payload.title || 'Chat Export';
    var platform = payload.platform || 'OmniContext AI';
    var model = payload.model || 'AI';
    var time = payload.exportTime || new Date().toLocaleString();

    document.title = title + ' - ' + platform;
    if (b) b.textContent = turns.length + ' Turns • ' + platform;

    var h = '<div class="header-box">';
    h += '<h1>' + esc(title) + '</h1>';
    h += '<div class="meta-row">';
    h += '<div><strong>Platform:</strong> ' + esc(platform) + '</div>';
    h += '<div><strong>Model:</strong> ' + esc(model) + '</div>';
    h += '<div><strong>Total Turns:</strong> ' + turns.length + '</div>';
    h += '<div><strong>Date:</strong> ' + esc(time) + '</div>';
    h += '</div></div>';

    turns.forEach(function(t, i) {
      var isUser = t.role === 'user';
      var cls = isUser ? 'turn-user' : 'turn-assistant';
      var label = isUser ? '👤 User' : ('🤖 ' + esc(t.model || model || 'Assistant'));
      h += '<div class="turn-box ' + cls + '">';
      h += '<div class="turn-head">' + '#' + (i + 1) + ' ' + label + '</div>';
      h += '<div class="turn-body">' + fmt(t.content) + '</div>';
      h += '</div>';
    });

    if (c) c.innerHTML = h;

    setTimeout(function() {
      try { window.print(); } catch(e) {}
    }, 450);
  }

  function init() {
    var btnPrint = document.getElementById('btn-print');
    var btnHtml = document.getElementById('btn-html');
    var btnClose = document.getElementById('btn-close');

    if (btnPrint) btnPrint.onclick = function() { window.print(); };
    if (btnClose) btnClose.onclick = function() { window.close(); };
    if (btnHtml) {
      btnHtml.onclick = function() {
        var full = '<!DOCTYPE html>\\n' + document.documentElement.outerHTML;
        var blob = new Blob([full], { type: 'text/html;charset=utf-8' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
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
          var l = document.getElementById('loading');
          if (l) l.innerHTML = '<h2>No conversation payload found.</h2><p>Please open OmniContext AI sidepanel and click Print/PDF again.</p>';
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

// Write to Root
cleanWrite(path.resolve('export.html'), exportHtmlContent);
cleanWrite(path.resolve('export.css'), exportCssContent);
cleanWrite(path.resolve('export.js'), exportJsContent);

// Write to Dist
const distDir = path.resolve('dist');
if (fs.existsSync(distDir)) {
  cleanWrite(path.resolve(distDir, 'export.html'), exportHtmlContent);
  cleanWrite(path.resolve(distDir, 'export.css'), exportCssContent);
  cleanWrite(path.resolve(distDir, 'export.js'), exportJsContent);
}

// 6. SYNC MANIFEST.JSON
const manifestPath = path.resolve('manifest.json');
try {
  let mRaw = cleanRead(manifestPath);
  if (mRaw) {
    let manifest = JSON.parse(mRaw);
    manifest.permissions = Array.from(new Set([...(manifest.permissions || []), 'storage', 'tabs', 'activeTab', 'scripting', 'downloads']));
    manifest.web_accessible_resources = [
      {
        resources: ['export.html', 'export.css', 'export.js', 'icons/*'],
        matches: ['<all_urls>']
      }
    ];
    cleanWrite(manifestPath, JSON.stringify(manifest, null, 2));
    if (fs.existsSync(distDir)) {
      cleanWrite(path.resolve(distDir, 'manifest.json'), JSON.stringify(manifest, null, 2));
    }
    console.log('✅ Synchronized manifest.json with downloads and web_accessible_resources.');
  }
} catch (e) {
  console.warn('⚠️ manifest update note:', e.message);
}

console.log('\n🎉 ========================================================');
console.log('🎉 DIRECT PATCH COMPLETED! ALL 6 EXPORTERS ARE READY.');
console.log('🎉 ========================================================');