import { PLATFORMS, detectPlatform } from '../core/platforms';
import {
  AttachmentItem,
  CodeBlock,
  Conversation,
  CustomSiteRule,
  DesignArtifact,
  MessageTurn,
  PlatformId,
} from '../types';

const FENCE = String.fromCharCode(96, 96, 96);

export class UniversalScraper {
  public static async scrape(): Promise<Conversation> {
    const platform = detectPlatform(window.location.hostname);

    // 1. Check custom trained rules
    try {
      if (typeof chrome !== 'undefined' && chrome.storage?.local) {
        const storageKey = `rule_${window.location.hostname}`;
        const stored = await chrome.storage.local.get(storageKey);
        if (stored && stored[storageKey]) {
          const customConv = this.scrapeWithCustomRule(stored[storageKey]);
          if (customConv.turns.length > 0) return customConv;
        }
      }
    } catch {}

    // 2. LMSYS Arena (arena.ai)
    if (platform === 'lmarena') {
      const arenaConv = this.scrapeLmsysArena();
      if (arenaConv.turns.length > 0) return arenaConv;
    }

    // 3. Design platforms
    if (platform === 'design_arena' || platform === 'v0' || platform === 'bolt') {
      const designConv = this.scrapeDesignPlatform(platform);
      if (designConv.turns.length > 0) return designConv;
    }

    // 4. Standard platforms
    if (platform !== 'custom') {
      const stdConv = this.scrapeStandardPlatform(platform);
      if (stdConv.turns.length > 0) return stdConv;
    }

    // 5. Universal Heuristic Scraper (ALWAYS finds text on modern AI sites)
    return this.scrapeHeuristic(platform);
  }

  // --- LMSYS ARENA (arena.ai) ---
  private static scrapeLmsysArena(): Conversation {
    const title = document.title || 'LMSYS Arena Battle';
    const turns: MessageTurn[] = [];

    const paneA = document.querySelector('#model-a, [data-testid="model-a"], .model-a, [aria-label*="Model A"]');
    const paneB = document.querySelector('#model-b, [data-testid="model-b"], .model-b, [aria-label*="Model B"]');

    if (paneA && paneB) {
      const turnsA = this.extractTurnsFromContainer(paneA, 'Model A');
      const turnsB = this.extractTurnsFromContainer(paneB, 'Model B');
      turns.push(...turnsA, ...turnsB);

      if (turns.length > 0) {
        return {
          id: `conv_${Date.now()}`,
          platform: 'lmarena',
          url: window.location.href,
          title: title.replace(/Chatbot Arena.*$/i, '').trim() || 'Arena Battle',
          timestamp: Date.now(),
          isArenaBattle: true,
          turns,
        };
      }
    }

    // Modern arena.ai Next.js message rows
    const messageRows = document.querySelectorAll('[data-role], .prose, article, div[class*="message"]');
    messageRows.forEach((row, idx) => {
      const text = this.htmlToMarkdown(row as HTMLElement).trim();
      if (text.length > 10) {
        const isUser = row.getAttribute('data-role') === 'user' || row.classList.contains('user') || idx % 2 === 0;
        turns.push({
          id: `turn_${idx}`,
          role: isUser ? 'user' : 'assistant',
          content: text,
          timestamp: Date.now(),
        });
      }
    });

    return {
      id: `conv_${Date.now()}`,
      platform: 'lmarena',
      url: window.location.href,
      title: title.replace(/Chatbot Arena.*$/i, '').trim() || 'Arena Chat Session',
      timestamp: Date.now(),
      isArenaBattle: false,
      turns,
    };
  }

  private static extractTurnsFromContainer(container: Element, modelTag: string): MessageTurn[] {
    const turns: MessageTurn[] = [];
    const elements = container.querySelectorAll('.message, [data-role], .prose, p');

    elements.forEach((el, idx) => {
      const isUser = el.getAttribute('data-role') === 'user' || el.classList.contains('user');
      const content = this.htmlToMarkdown(el as HTMLElement).trim();
      if (!content || content.length < 5) return;

      turns.push({
        id: `turn_${modelTag}_${idx}`,
        role: isUser ? 'user' : 'assistant',
        content,
        modelTag: isUser ? undefined : modelTag,
        timestamp: Date.now(),
      });
    });

    return turns;
  }

  // --- DESIGN PLATFORMS ---
  private static scrapeDesignPlatform(platform: PlatformId): Conversation {
    const title = document.title || `${platform.toUpperCase()} Project`;
    const turns: MessageTurn[] = [];
    const config = PLATFORMS[platform];

    const userEls = Array.from(document.querySelectorAll(config.userMessageSelector));
    const aiEls = Array.from(document.querySelectorAll(config.aiMessageSelector));

    const maxLength = Math.max(userEls.length, aiEls.length);
    for (let i = 0; i < maxLength; i++) {
      if (userEls[i]) turns.push(this.packageTurn(userEls[i] as HTMLElement, 'user', i * 2, 'User'));
      if (aiEls[i]) turns.push(this.packageTurn(aiEls[i] as HTMLElement, 'assistant', i * 2 + 1, 'AI'));
    }

    return {
      id: `conv_${Date.now()}`,
      platform,
      url: window.location.href,
      title,
      timestamp: Date.now(),
      turns,
    };
  }

  // --- STANDARD PLATFORMS (ChatGPT, Claude, etc.) ---
  private static scrapeStandardPlatform(platform: PlatformId): Conversation {
    const config = PLATFORMS[platform];
    const turns: MessageTurn[] = [];

    // Check articles first (modern ChatGPT & Claude)
    const articles = document.querySelectorAll('article');
    if (articles.length > 0) {
      articles.forEach((art, idx) => {
        const isUser = !!art.querySelector(config.userMessageSelector) || !!art.querySelector('[data-message-author-role="user"]');
        const content = this.htmlToMarkdown(art).trim();
        if (content.length > 5) {
          turns.push({
            id: `art_${idx}`,
            role: isUser ? 'user' : 'assistant',
            authorName: isUser ? 'User' : config.name,
            content,
            timestamp: Date.now(),
          });
        }
      });

      if (turns.length > 0) {
        return {
          id: `conv_${Date.now()}`,
          platform,
          url: window.location.href,
          title: document.title || `${config.name} Conversation`,
          timestamp: Date.now(),
          turns,
        };
      }
    }

    // Direct selectors fallback
    const userEls = Array.from(document.querySelectorAll(config.userMessageSelector));
    const aiEls = Array.from(document.querySelectorAll(config.aiMessageSelector));

    const merged: { el: HTMLElement; role: 'user' | 'assistant' }[] = [];
    userEls.forEach((u) => merged.push({ el: u as HTMLElement, role: 'user' }));
    aiEls.forEach((a) => merged.push({ el: a as HTMLElement, role: 'assistant' }));

    merged.sort((a, b) => (a.el.compareDocumentPosition(b.el) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));

    merged.forEach((item, idx) => {
      turns.push(this.packageTurn(item.el, item.role, idx, item.role === 'user' ? 'User' : config.name));
    });

    return {
      id: `conv_${Date.now()}`,
      platform,
      url: window.location.href,
      title: document.title || `${config.name} Conversation`,
      timestamp: Date.now(),
      turns,
    };
  }

  // --- CUSTOM RULE SCRAPER ---
  private static scrapeWithCustomRule(rule: CustomSiteRule): Conversation {
    const turns: MessageTurn[] = [];
    const userNodes = rule.userBubbleSelector ? Array.from(document.querySelectorAll(rule.userBubbleSelector)) : [];
    const aiNodes = rule.aiBubbleSelector ? Array.from(document.querySelectorAll(rule.aiBubbleSelector)) : [];

    const merged: { el: HTMLElement; role: 'user' | 'assistant' }[] = [];
    userNodes.forEach((u) => merged.push({ el: u as HTMLElement, role: 'user' }));
    aiNodes.forEach((a) => merged.push({ el: a as HTMLElement, role: 'assistant' }));

    merged.sort((a, b) => (a.el.compareDocumentPosition(b.el) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));

    merged.forEach((item, idx) => {
      turns.push(this.packageTurn(item.el, item.role, idx, item.role === 'user' ? 'User' : 'Custom AI'));
    });

    return {
      id: `conv_${Date.now()}`,
      platform: 'custom',
      url: window.location.href,
      title: document.title || `${rule.hostname} Chat`,
      timestamp: Date.now(),
      turns,
    };
  }

  // --- UNIVERSAL HEURISTIC SCRAPER (Guaranteed to find dialogue blocks) ---
  private static scrapeHeuristic(platform: PlatformId): Conversation {
    const turns: MessageTurn[] = [];

    // Scan all prose, paragraphs, and markdown blocks
    const potentialBlocks = Array.from(
      document.querySelectorAll('main div, article, .prose, [class*="message"], [class*="bubble"], [class*="chat"]')
    );

    const validBlocks = potentialBlocks.filter((el) => {
      const text = el.textContent?.trim() || '';
      const rect = el.getBoundingClientRect();
      return (
        text.length > 20 &&
        rect.height > 20 &&
        rect.width > 200 &&
        !['NAV', 'HEADER', 'FOOTER', 'SCRIPT', 'STYLE'].includes(el.tagName)
      );
    });

    // Remove duplicates where parents contain children
    const filtered: HTMLElement[] = [];
    validBlocks.forEach((node) => {
      const isContained = validBlocks.some((other) => other !== node && other.contains(node));
      if (!isContained) filtered.push(node as HTMLElement);
    });

    filtered.slice(0, 40).forEach((b, idx) => {
      const text = this.htmlToMarkdown(b);
      if (text.length > 15) {
        turns.push({
          id: `heuristic_${idx}`,
          role: idx % 2 === 0 ? 'user' : 'assistant',
          content: text,
          timestamp: Date.now(),
        });
      }
    });

    return {
      id: `conv_${Date.now()}`,
      platform,
      url: window.location.href,
      title: document.title || 'Extracted Conversation',
      timestamp: Date.now(),
      turns,
    };
  }

  // --- PACKAGING ---
  private static packageTurn(el: HTMLElement, role: 'user' | 'assistant', index: number, authorName: string): MessageTurn {
    return {
      id: `turn_${index}`,
      role,
      authorName,
      content: this.htmlToMarkdown(el),
      timestamp: Date.now(),
    };
  }

  // --- RICH HTML-TO-MARKDOWN ---
  public static htmlToMarkdown(element: HTMLElement): string {
    const clone = element.cloneNode(true) as HTMLElement;
    const unwanted = clone.querySelectorAll('button, svg, script, style, .copy-button, [aria-hidden="true"]');
    unwanted.forEach((n) => n.remove());

    return this.walkNode(clone).trim().replace(/\n{3,}/g, '\n\n');
  }

  private static walkNode(node: Node): string {
    if (node.nodeType === Node.TEXT_NODE) return node.textContent || '';
    if (node.nodeType !== Node.ELEMENT_NODE) return '';

    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();

    if (tag === 'pre') {
      const codeEl = el.querySelector('code') || el;
      return `\n${FENCE}\n${codeEl.textContent?.trim()}\n${FENCE}\n`;
    }
    if (tag === 'code') return ` \`${el.textContent}\` `;
    if (['h1', 'h2', 'h3'].includes(tag)) return `\n\n### ${this.getChildrenText(el)}\n\n`;
    if (tag === 'strong' || tag === 'b') return `**${this.getChildrenText(el)}**`;
    if (tag === 'em' || tag === 'i') return `*${this.getChildrenText(el)}*`;
    if (tag === 'p' || tag === 'div') {
      const inner = this.getChildrenText(el);
      return inner.trim() ? `\n${inner}\n` : '';
    }
    return this.getChildrenText(el);
  }

  private static getChildrenText(el: HTMLElement): string {
    let out = '';
    el.childNodes.forEach((child) => {
      out += this.walkNode(child);
    });
    return out;
  }
}