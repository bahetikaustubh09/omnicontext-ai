import { ConversationTurn, ExportFormat, ExportPayload } from '../types';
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
        return this.exportPDF(payload);
      default:
        return this.exportMarkdown(payload);
    }
  }

  static async exportMarkdown(payload: ExportPayload): Promise<void> {
    const filename = `${this.sanitizeFilename(payload.title)}_${this.getTimestampStr()}.md`;
    this.downloadFile(payload.content, filename, 'text/markdown;charset=utf-8;');
  }

  static async exportJSON(payload: ExportPayload): Promise<void> {
    const filename = `${this.sanitizeFilename(payload.title)}_${this.getTimestampStr()}.json`;
    const jsonStr = JSON.stringify(payload, null, 2);
    this.downloadFile(jsonStr, filename, 'application/json;charset=utf-8;');
  }

  static async exportCursorRules(payload: ExportPayload): Promise<void> {
    const filename = `.cursorrules`;
    const cursorRulesContent = `# AI Context & Instructions\n# Platform: ${payload.platform}\n# Exported: ${new Date(payload.timestamp).toISOString()}\n\n${payload.content}`;
    this.downloadFile(cursorRulesContent, filename, 'text/markdown;charset=utf-8;');
  }

  static async exportCSV(payload: ExportPayload): Promise<void> {
    const filename = `${this.sanitizeFilename(payload.title)}_${this.getTimestampStr()}.csv`;
    let csv = 'Turn,Role,Model,Timestamp,Content\n';
    payload.turns.forEach((turn, idx) => {
      const cleanContent = `"${(turn.content || '').replace(/"/g, '""')}"`;
      const time = turn.timestamp ? new Date(turn.timestamp).toISOString() : '';
      csv += `${idx + 1},"${turn.role}","${turn.model || ''}","${time}",${cleanContent}\n`;
    });
    this.downloadFile(csv, filename, 'text/csv;charset=utf-8;');
  }

  static async exportZIP(payload: ExportPayload): Promise<void> {
    const zip = new JSZip();
    const folderName = this.sanitizeFilename(payload.title);
    zip.file(`${folderName}/conversation.md`, payload.content);
    zip.file(`${folderName}/metadata.json`, JSON.stringify(payload, null, 2));

    const content = await zip.generateAsync({ type: 'blob' });
    const filename = `${folderName}_${this.getTimestampStr()}.zip`;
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

  static async exportPDF(payload: ExportPayload): Promise<void> {
    try {
      await chrome.storage.local.set({ omnicontext_export_payload: payload });
      const exportUrl = chrome.runtime.getURL('export.html');
      await chrome.tabs.create({ url: exportUrl, active: true });
    } catch (err) {
      console.error('[OmniContext] PDF export launch error:', err);
    }
  }

  private static sanitizeFilename(str: string): string {
    return (str || 'Conversation')
      .replace(/[^a-zA-Z0-9_\-\s]/g, '')
      .trim()
      .replace(/\s+/g, '_')
      .substring(0, 50);
  }

  private static getTimestampStr(): string {
    const d = new Date();
    return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}_${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}`;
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
