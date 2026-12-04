import JSZip from 'jszip';
import { Conversation, MessageTurn, ArenaExportChoice, CCMFSchema } from '../types';
import { CompressionEngine } from './compression';

export class ChatExporter {
  /**
   * Export to Clean Markdown (.md)
   */
  public static exportMarkdown(conv: Conversation, arenaChoice: ArenaExportChoice = 'both', includeThinking = true): string {
    const turns = CompressionEngine.filterArenaTurns(conv.turns, arenaChoice);
    let md = `# ${conv.title}\n\n`;
    md += `**Platform:** ${conv.platformName} | **Date:** ${new Date(conv.createdAt).toLocaleString()} | **URL:** ${conv.url}\n\n`;
    md += `---\n\n`;

    turns.forEach((turn, idx) => {
      const roleLabel =
        turn.role === 'user' ? '👤 User' :
        turn.role === 'model_a' ? `🤖 Model A (${conv.modelAName || 'Model A'})` :
        turn.role === 'model_b' ? `🤖 Model B (${conv.modelBName || 'Model B'})` :
        `🤖 ${turn.modelLabel || 'Assistant'}`;

      md += `### ${idx + 1}. ${roleLabel}\n\n`;

      // Collapsible reasoning trace for DeepSeek / Claude thinking
      if (includeThinking && turn.thinking) {
        md += `<details>\n<summary>💭 <i>View Reasoning / Thinking Process</i></summary>\n\n${turn.thinking}\n\n</details>\n\n`;
      }

      md += `${turn.content}\n\n`;

      if (turn.codeBlocks.length > 0) {
        turn.codeBlocks.forEach(cb => {
          if (!turn.content.includes(cb.code)) {
            md += `\`\`\`${cb.language}\n${cb.code}\n\`\`\`\n\n`;
          }
        });
      }

      md += `---\n\n`;
    });

    return md;
  }

  /**
   * Export to Full ZIP Bundle (Markdown + Local Assets + Extracted Code Repository)
   */
  public static async exportZip(
    conv: Conversation,
    arenaChoice: ArenaExportChoice = 'both',
    ccmf?: CCMFSchema
  ): Promise<Blob> {
    const zip = new JSZip();
    const assetsFolder = zip.folder('assets');
    const codeFolder = zip.folder('code');

    const turns = CompressionEngine.filterArenaTurns(conv.turns, arenaChoice);

    // 1. Fetch inline images and save to /assets/
    let imgCounter = 1;
    for (const turn of turns) {
      for (const attachment of turn.attachments) {
        try {
          const resp = await fetch(attachment.url);
          const blob = await resp.blob();
          const ext = blob.type.split('/')[1] || 'png';
          const filename = `image_${imgCounter}.${ext}`;
          assetsFolder?.file(filename, blob);
          turn.content += `\n\n![Attachment](./assets/${filename})`;
          imgCounter++;
        } catch {
          console.warn('Could not bundle image:', attachment.url);
        }
      }
    }

    // 2. Extract Latest Working Code Files to /code/
    const codebase = CompressionEngine.extractActiveCodebase(turns);
    for (const [filename, code] of Object.entries(codebase)) {
      codeFolder?.file(filename, code);
    }

    // 3. Save Markdown and JSON
    zip.file('conversation.md', this.exportMarkdown(conv, arenaChoice));
    if (ccmf) {
      zip.file('ccmf_memory.json', JSON.stringify(ccmf, null, 2));
    }

    return await zip.generateAsync({ type: 'blob' });
  }

  /**
   * Export to CSV Format
   */
  public static exportCSV(conv: Conversation, arenaChoice: ArenaExportChoice = 'both'): string {
    const turns = CompressionEngine.filterArenaTurns(conv.turns, arenaChoice);
    const headers = ['Index', 'Role', 'Model', 'Content', 'HasCode', 'Timestamp'];
    const rows = turns.map(t => [
      t.index + 1,
      `"${t.role}"`,
      `"${t.modelLabel || ''}"`,
      `"${t.content.replace(/"/g, '""')}"`,
      t.codeBlocks.length > 0 ? 'true' : 'false',
      new Date(t.timestamp).toISOString()
    ]);

    return [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
  }

  /**
   * Trigger local browser download
   */
  public static triggerDownload(blob: Blob, filename: string): void {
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