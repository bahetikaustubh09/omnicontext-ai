const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT_DIR = process.cwd();
const sidepanelPath = path.join(ROOT_DIR, 'sidepanel.js');

console.log('=== FIXING CHATEXPORTER IN SIDEPANEL.JS ===');

let code = fs.readFileSync(sidepanelPath, 'utf8');

// 1. Locate "var ChatExporter = class"
const startMarker = 'var ChatExporter = class';
const startIdx = code.indexOf(startMarker);

if (startIdx === -1) {
  console.error('ERROR: Could not find "var ChatExporter = class" in sidepanel.js');
  process.exit(1);
}

// 2. Find where the class opening brace '{' starts
const openBrace = code.indexOf('{', startIdx);
if (openBrace === -1) {
  console.error('ERROR: Could not find opening brace for ChatExporter');
  process.exit(1);
}

// 3. Match matching closing brace '}' using precise bracket counting
let depth = 1;
let i = openBrace + 1;
let inString = false;
let stringChar = '';

while (i < code.length && depth > 0) {
  const ch = code[i];
  if (inString) {
    if (ch === '\\') {
      i += 2;
      continue;
    }
    if (ch === stringChar) {
      inString = false;
    }
  } else {
    if (ch === '"' || ch === "'" || ch === '`') {
      inString = true;
      stringChar = ch;
    } else if (ch === '{') {
      depth++;
    } else if (ch === '}') {
      depth--;
    }
  }
  i++;
}

// Now i is right after the closing '}' of ChatExporter
// Also consume any trailing semicolons or orphaned static code until the next clean statement
let endIdx = i;
if (code[endIdx] === ';') endIdx++;

// Check if there are orphaned static functions right after and skip past them
const afterClass = code.substring(endIdx, endIdx + 2000);
const nextCleanIndex = afterClass.search(/\n(?=(const |let |var |function |document\.|window\.|chrome\.))/);
if (nextCleanIndex !== -1) {
  const segment = afterClass.substring(0, nextCleanIndex);
  if (segment.includes('static ')) {
    endIdx += nextCleanIndex;
  }
}

console.log(`Original ChatExporter found from index ${startIdx} to ${endIdx}`);

// 4. Clean, valid ChatExporter code that supports EVERY download button
const newChatExporter = `var ChatExporter = class {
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
      var blob = (content instanceof Blob) ? content : new Blob([content], { type: mimeType || 'text/plain;charset=utf-8' });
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

  static exportMarkdown(payload, options) {
    if (!payload) return '';
    var content = payload.content;
    var title = payload.title || 'chat_export';
    if (!content && payload.turns) {
      content = '# ' + title + '\\n\\n';
      payload.turns.forEach(function(t, idx) {
        var roleStr = t.role === 'user' ? 'User' : (t.modelName || 'Assistant');
        content += '### Turn ' + (idx + 1) + ' - ' + roleStr + '\\n\\n' + (t.content || '').trim() + '\\n\\n---\\n\\n';
      });
    }
    var fn = ChatExporter.sanitizeFilename(title) + '_' + ChatExporter.getTimestampStr() + '.md';
    ChatExporter.triggerDownload(content || '', fn, 'text/markdown;charset=utf-8');
    return content;
  }

  static exportMD(payload, options) {
    return ChatExporter.exportMarkdown(payload, options);
  }

  static exportCSV(payload, options) {
    if (!payload) return '';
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
    var fn = ChatExporter.sanitizeFilename(title) + '_' + ChatExporter.getTimestampStr() + '.csv';
    ChatExporter.triggerDownload(content || '', fn, 'text/csv;charset=utf-8');
    return content;
  }

  static exportCsv(payload, options) {
    return ChatExporter.exportCSV(payload, options);
  }

  static exportJSON(payload, options) {
    var content = (payload && payload.content) || JSON.stringify(payload, null, 2);
    var title = (payload && payload.title) || 'chat_export';
    var fn = ChatExporter.sanitizeFilename(title) + '_' + ChatExporter.getTimestampStr() + '.json';
    ChatExporter.triggerDownload(content, fn, 'application/json;charset=utf-8');
    return content;
  }

  static exportJson(payload, options) {
    return ChatExporter.exportJSON(payload, options);
  }

  static async exportZip(payload, options) {
    var title = ChatExporter.sanitizeFilename((payload && payload.title) || 'chat_export');
    var turns = (payload && payload.turns) || [];
    
    var mdContent = (payload && payload.content) || '';
    if (!mdContent && turns.length > 0) {
      mdContent = '# ' + title + '\\n\\n';
      turns.forEach(function(t, idx) {
        var r = t.role === 'user' ? 'User' : (t.modelName || 'Assistant');
        mdContent += '### Turn ' + (idx + 1) + ' - ' + r + '\\n\\n' + (t.content || '') + '\\n\\n---\\n\\n';
      });
    }

    var jsonContent = JSON.stringify(payload, null, 2);

    var csvContent = 'Index,Role,Model,Timestamp,Content\\n';
    turns.forEach(function(t, idx) {
      var safeContent = '"' + (t.content || '').replace(/"/g, '""').replace(/\\r?\\n/g, ' ') + '"';
      var safeModel = '"' + (t.modelName || '').replace(/"/g, '""') + '"';
      csvContent += (idx + 1) + ',"' + t.role + '",' + safeModel + ',"' + (t.timestamp || '') + '",' + safeContent + '\\n';
    });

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
      for (var j = 0; j < buf.length; j++) crc = (crc >>> 8) ^ crcTable[(crc ^ buf[j]) & 0xFF];
      return (crc ^ -1) >>> 0;
    }
    var parts = [], cdEntries = [], offset = 0;
    for (var f = 0; f < files.length; f++) {
      var file = files[f];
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
    for (var m = 0; m < cdEntries.length; m++) cdSize += cdEntries[m].length;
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
};
var Exporter = ChatExporter;
if (typeof window !== 'undefined') window.ChatExporter = ChatExporter;
if (typeof globalThis !== 'undefined') globalThis.ChatExporter = ChatExporter;
`;

const finalCode = code.substring(0, startIdx) + newChatExporter + '\n' + code.substring(endIdx);

// Validate JavaScript Syntax using Node VM
try {
  new vm.Script(finalCode);
  fs.writeFileSync(sidepanelPath, finalCode, 'utf8');
  console.log('SUCCESS: sidepanel.js patched and syntax is 100% CLEAN!');
} catch (err) {
  console.error('SYNTAX VALIDATION FAILED:', err.message);
  process.exit(1);
}

// Also update dist/sidepanel.js if present
const distPath = path.join(ROOT_DIR, 'dist', 'sidepanel.js');
if (fs.existsSync(distPath)) {
  fs.writeFileSync(distPath, finalCode, 'utf8');
  console.log('SUCCESS: dist/sidepanel.js synchronized.');
}