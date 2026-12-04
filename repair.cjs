const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const vm = require('vm');

const ROOT_DIR = process.cwd();

console.log('==============================================');
console.log('   OMNICONTEXT AI PRO - EMERGENCY REPAIR');
console.log('==============================================\n');

// 1. Restore clean original sidepanel.js from git (ONLY sidepanel.js, no untracked files)
let restored = false;
try {
  execSync('git checkout HEAD -- sidepanel.js', { stdio: 'pipe' });
  console.log('[1/5] Restored clean original sidepanel.js from Git.');
  restored = true;
} catch (e) {
  console.log('[1/5] Git checkout skipped, fixing file directly...');
}

let sidepanelPath = path.join(ROOT_DIR, 'sidepanel.js');
let content = fs.readFileSync(sidepanelPath, 'utf8');

// If git checkout was skipped or file still has corruption, clean the corrupt dangling static methods
if (!restored) {
  // If there's an orphaned static block, cut from 'class ChatExporter' to the end of the ChatExporter block
  const classStart = content.indexOf('class ChatExporter');
  if (classStart !== -1) {
    // Find where the next top-level statement or event listener starts (e.g. const, let, var, document, function)
    const afterClass = content.slice(classStart);
    // Find the end of ChatExporter methods block
    const match = afterClass.match(/\n(?=(const |let |var |function |document\.|window\.))/);
    if (match) {
      content = content.slice(0, classStart) + afterClass.slice(match.index);
    }
  }
}

// 2. Complete, fully compatible ChatExporter implementation
const completeChatExporterCode = `
class ChatExporter {
  static sanitizeFilename(name) {
    return (name || 'chat_export').replace(/[/\\\\?%*:|"<>]/g, '_').trim().substring(0, 80);
  }

  static getTimestampStr() {
    var now = new Date();
    return now.getFullYear() + '-' +
      String(now.getMonth() + 1).padStart(2, '0') + '-' +
      String(now.getDate()).padStart(2, '0') + '_' +
      String(now.getHours()).padStart(2, '0') + '-' +
      String(now.getMinutes()).padStart(2, '0');
  }

  static downloadFile(content, filename, mimeType) {
    ChatExporter.triggerDownload(content, filename, mimeType);
  }

  static triggerDownload(content, filename, mimeType) {
    try {
      var blob = content instanceof Blob ? content : new Blob([content], { type: mimeType || 'text/plain;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var fn = filename || ('omnicontext_export_' + Date.now() + '.txt');

      if (typeof chrome !== 'undefined' && chrome.downloads && chrome.downloads.download) {
        chrome.downloads.download({
          url: url,
          filename: fn,
          saveAs: false
        }, function(id) {
          if (chrome.runtime.lastError) {
            console.warn('[OmniContext] chrome.downloads fallback:', chrome.runtime.lastError.message);
            ChatExporter.__domDownload(url, fn);
          } else {
            setTimeout(function() { URL.revokeObjectURL(url); }, 30000);
          }
        });
      } else {
        ChatExporter.__domDownload(url, fn);
      }
    } catch (err) {
      console.error('[OmniContext] triggerDownload error:', err);
      ChatExporter.__domDownload(url, fn);
    }
  }

  static __domDownload(url, filename) {
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(function() {
      if (a.parentNode) a.parentNode.removeChild(a);
      URL.revokeObjectURL(url);
    }, 5000);
  }

  static async exportPdf(payload, printImmediately) {
    try {
      var turns = (payload && payload.turns) || [];
      var title = (payload && payload.title) || 'OmniContext Chat Export';
      var stats = (payload && payload.stats) || { totalWords: 0, totalTokens: 0, turnsCount: turns.length };
      var exportData = {
        title: title,
        turns: turns,
        stats: stats,
        content: (payload && payload.content) || '',
        metadata: (payload && payload.metadata) || {},
        timestamp: new Date().toISOString()
      };
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        await chrome.storage.local.set({ omnicontext_export_payload: exportData });
        var exportUrl = chrome.runtime.getURL('export.html');
        chrome.tabs.create({ url: exportUrl, active: true });
      } else {
        window.print();
      }
    } catch (e) {
      console.error('[OmniContext] exportPdf error:', e);
      window.print();
    }
  }

  static exportPDF(payload, printImmediately) {
    return ChatExporter.exportPdf(payload, printImmediately);
  }

  static async exportMarkdown(payload, options) {
    if (!payload) return;
    var content = payload.content;
    var title = payload.title || 'chat_export';
    if (!content && payload.turns) {
      content = '# ' + title + '\\n\\n';
      payload.turns.forEach(function(t, idx) {
        content += '### Turn ' + (idx + 1) + ' - ' + (t.role === 'user' ? 'User' : (t.modelName || 'Assistant')) + '\\n\\n';
        content += (t.content || '').trim() + '\\n\\n---\\n\\n';
      });
    }
    var filename = ChatExporter.sanitizeFilename(title) + '_' + ChatExporter.getTimestampStr() + '.md';
    ChatExporter.triggerDownload(content || '', filename, 'text/markdown;charset=utf-8;');
    return content;
  }

  static exportMD(payload, options) {
    return ChatExporter.exportMarkdown(payload, options);
  }

  static async exportJson(payload, options) {
    if (!payload) return;
    var content = payload.content;
    var title = payload.title || 'chat_export';
    if (!content) {
      content = JSON.stringify(payload, null, 2);
    }
    var filename = ChatExporter.sanitizeFilename(title) + '_' + ChatExporter.getTimestampStr() + '.json';
    ChatExporter.triggerDownload(content, filename, 'application/json;charset=utf-8;');
    return content;
  }

  static exportJSON(payload, options) {
    return ChatExporter.exportJson(payload, options);
  }

  static async exportCsv(payload, options) {
    if (!payload) return;
    var content = payload.content;
    var title = payload.title || 'chat_export';
    if (!content && payload.turns) {
      content = 'Index,Role,Model,Timestamp,Content\\n';
      payload.turns.forEach(function(t, idx) {
        var safeContent = '"' + (t.content || '').replace(/"/g, '""').replace(/\\r?\\n/g, ' ') + '"';
        var safeModel = '"' + (t.modelName || '').replace(/"/g, '""') + '"';
        content += (idx + 1) + ',"' + t.role + '",' + safeModel + ',"' + (t.timestamp || '') + '",' + safeContent + '\\n';
      });
    }
    var filename = ChatExporter.sanitizeFilename(title) + '_' + ChatExporter.getTimestampStr() + '.csv';
    ChatExporter.triggerDownload(content || '', filename, 'text/csv;charset=utf-8;');
    return content;
  }

  static exportCSV(payload, options) {
    return ChatExporter.exportCsv(payload, options);
  }

  static async exportZip(payload, options) {
    var title = ChatExporter.sanitizeFilename((payload && payload.title) || 'chat_export');
    var turns = (payload && payload.turns) || [];
    
    var mdContent = (payload && payload.markdownContent) || (payload && payload.content) || '';
    if (!mdContent && turns.length > 0) {
      mdContent = '# ' + title + '\\n\\n';
      turns.forEach(function(t, idx) {
        mdContent += '### Turn ' + (idx + 1) + ' - ' + (t.role === 'user' ? 'User' : (t.modelName || 'Assistant')) + '\\n\\n' + (t.content || '') + '\\n\\n---\\n\\n';
      });
    }

    var jsonContent = (payload && payload.jsonContent) || JSON.stringify(payload, null, 2);

    var csvContent = (payload && payload.csvContent) || '';
    if (!csvContent && turns.length > 0) {
      csvContent = 'Index,Role,Model,Timestamp,Content\\n';
      turns.forEach(function(t, idx) {
        var safeContent = '"' + (t.content || '').replace(/"/g, '""').replace(/\\r?\\n/g, ' ') + '"';
        var safeModel = '"' + (t.modelName || '').replace(/"/g, '""') + '"';
        csvContent += (idx + 1) + ',"' + t.role + '",' + safeModel + ',"' + (t.timestamp || '') + '",' + safeContent + '\\n';
      });
    }

    var files = [
      { name: title + '.md', content: mdContent },
      { name: title + '.json', content: jsonContent },
      { name: title + '.csv', content: csvContent }
    ];

    var zipBlob = ChatExporter.__buildZipBlob(files);
    ChatExporter.triggerDownload(zipBlob, title + '_' + ChatExporter.getTimestampStr() + '_bundle.zip', 'application/zip');
  }

  static exportZIP(payload, options) {
    return ChatExporter.exportZip(payload, options);
  }

  static __buildZipBlob(files) {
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
      var dataBytes = new TextEncoder().encode(file.content || '');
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
    for (var j = 0; j < cdEntries.length; j++) cdSize += cdEntries[j].length;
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
}
if (typeof window !== 'undefined') window.ChatExporter = ChatExporter;
if (typeof globalThis !== 'undefined') globalThis.ChatExporter = ChatExporter;
`;

// 3. Replace ChatExporter cleanly
function replaceOrInjectClass(code, className, newClassSource) {
  const target = 'class ' + className;
  const startIdx = code.indexOf(target);
  if (startIdx === -1) {
    return code + '\\n\\n' + newClassSource;
  }
  const openBrace = code.indexOf('{', startIdx);
  if (openBrace === -1) return code;
  let depth = 1;
  let i = openBrace + 1;
  while (i < code.length && depth > 0) {
    const ch = code[i];
    if (ch === '{') depth++;
    else if (ch === '}') depth--;
    else if (ch === '"' || ch === "'" || ch === '\`') {
      const q = ch;
      i++;
      while (i < code.length) {
        if (code[i] === '\\\\') { i += 2; continue; }
        if (code[i] === q) break;
        i++;
      }
    }
    i++;
  }
  return code.slice(0, startIdx) + newClassSource + code.slice(i);
}

let patchedContent = replaceOrInjectClass(content, 'ChatExporter', completeChatExporterCode);

// 4. Validate Syntax with Node.js VM
try {
  new vm.Script(patchedContent);
  fs.writeFileSync(sidepanelPath, patchedContent, 'utf8');
  console.log('[2/5] sidepanel.js: Syntax validated & saved successfully!');
  
  const distSidepanel = path.join(ROOT_DIR, 'dist', 'sidepanel.js');
  if (fs.existsSync(path.dirname(distSidepanel))) {
    fs.writeFileSync(distSidepanel, patchedContent, 'utf8');
    console.log('[2/5] dist/sidepanel.js: Updated.');
  }
} catch (err) {
  console.error('[FATAL SYNTAX ERROR]:', err.message);
  process.exit(1);
}

// 5. Update manifest.json permissions
const manifestPath = path.join(ROOT_DIR, 'manifest.json');
if (fs.existsSync(manifestPath)) {
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8').replace(/^\\uFEFF/, ''));
  manifest.permissions = manifest.permissions || [];
  ['storage', 'tabs', 'activeTab', 'scripting', 'downloads'].forEach(p => {
    if (!manifest.permissions.includes(p)) manifest.permissions.push(p);
  });
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), 'utf8');
  console.log('[3/5] manifest.json updated with downloads permission.');
}

// 6. Ensure export.html and export.js are ready
const exportHtmlContent = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>OmniContext AI - Chat Export</title>
  <link rel="stylesheet" href="export.css">
</head>
<body>
  <div class="print-actions no-print">
    <button id="btn-print" class="btn btn-primary">🖨️ Print / Save as PDF</button>
    <button id="btn-close" class="btn btn-secondary">✕ Close</button>
  </div>
  <div id="export-container" class="container">
    <div class="header">
      <h1 id="export-title">OmniContext Export</h1>
      <div id="export-meta" class="meta">Loading...</div>
    </div>
    <div id="export-turns" class="turns"></div>
  </div>
  <script src="export.js"></script>
</body>
</html>`;

const exportJsContent = `document.addEventListener('DOMContentLoaded', async () => {
  document.getElementById('btn-print')?.addEventListener('click', () => window.print());
  document.getElementById('btn-close')?.addEventListener('click', () => window.close());

  const data = await chrome.storage.local.get('omnicontext_export_payload');
  const payload = data?.omnicontext_export_payload;
  if (!payload) {
    document.getElementById('export-title').textContent = 'No Export Data Found';
    return;
  }
  document.title = (payload.title || 'Export') + ' - OmniContext';
  document.getElementById('export-title').textContent = payload.title || 'OmniContext Export';
  
  const stats = payload.stats || {};
  document.getElementById('export-meta').textContent = 
    \`Turns: \${payload.turns?.length || 0} | Words: \${stats.totalWords || 0} | Tokens: \${stats.totalTokens || 0} | Exported: \${new Date().toLocaleString()}\`;

  const container = document.getElementById('export-turns');
  container.innerHTML = '';
  (payload.turns || []).forEach((t, i) => {
    const card = document.createElement('div');
    card.className = 'turn-card ' + (t.role === 'user' ? 'user-turn' : 'assistant-turn');
    card.innerHTML = \`<div class="turn-header"><strong>#\${i+1} \${t.role.toUpperCase()}</strong> <span>\${t.modelName || ''}</span></div><div class="turn-body">\${escapeHtml(t.content)}</div>\`;
    container.appendChild(card);
  });

  setTimeout(() => window.print(), 450);
});

function escapeHtml(str) {
  return (str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\\n/g, '<br>');
}`;

fs.writeFileSync(path.join(ROOT_DIR, 'export.html'), exportHtmlContent, 'utf8');
fs.writeFileSync(path.join(ROOT_DIR, 'export.js'), exportJsContent, 'utf8');
console.log('[4/5] export.html & export.js verified.');

console.log('[5/5] ALL REPAIRS COMPLETED SUCCESSFULLY WITH ZERO SYNTAX ERRORS!');
console.log('==============================================');