import { CompressionEngine } from '../core/compression';
import { ChatExporter } from '../core/exporter';
import { MemoryVault } from '../core/memoryVault';
import { PLATFORMS, detectPlatform } from '../core/platforms';
import { ChatSummarizer } from '../core/summarizer';
import {
  ArenaExportChoice,
  CCMFSchema,
  CompressionLevel,
  Conversation,
  CustomSiteRule,
  MessageTurn,
  PlatformId,
  SwitchContextConfig,
} from '../types';

// ASCII 96 is backtick: generates triple-backticks safely with zero syntax ambiguity
const CODE_FENCE = String.fromCharCode(96, 96, 96);

class SidepanelApp {
  private currentConversation: Conversation | null = null;
  private selectedTurnIndices: Set<number> = new Set();
  private activeTab: string = 'export';

  constructor() {
    this.initTabs();
    this.initEventListeners();
    this.loadActiveConversation();
    this.loadVault();
    this.loadCustomRules();
    this.loadAISettings();
  }

  // --- TAB NAVIGATION ---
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
        this.activeTab = tab;

        if (tab === 'vault') this.loadVault();
        if (tab === 'sites') this.loadCustomRules();
      });
    });
  }

  // --- EVENT LISTENERS ---
  private initEventListeners(): void {
    // Refresh button
    document.getElementById('btn-refresh')?.addEventListener('click', () => {
      this.loadActiveConversation();
    });

    // Compression level change
    document.getElementById('compression-level')?.addEventListener('change', () => {
      this.updateCompressionEstimates();
    });

    // Arena choice change
    document.getElementById('arena-choice')?.addEventListener('change', () => {
      this.renderCherryPickList();
      this.updateCompressionEstimates();
    });

    // Cherry pick select all / none
    document.getElementById('btn-select-all')?.addEventListener('click', () => {
      if (!this.currentConversation) return;
      this.currentConversation.turns.forEach((_, idx) => this.selectedTurnIndices.add(idx));
      this.renderCherryPickList();
      this.updateCompressionEstimates();
    });

    document.getElementById('btn-select-none')?.addEventListener('click', () => {
      this.selectedTurnIndices.clear();
      this.renderCherryPickList();
      this.updateCompressionEstimates();
    });

    // Redaction checkbox
    document.getElementById('opt-redact')?.addEventListener('change', () => {
      this.updateCompressionEstimates();
    });

    // Export buttons
    document.getElementById('btn-export-md')?.addEventListener('click', () => this.handleExportMarkdown());
    document.getElementById('btn-export-zip')?.addEventListener('click', () => this.handleExportZip());
    document.getElementById('btn-export-json')?.addEventListener('click', () => this.handleExportCCMF());
    document.getElementById('btn-export-csv')?.addEventListener('click', () => this.handleExportCSV());
    document.getElementById('btn-export-cursor')?.addEventListener('click', () => this.handleExportCursorRules());
    document.getElementById('btn-export-pdf')?.addEventListener('click', () => window.print());

    // Switch buttons
    document.getElementById('btn-preview-switch')?.addEventListener('click', () => this.handlePreviewSwitch());
    document.getElementById('btn-switch-now')?.addEventListener('click', () => this.handleExecuteSwitch());

    // Opening prompt preset chips
    document.querySelectorAll('.preset-chip').forEach((chip) => {
      chip.addEventListener('click', (e) => {
        const target = e.currentTarget as HTMLElement;
        const prompt = target.getAttribute('data-prompt') || '';
        const openingInput = document.getElementById('opening-prompt') as HTMLTextAreaElement;
        if (openingInput) openingInput.value = prompt;
      });
    });

    // Preview Modal Close & Copy
    document.getElementById('btn-close-modal')?.addEventListener('click', () => {
      document.getElementById('modal-preview')?.classList.remove('active');
    });

    document.getElementById('btn-copy-preview')?.addEventListener('click', () => {
      const text = (document.getElementById('modal-preview-text') as HTMLTextAreaElement)?.value || '';
      navigator.clipboard.writeText(text);
      this.showToast('Copied payload to clipboard!');
    });

    // Vault search & filters
    document.getElementById('vault-search')?.addEventListener('input', () => this.filterVault());
    document.getElementById('vault-platform-filter')?.addEventListener('change', () => this.filterVault());
    document.getElementById('vault-code-only')?.addEventListener('change', () => this.filterVault());
    document.getElementById('btn-scan-folder')?.addEventListener('click', () => this.handleScanLocalFolder());

    // AI Settings
    document.getElementById('btn-save-ai')?.addEventListener('click', () => this.saveAISettings());
    document.getElementById('btn-test-ai')?.addEventListener('click', () => this.testAIConnection());

    // Visual Trainer
    document.getElementById('btn-train-site')?.addEventListener('click', () => this.startVisualTrainer());
    document.getElementById('btn-clear-rules')?.addEventListener('click', () => this.clearCustomRules());
  }

  // --- SCRAPE & LOAD CONVERSATION ---
  private async loadActiveConversation(): Promise<void> {
    const statusEl = document.getElementById('chat-title');
    if (statusEl) statusEl.textContent = 'Scanning conversation...';

    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || !tab.id || !tab.url) {
      if (statusEl) statusEl.textContent = 'No active webpage detected';
      return;
    }

    try {
      const response = await chrome.tabs.sendMessage(tab.id, { type: 'SCRAPE_CHAT' });
      if (response && response.success && response.data) {
        this.currentConversation = response.data;
        this.selectedTurnIndices = new Set(this.currentConversation!.turns.map((_, i) => i));

        this.renderConversationHeader();
        this.renderCherryPickList();
        this.updateCompressionEstimates();

        // Auto-save to vault
        await MemoryVault.saveToVault(this.currentConversation!);
      } else {
        if (statusEl) statusEl.textContent = 'No chat messages found on this page';
      }
    } catch {
      if (statusEl) statusEl.textContent = 'OmniContext content script not ready. Refresh this tab.';
    }
  }

  private renderConversationHeader(): void {
    if (!this.currentConversation) return;

    const titleEl = document.getElementById('chat-title');
    const badgeEl = document.getElementById('platform-badge');
    const turnsEl = document.getElementById('stat-turns');
    const wordsEl = document.getElementById('stat-words');
    const tokensEl = document.getElementById('stat-tokens');
    const arenaGroup = document.getElementById('arena-choice-group');

    if (titleEl) titleEl.textContent = this.currentConversation.title;
    if (badgeEl) badgeEl.textContent = this.currentConversation.platform.toUpperCase();
    if (turnsEl) turnsEl.textContent = `${this.currentConversation.turns.length} turns`;

    const totalWords = this.currentConversation.turns.reduce((acc, t) => acc + t.content.split(/\s+/).length, 0);
    if (wordsEl) wordsEl.textContent = `${totalWords.toLocaleString()} words`;

    const estTokens = Math.ceil(totalWords * 1.33);
    if (tokensEl) tokensEl.textContent = `~${estTokens.toLocaleString()} tokens`;

    // Show or hide Arena Selector
    if (arenaGroup) {
      arenaGroup.style.display = this.currentConversation.isArenaBattle ? 'block' : 'none';
    }
  }

  private renderCherryPickList(): void {
    const container = document.getElementById('cherry-pick-container');
    if (!container || !this.currentConversation) return;

    container.innerHTML = '';
    const arenaChoice = ((document.getElementById('arena-choice') as HTMLSelectElement)?.value || 'both') as ArenaExportChoice;
    const filteredTurns = CompressionEngine.filterArenaTurns(this.currentConversation.turns, arenaChoice);

    this.currentConversation.turns.forEach((turn, idx) => {
      if (!filteredTurns.includes(turn)) return;

      const div = document.createElement('div');
      div.className = `turn-picker-item ${turn.role}`;

      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.checked = this.selectedTurnIndices.has(idx);
      checkbox.id = `turn-check-${idx}`;

      checkbox.addEventListener('change', (e) => {
        if ((e.target as HTMLInputElement).checked) {
          this.selectedTurnIndices.add(idx);
        } else {
          this.selectedTurnIndices.delete(idx);
        }
        this.updateCompressionEstimates();
      });

      const label = document.createElement('label');
      label.htmlFor = `turn-check-${idx}`;

      const roleBadge = document.createElement('span');
      roleBadge.className = 'role-badge';
      roleBadge.textContent = turn.role.toUpperCase();

      const previewText = document.createElement('span');
      previewText.className = 'preview-text';
      previewText.textContent = turn.content.substring(0, 110) + (turn.content.length > 110 ? '...' : '');

      label.appendChild(roleBadge);
      label.appendChild(previewText);
      div.appendChild(checkbox);
      div.appendChild(label);
      container.appendChild(div);
    });
  }

  private getEffectiveConversation(): Conversation | null {
    if (!this.currentConversation) return null;

    const arenaChoice = ((document.getElementById('arena-choice') as HTMLSelectElement)?.value || 'both') as ArenaExportChoice;
    const arenaFiltered = CompressionEngine.filterArenaTurns(this.currentConversation.turns, arenaChoice);

    const cherryPicked = arenaFiltered.filter((_, idx) => this.selectedTurnIndices.has(idx));

    return {
      ...this.currentConversation,
      turns: cherryPicked,
    };
  }

  private updateCompressionEstimates(): void {
    const conv = this.getEffectiveConversation();
    if (!conv) return;

    const level = ((document.getElementById('compression-level') as HTMLSelectElement)?.value || 'balanced') as CompressionLevel;
    const shouldRedact = (document.getElementById('opt-redact') as HTMLInputElement)?.checked ?? true;

    const ccmf = CompressionEngine.generateCCMF(conv, level, shouldRedact);

    const origEl = document.getElementById('comp-orig-tokens');
    const redEl = document.getElementById('comp-reduced-tokens');
    const pctEl = document.getElementById('comp-pct');
    const barEl = document.getElementById('comp-bar');

    if (origEl) origEl.textContent = ccmf.metrics.original_estimated_tokens.toLocaleString();
    if (redEl) redEl.textContent = ccmf.metrics.compressed_estimated_tokens.toLocaleString();
    if (pctEl) pctEl.textContent = `${ccmf.metrics.token_reduction_pct}%`;
    if (barEl) barEl.style.width = `${Math.min(100, Math.max(0, ccmf.metrics.token_reduction_pct))}%`;
  }

  // --- EXPORT HANDLERS ---
  private async handleExportMarkdown(): Promise<void> {
    const conv = this.getEffectiveConversation();
    if (!conv) return;

    const includeFrontmatter = (document.getElementById('opt-frontmatter') as HTMLInputElement)?.checked ?? true;
    const includeThinking = (document.getElementById('opt-thinking') as HTMLInputElement)?.checked ?? true;
    const shouldRedact = (document.getElementById('opt-redact') as HTMLInputElement)?.checked ?? true;

    const md = ChatExporter.exportMarkdown(conv, { includeFrontmatter, includeThinking, shouldRedact });
    const filename = `${conv.title.replace(/[^a-z0-9]/gi, '_').toLowerCase()}_export.md`;

    ChatExporter.triggerDownload(md, filename, 'text/markdown');
    this.showToast('Markdown exported successfully!');
  }

  private async handleExportZip(): Promise<void> {
    const conv = this.getEffectiveConversation();
    if (!conv) return;

    const includeFrontmatter = (document.getElementById('opt-frontmatter') as HTMLInputElement)?.checked ?? true;
    const includeThinking = (document.getElementById('opt-thinking') as HTMLInputElement)?.checked ?? true;
    const shouldRedact = (document.getElementById('opt-redact') as HTMLInputElement)?.checked ?? true;

    this.showToast('Bundling ZIP archive with assets...');
    await ChatExporter.exportZip(conv, { includeFrontmatter, includeThinking, shouldRedact });
    this.showToast('ZIP Bundle exported!');
  }

  private async handleExportCCMF(): Promise<void> {
    const conv = this.getEffectiveConversation();
    if (!conv) return;

    const level = ((document.getElementById('compression-level') as HTMLSelectElement)?.value || 'balanced') as CompressionLevel;
    const shouldRedact = (document.getElementById('opt-redact') as HTMLInputElement)?.checked ?? true;

    const ccmf = CompressionEngine.generateCCMF(conv, level, shouldRedact);
    const jsonStr = JSON.stringify(ccmf, null, 2);
    const filename = `${conv.title.replace(/[^a-z0-9]/gi, '_').toLowerCase()}_ccmf.json`;

    ChatExporter.triggerDownload(jsonStr, filename, 'application/json');
    this.showToast('CCMF v2.0 JSON exported!');
  }

  private async handleExportCSV(): Promise<void> {
    const conv = this.getEffectiveConversation();
    if (!conv) return;

    const shouldRedact = (document.getElementById('opt-redact') as HTMLInputElement)?.checked ?? true;
    const csv = ChatExporter.exportCSV(conv, shouldRedact);
    const filename = `${conv.title.replace(/[^a-z0-9]/gi, '_').toLowerCase()}_turns.csv`;

    ChatExporter.triggerDownload(csv, filename, 'text/csv');
    this.showToast('CSV exported!');
  }

  private async handleExportCursorRules(): Promise<void> {
    const conv = this.getEffectiveConversation();
    if (!conv) return;

    const ccmf = CompressionEngine.generateCCMF(conv, 'ultra_ccmf', true);
    const summary = await ChatSummarizer.summarize(conv);

    let rules = `# .cursorrules / .windsurfrules\n\n`;
    rules += `## Project Overview\n${summary.executive_summary}\n\n`;
    rules += `## Architecture Decisions\n`;
    ccmf.key_decisions.forEach((d) => (rules += `- ${d}\n`));
    rules += `\n## Code Standards & Directives\n`;
    rules += `- Write clean, modular, typed code adhering to modern standards.\n`;
    rules += `- Refer to the latest codebase state below.\n\n`;
    rules += `## Active Files Reference\n`;
    Object.keys(ccmf.active_codebase_state).forEach((f) => {
      rules += `- **${f}**\n`;
    });

    ChatExporter.triggerDownload(rules, '.cursorrules.md', 'text/markdown');
    this.showToast('.cursorrules exported!');
  }

  // --- SWITCH CONTEXT HANDLERS ---
  private buildSwitchPayload(): { text: string; config: SwitchContextConfig } {
    const conv = this.getEffectiveConversation();
    const dest = ((document.getElementById('dest-platform') as HTMLSelectElement)?.value || 'claude') as PlatformId;
    const level = ((document.getElementById('compression-level') as HTMLSelectElement)?.value || 'balanced') as CompressionLevel;
    const shouldRedact = (document.getElementById('opt-redact') as HTMLInputElement)?.checked ?? true;
    const pinnedRules = (document.getElementById('pinned-rules') as HTMLTextAreaElement)?.value || '';
    const openingPrompt = (document.getElementById('opening-prompt') as HTMLTextAreaElement)?.value || '';
    const autoSubmit = (document.getElementById('auto-submit-toggle') as HTMLInputElement)?.checked ?? false;

    const config: SwitchContextConfig = {
      destinationPlatform: dest,
      compressionLevel: level,
      pinnedRules,
      openingContinuationPrompt: openingPrompt,
      redactSecrets: shouldRedact,
      autoSubmit,
    };

    if (!conv) return { text: '', config };

    const ccmf = CompressionEngine.generateCCMF(conv, level, shouldRedact);

    let payload = '';

    if (pinnedRules.trim()) {
      payload += `[MANDATORY SYSTEM DIRECTIVES & PINNED RULES]\n${pinnedRules.trim()}\n\n`;
    }

    if (openingPrompt.trim()) {
      payload += `[CONTINUATION TASK]\n${openingPrompt.trim()}\n\n`;
    }

    payload += `[CONVERSATION CONTEXT & ACTIVE STATE (CCMF v2.0)]\n`;
    payload += `Title: ${ccmf.meta.title} (${ccmf.meta.source_platform})\n`;

    if (Object.keys(ccmf.active_codebase_state).length > 0) {
      payload += `\n-- ACTIVE CODEBASE STATE --\n`;
      for (const [file, code] of Object.entries(ccmf.active_codebase_state)) {
        payload += `File: ${file}\n${CODE_FENCE}\n${code}\n${CODE_FENCE}\n\n`;
      }
    }

    payload += `\n-- RECENT DIALOGUE TURNS --\n`;
    ccmf.turns.forEach((t) => {
      payload += `\n[${t.role.toUpperCase()}]:\n${t.content}\n`;
    });

    return { text: payload.trim(), config };
  }

  private handlePreviewSwitch(): void {
    const { text } = this.buildSwitchPayload();
    const modal = document.getElementById('modal-preview');
    const modalText = document.getElementById('modal-preview-text') as HTMLTextAreaElement;
    const tokenCount = document.getElementById('modal-tokens-count');

    if (modalText) modalText.value = text;
    if (tokenCount) tokenCount.textContent = `~${Math.ceil(text.split(/\s+/).length * 1.33).toLocaleString()} tokens`;
    if (modal) modal.classList.add('active');
  }

  private async handleExecuteSwitch(): Promise<void> {
    const { text, config } = this.buildSwitchPayload();
    if (!text) {
      this.showToast('No conversation context to switch!');
      return;
    }

    const platformConfig = PLATFORMS[config.destinationPlatform];
    this.showToast(`Switching context to ${platformConfig.name}...`);

    await chrome.runtime.sendMessage({
      type: 'SWITCH_CONTEXT',
      data: {
        destinationUrl: platformConfig.url,
        payload: {
          text,
          pinnedRules: config.pinnedRules,
          openingPrompt: config.openingContinuationPrompt,
          autoSubmit: config.autoSubmit,
        },
      },
    });
  }

  // --- LOCAL MEMORY VAULT ---
  private async loadVault(): Promise<void> {
    const entries = await MemoryVault.getAllEntries();
    this.renderVaultList(entries);
  }

  private async filterVault(): Promise<void> {
    const query = (document.getElementById('vault-search') as HTMLInputElement)?.value || '';
    const platform = (document.getElementById('vault-platform-filter') as HTMLSelectElement)?.value || 'all';
    const codeOnly = (document.getElementById('vault-code-only') as HTMLInputElement)?.checked ?? false;

    let entries = await MemoryVault.getAllEntries();

    if (query.trim()) {
      entries = await MemoryVault.semanticSearch(query);
    }

    if (platform !== 'all') {
      entries = entries.filter((e) => e.platform === platform);
    }

    if (codeOnly) {
      entries = entries.filter((e) => e.hasCode);
    }

    this.renderVaultList(entries);
  }

  private renderVaultList(entries: any[]): void {
    const container = document.getElementById('vault-entries-list');
    const countEl = document.getElementById('vault-total-count');
    if (!container) return;

    if (countEl) countEl.textContent = `${entries.length} items`;
    container.innerHTML = '';

    if (entries.length === 0) {
      container.innerHTML = '<div class="vault-empty">No matching conversation memories in Vault.</div>';
      return;
    }

    entries.forEach((entry) => {
      const card = document.createElement('div');
      card.className = 'vault-card';

      const header = document.createElement('div');
      header.className = 'vault-card-header';

      const title = document.createElement('strong');
      title.textContent = entry.title;

      const badge = document.createElement('span');
      badge.className = 'platform-tag';
      badge.textContent = entry.platform.toUpperCase();

      header.appendChild(title);
      header.appendChild(badge);

      const preview = document.createElement('p');
      preview.className = 'vault-card-preview';
      preview.textContent = entry.preview;

      const footer = document.createElement('div');
      footer.className = 'vault-card-footer';

      const date = document.createElement('span');
      date.textContent = new Date(entry.timestamp).toLocaleDateString();

      const btnRestore = document.createElement('button');
      btnRestore.className = 'btn-small';
      btnRestore.textContent = 'Load';
      btnRestore.addEventListener('click', () => {
        this.currentConversation = entry.fullConversation;
        this.selectedTurnIndices = new Set(this.currentConversation!.turns.map((_, i) => i));
        this.renderConversationHeader();
        this.renderCherryPickList();
        this.updateCompressionEstimates();

        document.getElementById('tab-export')?.click();
        this.showToast(`Loaded "${entry.title}" into Export panel`);
      });

      const btnDelete = document.createElement('button');
      btnDelete.className = 'btn-small btn-danger';
      btnDelete.textContent = 'Delete';
      btnDelete.addEventListener('click', async () => {
        await MemoryVault.deleteEntry(entry.id);
        this.loadVault();
      });

      footer.appendChild(date);
      footer.appendChild(btnRestore);
      footer.appendChild(btnDelete);

      card.appendChild(header);
      card.appendChild(preview);
      card.appendChild(footer);

      container.appendChild(card);
    });
  }

  private async handleScanLocalFolder(): Promise<void> {
    this.showToast('Select a folder containing .md or .json chats...');
    const count = await MemoryVault.scanLocalFolder();
    this.showToast(`Indexed ${count} local conversation files!`);
    this.loadVault();
  }

  // --- AI SETTINGS ---
  private async loadAISettings(): Promise<void> {
    const settings = await ChatSummarizer.getSettings();
    (document.getElementById('ai-provider') as HTMLSelectElement).value = settings.provider;
    (document.getElementById('ai-api-key') as HTMLInputElement).value = settings.apiKey;
    (document.getElementById('ai-endpoint') as HTMLInputElement).value = settings.endpoint;
    (document.getElementById('ai-model') as HTMLInputElement).value = settings.model;
  }

  private async saveAISettings(): Promise<void> {
    const provider = (document.getElementById('ai-provider') as HTMLSelectElement).value as any;
    const apiKey = (document.getElementById('ai-api-key') as HTMLInputElement).value;
    const endpoint = (document.getElementById('ai-endpoint') as HTMLInputElement).value;
    const model = (document.getElementById('ai-model') as HTMLInputElement).value;

    await ChatSummarizer.saveSettings({ provider, apiKey, endpoint, model });
    this.showToast('AI Summarizer settings saved!');
  }

  private async testAIConnection(): Promise<void> {
    const statusMsg = document.getElementById('ai-status-msg');
    if (statusMsg) statusMsg.textContent = 'Testing connection...';

    const testConv: Conversation = {
      id: 'test',
      platform: 'custom',
      url: 'https://test.local',
      title: 'Connection Test',
      timestamp: Date.now(),
      turns: [
        { id: '1', role: 'user', content: 'Say hello in 3 words.' },
        { id: '2', role: 'assistant', content: 'Hello OmniContext user!' },
      ],
    };

    try {
      const result = await ChatSummarizer.summarize(testConv);
      if (statusMsg) {
        statusMsg.textContent = `Success (${result.engine_used}): ${result.executive_summary}`;
        statusMsg.style.color = 'var(--color-success)';
      }
    } catch (e: any) {
      if (statusMsg) {
        statusMsg.textContent = `Error: ${e.message}`;
        statusMsg.style.color = 'var(--color-danger)';
      }
    }
  }

  // --- CUSTOM WEBSITE RULES & 2-CLICK TRAINER ---
  private async loadCustomRules(): Promise<void> {
    const container = document.getElementById('custom-rules-list');
    if (!container) return;

    container.innerHTML = '';
    const storage = await chrome.storage.local.get(null);
    const rules: CustomSiteRule[] = [];

    for (const [key, value] of Object.entries(storage)) {
      if (key.startsWith('rule_')) {
        rules.push(value as CustomSiteRule);
      }
    }

    if (rules.length === 0) {
      container.innerHTML = '<div class="rules-empty">No custom websites trained yet. Use 2-Click Training on any AI web app!</div>';
      return;
    }

    rules.forEach((rule) => {
      const item = document.createElement('div');
      item.className = 'rule-item';
      item.innerHTML = `
        <div class="rule-header">
          <strong>${rule.hostname}</strong>
          <button class="btn-small btn-danger" data-host="${rule.hostname}">Remove</button>
        </div>
        <div class="rule-details">
          <span>User: <code>${rule.userBubbleSelector}</code></span>
          <span>AI: <code>${rule.aiBubbleSelector}</code></span>
        </div>
      `;

      item.querySelector('button')?.addEventListener('click', async () => {
        await chrome.storage.local.remove(`rule_${rule.hostname}`);
        this.loadCustomRules();
      });

      container.appendChild(item);
    });
  }

  private async clearCustomRules(): Promise<void> {
    const storage = await chrome.storage.local.get(null);
    const keysToRemove = Object.keys(storage).filter((k) => k.startsWith('rule_'));
    await chrome.storage.local.remove(keysToRemove);
    this.loadCustomRules();
    this.showToast('Cleared all custom site rules');
  }

  private async startVisualTrainer(): Promise<void> {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || !tab.id) return;

    this.showToast('Click 1 User Bubble, then 1 AI Bubble on the active tab');
    await chrome.tabs.sendMessage(tab.id, { type: 'START_VISUAL_PICKER' });
  }

  private showToast(msg: string): void {
    const toast = document.createElement('div');
    toast.className = 'omni-toast';
    toast.textContent = msg;
    document.body.appendChild(toast);

    setTimeout(() => toast.classList.add('visible'), 20);
    setTimeout(() => {
      toast.classList.remove('visible');
      setTimeout(() => toast.remove(), 300);
    }, 2800);
  }
}

document.addEventListener('DOMContentLoaded', () => {
  new SidepanelApp();
});