import { CompressionEngine } from '../core/compression';
import { ChatExporter } from '../core/exporter';
import { MemoryVault } from '../core/memoryVault';
import { PLATFORMS } from '../core/platforms';
import { ChatSummarizer } from '../core/summarizer';
import { ArenaExportChoice, CompressionLevel, Conversation, PlatformId } from '../types';

const CODE_FENCE = String.fromCharCode(96, 96, 96);

class SidepanelApp {
  private currentConversation: Conversation | null = null;
  private selectedTurnIndices: Set<number> = new Set();

  constructor() {
    this.initTabs();
    this.initEventListeners();
    this.loadActiveConversation();
    this.loadVault();
    this.loadAISettings();
  }

  private initTabs(): void {
    const tabs = ['export', 'switch', 'vault', 'sites'];
    tabs.forEach((tab) => {
      const btn = document.getElementById(`tab-${tab}`);
      btn?.addEventListener('click', () => {
        tabs.forEach((t) => {
          document.getElementById(`tab-${t}`)?.classList.remove('active');
          document.getElementById(`view-${t}`)?.classList.remove('active');
        });
        btn.classList.add('active');
        document.getElementById(`view-${tab}`)?.classList.add('active');
        if (tab === 'vault') this.loadVault();
      });
    });
  }

  private initEventListeners(): void {
    document.getElementById('btn-refresh')?.addEventListener('click', () => this.loadActiveConversation());
    document.getElementById('compression-level')?.addEventListener('change', () => this.updateEstimates());
    document.getElementById('arena-choice')?.addEventListener('change', () => {
      this.renderTurns();
      this.updateEstimates();
    });

    document.getElementById('btn-select-all')?.addEventListener('click', () => {
      if (!this.currentConversation) return;
      this.currentConversation.turns.forEach((_, i) => this.selectedTurnIndices.add(i));
      this.renderTurns();
      this.updateEstimates();
    });

    document.getElementById('btn-select-none')?.addEventListener('click', () => {
      this.selectedTurnIndices.clear();
      this.renderTurns();
      this.updateEstimates();
    });

    // Exporters
    document.getElementById('btn-export-md')?.addEventListener('click', () => this.exportMarkdown());
    document.getElementById('btn-export-zip')?.addEventListener('click', () => this.exportZip());
    document.getElementById('btn-export-json')?.addEventListener('click', () => this.exportCCMF());
    document.getElementById('btn-export-csv')?.addEventListener('click', () => this.exportCSV());
    document.getElementById('btn-export-cursor')?.addEventListener('click', () => this.exportCursor());
    document.getElementById('btn-export-pdf')?.addEventListener('click', () => this.exportPDF());

    // Switch
    document.getElementById('btn-switch-now')?.addEventListener('click', () => this.executeSwitch());
    document.getElementById('btn-preview-switch')?.addEventListener('click', () => this.previewSwitch());

    document.getElementById('btn-close-modal')?.addEventListener('click', () => {
      document.getElementById('modal-preview')?.classList.remove('active');
    });

    document.getElementById('btn-copy-preview')?.addEventListener('click', () => {
      const text = (document.getElementById('modal-preview-text') as HTMLTextAreaElement).value;
      navigator.clipboard.writeText(text);
      this.showToast('Copied payload to clipboard!');
    });

    document.querySelectorAll('.preset-chip').forEach((chip) => {
      chip.addEventListener('click', (e) => {
        const text = (e.currentTarget as HTMLElement).getAttribute('data-prompt') || '';
        (document.getElementById('opening-prompt') as HTMLTextAreaElement).value = text;
      });
    });
  }

  private async getTargetTab(): Promise<chrome.tabs.Tab | null> {
    const tabs = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    if (tabs[0] && tabs[0].id) return tabs[0];
    const allTabs = await chrome.tabs.query({ active: true });
    return allTabs.find((t) => t.url && !t.url.startsWith('chrome://')) || null;
  }

  private async loadActiveConversation(): Promise<void> {
    const titleEl = document.getElementById('chat-title');
    if (titleEl) titleEl.textContent = 'Scanning active page...';

    const tab = await this.getTargetTab();
    if (!tab || !tab.id) {
      if (titleEl) titleEl.textContent = 'Please open an AI chat webpage';
      return;
    }

    try {
      const response = await chrome.tabs.sendMessage(tab.id, { type: 'SCRAPE_CHAT' });
      if (response && response.success && response.data) {
        this.currentConversation = response.data;
        this.selectedTurnIndices = new Set(this.currentConversation!.turns.map((_, i) => i));

        this.renderHeader();
        this.renderTurns();
        this.updateEstimates();

        if (this.currentConversation!.turns.length > 0) {
          await MemoryVault.saveToVault(this.currentConversation!);
        }
      }
    } catch {
      if (titleEl) titleEl.textContent = 'OmniContext: Refresh this webpage (F5)';
    }
  }

  private renderHeader(): void {
    if (!this.currentConversation) return;

    const titleEl = document.getElementById('chat-title');
    const badgeEl = document.getElementById('platform-badge');
    const turnsEl = document.getElementById('stat-turns');
    const wordsEl = document.getElementById('stat-words');
    const tokensEl = document.getElementById('stat-tokens');
    const arenaEl = document.getElementById('arena-choice-group');

    if (titleEl) titleEl.textContent = this.currentConversation.title;
    if (badgeEl) badgeEl.textContent = this.currentConversation.platform.toUpperCase();
    if (turnsEl) turnsEl.textContent = `${this.currentConversation.turns.length} turns`;

    const words = this.currentConversation.turns.reduce((acc, t) => acc + t.content.split(/\s+/).length, 0);
    if (wordsEl) wordsEl.textContent = `${words.toLocaleString()} words`;
    if (tokensEl) tokensEl.textContent = `~${Math.ceil(words * 1.33).toLocaleString()} tokens`;

    if (arenaEl) {
      arenaEl.style.display = this.currentConversation.isArenaBattle ? 'block' : 'none';
    }
  }

  private renderTurns(): void {
    const container = document.getElementById('cherry-pick-container');
    if (!container || !this.currentConversation) return;

    container.innerHTML = '';
    const arenaChoice = ((document.getElementById('arena-choice') as HTMLSelectElement)?.value || 'both') as ArenaExportChoice;
    const filtered = CompressionEngine.filterArenaTurns(this.currentConversation.turns, arenaChoice);

    if (filtered.length === 0) {
      container.innerHTML = '<p class="empty-state">No messages detected.</p>';
      return;
    }

    this.currentConversation.turns.forEach((turn, idx) => {
      if (!filtered.includes(turn)) return;

      const div = document.createElement('div');
      div.className = `turn-picker-item ${turn.role}`;
      div.innerHTML = `
        <input type="checkbox" id="turn-ch-${idx}" ${this.selectedTurnIndices.has(idx) ? 'checked' : ''}>
        <label for="turn-ch-${idx}">
          <span class="role-badge">${turn.role.toUpperCase()}</span>
          <span class="preview-text">${escapeHtml(turn.content.slice(0, 100))}</span>
        </label>
      `;

      div.querySelector('input')?.addEventListener('change', (e) => {
        if ((e.target as HTMLInputElement).checked) this.selectedTurnIndices.add(idx);
        else this.selectedTurnIndices.delete(idx);
        this.updateEstimates();
      });

      container.appendChild(div);
    });
  }

  private getEffective(): Conversation | null {
    if (!this.currentConversation) return null;
    const arenaChoice = ((document.getElementById('arena-choice') as HTMLSelectElement)?.value || 'both') as ArenaExportChoice;
    const arenaFiltered = CompressionEngine.filterArenaTurns(this.currentConversation.turns, arenaChoice);
    return {
      ...this.currentConversation,
      turns: arenaFiltered.filter((_, idx) => this.selectedTurnIndices.has(idx)),
    };
  }

  private updateEstimates(): void {
    const conv = this.getEffective();
    if (!conv) return;

    const level = ((document.getElementById('compression-level') as HTMLSelectElement)?.value || 'balanced') as CompressionLevel;
    const pinned = (document.getElementById('pinned-rules') as HTMLTextAreaElement)?.value || '';
    const ccmf = CompressionEngine.generateCCMF(conv, level, true, pinned);

    const origEl = document.getElementById('comp-orig-tokens');
    const redEl = document.getElementById('comp-reduced-tokens');
    const pctEl = document.getElementById('comp-pct');
    const barEl = document.getElementById('comp-bar');

    if (origEl) origEl.textContent = ccmf.metrics.original_estimated_tokens.toLocaleString();
    if (redEl) redEl.textContent = ccmf.metrics.compressed_estimated_tokens.toLocaleString();
    if (pctEl) pctEl.textContent = `${ccmf.metrics.token_reduction_pct}%`;
    if (barEl) barEl.style.width = `${Math.min(100, Math.max(0, ccmf.metrics.token_reduction_pct))}%`;
  }

  private exportPDF(): void {
    const conv = this.getEffective();
    if (!conv) return;
    this.showToast('Opening Chrome PDF Print view...');
    ChatExporter.exportPdf(conv, true);
  }

  private exportMarkdown(): void {
    const conv = this.getEffective();
    if (!conv) return;
    const md = ChatExporter.exportMarkdown(conv, { includeFrontmatter: true, includeThinking: true, shouldRedact: true });
    ChatExporter.triggerDownload(md, `${conv.title.replace(/[^a-z0-9]/gi, '_')}.md`, 'text/markdown');
    this.showToast('Markdown downloaded!');
  }

  private async exportZip(): Promise<void> {
    const conv = this.getEffective();
    if (!conv) return;
    await ChatExporter.exportZip(conv, { includeFrontmatter: true, includeThinking: true, shouldRedact: true });
    this.showToast('ZIP Bundle downloaded!');
  }

  private exportCCMF(): void {
    const conv = this.getEffective();
    if (!conv) return;
    const pinned = (document.getElementById('pinned-rules') as HTMLTextAreaElement)?.value || '';
    const ccmf = CompressionEngine.generateCCMF(conv, 'balanced', true, pinned);
    ChatExporter.triggerDownload(JSON.stringify(ccmf, null, 2), `${conv.title.replace(/[^a-z0-9]/gi, '_')}.json`, 'application/json');
    this.showToast('CCMF JSON downloaded!');
  }

  private exportCSV(): void {
    const conv = this.getEffective();
    if (!conv) return;
    const csv = ChatExporter.exportCSV(conv, true);
    ChatExporter.triggerDownload(csv, `${conv.title.replace(/[^a-z0-9]/gi, '_')}.csv`, 'text/csv');
    this.showToast('CSV downloaded!');
  }

  private exportCursor(): void {
    const conv = this.getEffective();
    if (!conv) return;
    const activeCode = CompressionEngine.extractActiveCodebase(conv.turns);
    let rules = `# .cursorrules\n\n## Context\nFrom ${conv.platform} session "${conv.title}"\n\n## Active Codebase\n`;
    for (const [file, code] of Object.entries(activeCode)) {
      rules += `### ${file}\n${CODE_FENCE}\n${code}\n${CODE_FENCE}\n\n`;
    }
    ChatExporter.triggerDownload(rules, '.cursorrules.md', 'text/markdown');
    this.showToast('.cursorrules downloaded!');
  }

  private buildSwitchText(): string {
    const conv = this.getEffective();
    if (!conv) return '';
    const pinned = (document.getElementById('pinned-rules') as HTMLTextAreaElement)?.value || '';
    const directive = (document.getElementById('opening-prompt') as HTMLTextAreaElement)?.value || '';
    const ccmf = CompressionEngine.generateCCMF(conv, 'balanced', true, pinned);

    let payload = '';
    if (pinned.trim()) payload += `[PINNED RULES]\n${pinned.trim()}\n\n`;
    if (directive.trim()) payload += `[CONTINUATION TASK]\n${directive.trim()}\n\n`;
    payload += `[CONTEXT - ${conv.title}]\n`;
    ccmf.turns.forEach((t) => (payload += `\n[${t.role.toUpperCase()}]: ${t.content}\n`));
    return payload.trim();
  }

  private previewSwitch(): void {
    const text = this.buildSwitchText();
    (document.getElementById('modal-preview-text') as HTMLTextAreaElement).value = text;
    (document.getElementById('modal-tokens-count') as HTMLElement).textContent = `~${Math.ceil(text.split(/\s+/).length * 1.33)} tokens`;
    document.getElementById('modal-preview')?.classList.add('active');
  }

  private async executeSwitch(): Promise<void> {
    const text = this.buildSwitchText();
    if (!text) {
      alert('Please scrape or select a conversation first.');
      return;
    }
    const dest = (document.getElementById('dest-platform') as HTMLSelectElement).value as PlatformId;
    const targetUrl = PLATFORMS[dest].url;

    await chrome.runtime.sendMessage({
      type: 'SWITCH_CONTEXT',
      data: { destinationUrl: targetUrl, payload: { text } },
    });
  }

  private async loadVault(): Promise<void> {
    const entries = await MemoryVault.getAllEntries();
    const container = document.getElementById('vault-entries-list');
    if (!container) return;

    if (entries.length === 0) {
      container.innerHTML = '<p class="empty-state">No saved conversations in Vault.</p>';
      return;
    }

    container.innerHTML = entries.map((e) => `
      <div class="vault-card">
        <div class="vault-card-header">
          <strong>${escapeHtml(e.title)}</strong>
          <span class="platform-tag">${e.platform.toUpperCase()}</span>
        </div>
        <p class="vault-card-preview">${escapeHtml(e.preview)}</p>
      </div>
    `).join('');
  }

  private async loadAISettings(): Promise<void> {
    const settings = await ChatSummarizer.getSettings();
    const el = document.getElementById('ai-provider') as HTMLSelectElement;
    if (el) el.value = settings.provider;
  }

  private showToast(msg: string): void {
    const t = document.createElement('div');
    t.className = 'omni-toast visible';
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => {
      t.remove();
    }, 2500);
  }
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m] || m));
}

document.addEventListener('DOMContentLoaded', () => new SidepanelApp());
