export 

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
        title: (data && data.title ? data.title : 'Conversation Export').replace(/[\\/:*?"<>|]/g, ' '),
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
      lines.push('title: "' + title.replace(/"/g, '\\"') + '"');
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

    return lines.join('\n');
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
    return '\uFEFF' + rows.map(function(r) { return r.join(','); }).join('\n');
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

export default ChatExporter;
