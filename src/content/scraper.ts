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

    // 1. Check for custom site rule saved via 2-click trainer safely
    try {
      if (typeof chrome !== 'undefined' && chrome.storage?.local) {
        const storageKey = `rule_${window.location.hostname}`;
        const stored = await chrome.storage.local.get(storageKey);
        if (stored && stored[storageKey]) {
          return this.scrapeWithCustomRule(stored[storageKey]);
        }
      }
    } catch {
      // Ignore extension context invalidation
    }

    // 2. LMSYS Chatbot Arena Battle & Direct Chat (arena.ai / lmarena.ai)
    if (platform === 'lmarena') {
      return this.scrapeLmsysArena();
    }

    // 3. Design & Live Code Platforms (Design Arena, v0, Bolt)
    if (platform === 'design_arena' || platform === 'v0' || platform === 'bolt') {
      return this.scrapeDesignPlatform(platform);
    }

    // 4. Native Platform Adapters
    if (platform !== 'custom') {
      const conv = this.scrapeStandardPlatform(platform);
      if (conv.turns.length > 0) return conv;
    }

    // 5. Tier 2 Heuristic Fallback
    return this.scrapeHeuristic(platform);
  }

  // --- LMSYS ARENA (arena.ai) SPECIALIZED SCRAPER ---
  private static scrapeLmsysArena(): Conversation {
    const title = document.title || 'LMSYS Arena Battle';
    const turns: MessageTurn[] = [];

    // Check for Model A vs Model B side-by-side battle panes
    const paneA = document.querySelector('#model-a, [data-testid="model-a"], .model-a, .battle-pane:first-child');
    const paneB = document.querySelector('#model-b, [data-testid="model-b"], .model-b, .battle-pane:last-child');

    const isBattle = !!(paneA && paneB) || (document.body.innerText.includes('Model A') && document.body.innerText.includes('Model B'));

    if (isBattle && paneA && paneB) {
      const turnsA = this.extractTurnsFromContainer(paneA, 'Model A');
      const turnsB = this.extractTurnsFromContainer(paneB, 'Model B');
      turns.push(...turnsA, ...turnsB);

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

    // Generic Arena chat fallback
    const allBubbles = document.querySelectorAll('.message, [data-testid="message"], .chat-turn, .gradio-container .row');
    allBubbles.forEach((bubble, idx) => {
      const text = this.htmlToMarkdown(bubble as HTMLElement).trim();
      if (!text) return;

      const isUser = bubble.classList.contains('user') || bubble.getAttribute('data-role') === 'user' || idx % 2 === 0;
      turns.push({
        id: `turn_${idx}`,
        role: isUser ? 'user' : 'assistant',
        content: text,
        timestamp: Date.now(),
      });
    });

    return {
      id: `conv_${Date.now()}`,
      platform: 'lmarena',
      url: window.location.href,
      title: 'Arena Chat Session',
      timestamp: Date.now(),
      isArenaBattle: turns.some((t) => t.modelTag !== undefined),
      turns,
    };
  }

  private static extractTurnsFromContainer(container: Element, modelTag: string): MessageTurn[] {
    const turns: MessageTurn[] = [];
    const elements = container.querySelectorAll('.message, .chat-message, [data-role]');

    elements.forEach((el, idx) => {
      const isUser = el.classList.contains('user') || el.getAttribute('data-role') === 'user';
      const content = this.htmlToMarkdown(el as HTMLElement).trim();
      if (!content) return;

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

  // --- DESIGN & LIVE CODING SCRAPER (v0, Bolt, Design Arena) ---
  private static scrapeDesignPlatform(platform: PlatformId): Conversation {
    const title = document.title || `${platform.toUpperCase()} Project`;
    const turns: MessageTurn[] = [];
    const config = PLATFORMS[platform];

    const userEls = Array.from(document.querySelectorAll(config.userMessageSelector));
    const aiEls = Array.from(document.querySelectorAll(config.aiMessageSelector));

    const maxLength = Math.max(userEls.length, aiEls.length);
    for (let i = 0; i < maxLength; i++) {
      if (userEls[i]) {
        turns.push(this.packageTurn(userEls[i] as HTMLElement, 'user', i * 2, 'User'));
      }
      if (aiEls[i]) {
        const turn = this.packageTurn(aiEls[i] as HTMLElement, 'assistant', i * 2 + 1, 'AI');
        turn.artifacts = this.extractDesignArtifacts(aiEls[i] as HTMLElement);
        turns.push(turn);
      }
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

  private static extractDesignArtifacts(element: HTMLElement): DesignArtifact[] {
    const artifacts: DesignArtifact[] = [];
    const frames = element.querySelectorAll('iframe, [data-artifact-id], .preview-pane');

    frames.forEach((frame, idx) => {
      artifacts.push({
        type: 'html_preview',
        title: frame.getAttribute('title') || `Artifact ${idx + 1}`,
        rawContent: frame.getAttribute('srcdoc') || frame.outerHTML,
      });
    });

    return artifacts;
  }

  // --- STANDARD PLATFORM SCRAPER ---
  private static scrapeStandardPlatform(platform: PlatformId): Conversation {
    const config = PLATFORMS[platform];
    const turns: MessageTurn[] = [];

    const userEls = Array.from(document.querySelectorAll(config.userMessageSelector));
    const aiEls = Array.from(document.querySelectorAll(config.aiMessageSelector));

    const merged: { el: HTMLElement; role: 'user' | 'assistant' }[] = [];
    userEls.forEach((u) => merged.push({ el: u as HTMLElement, role: 'user' }));
    aiEls.forEach((a) => merged.push({ el: a as HTMLElement, role: 'assistant' }));

    merged.sort((a, b) => {
      const pos = a.el.compareDocumentPosition(b.el);
      return pos & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
    });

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

  // --- TIER 3: TRAINED CUSTOM RULE SCRAPER ---
  private static scrapeWithCustomRule(rule: CustomSiteRule): Conversation {
    const turns: MessageTurn[] = [];
    const userSel = rule.userBubbleSelector || (rule as any).userSelector || '';
    const aiSel = rule.aiBubbleSelector || (rule as any).assistantSelector || '';

    const userNodes = userSel ? Array.from(document.querySelectorAll(userSel)) : [];
    const aiNodes = aiSel ? Array.from(document.querySelectorAll(aiSel)) : [];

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

  // --- TIER 2: HEURISTIC DOM SCRAPER ---
  private static scrapeHeuristic(platform: PlatformId): Conversation {
    const turns: MessageTurn[] = [];
    const candidates = Array.from(document.querySelectorAll('div, section, article, p'));

    const bubbles = candidates.filter((el) => {
      const text = el.textContent?.trim() || '';
      const rect = el.getBoundingClientRect();
      return (
        text.length > 25 &&
        rect.width > 200 &&
        rect.height > 25 &&
        !['NAV', 'HEADER', 'FOOTER', 'SCRIPT', 'STYLE'].includes(el.tagName)
      );
    });

    bubbles.slice(0, 30).forEach((b, idx) => {
      const text = this.htmlToMarkdown(b as HTMLElement);
      if (text.length > 20) {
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
      title: document.title || 'Extracted AI Conversation',
      timestamp: Date.now(),
      turns,
    };
  }

  // --- PACKAGING & AST PARSING ---
  private static packageTurn(
    el: HTMLElement,
    role: 'user' | 'assistant',
    index: number,
    authorName: string
  ): MessageTurn {
    const thinking = this.extractThinkingTraces(el);
    const codeBlocks = this.extractCodeBlocks(el);
    const attachments = this.extractAttachments(el);
    const content = this.htmlToMarkdown(el);

    return {
      id: `turn_${index}`,
      role,
      authorName,
      content,
      thinking: thinking || undefined,
      codeBlocks: codeBlocks.length > 0 ? codeBlocks : undefined,
      attachments: attachments.length > 0 ? attachments : undefined,
      timestamp: Date.now(),
    };
  }

  private static extractThinkingTraces(el: HTMLElement): string {
    const thinkSel = '.reasoning-content, [data-testid="reasoning"], .think-block, details.thinking';
    const thinkEl = el.querySelector(thinkSel);
    if (thinkEl) {
      return thinkEl.textContent?.trim() || '';
    }
    return '';
  }

  private static extractCodeBlocks(el: HTMLElement): CodeBlock[] {
    const blocks: CodeBlock[] = [];
    const preEls = el.querySelectorAll('pre');

    preEls.forEach((pre) => {
      const codeEl = pre.querySelector('code') || pre;
      const code = codeEl.textContent || '';
      const langClass = Array.from(codeEl.classList).find((c) => c.startsWith('language-'));
      const language = langClass ? langClass.replace('language-', '') : 'text';

      const fileHeader = pre.parentElement?.querySelector('.filename, [data-filename], header')?.textContent?.trim();

      blocks.push({
        language,
        code,
        filename: fileHeader || undefined,
      });
    });

    return blocks;
  }

  private static extractAttachments(el: HTMLElement): AttachmentItem[] {
    const items: AttachmentItem[] = [];
    const imgs = el.querySelectorAll('img');

    imgs.forEach((img) => {
      const src = img.getAttribute('src');
      if (src && !src.startsWith('data:image/svg')) {
        items.push({
          type: 'image',
          mimeType: 'image/png',
          name: img.getAttribute('alt') || 'attachment.png',
          url: src,
        });
      }
    });

    return items;
  }

  // --- RICH HTML-TO-MARKDOWN AST SERIALIZER ---
  public static htmlToMarkdown(element: HTMLElement): string {
    const clone = element.cloneNode(true) as HTMLElement;

    // Strip UI noise, copy buttons, SVGs, and thinking blocks
    const unwanted = clone.querySelectorAll(
      'button, svg, script, style, .copy-button, .reasoning-content, [aria-hidden="true"]'
    );
    unwanted.forEach((n) => n.remove());

    return this.walkNode(clone).trim().replace(/\n{3,}/g, '\n\n');
  }

  private static walkNode(node: Node): string {
    if (node.nodeType === Node.TEXT_NODE) {
      return node.textContent || '';
    }

    if (node.nodeType !== Node.ELEMENT_NODE) {
      return '';
    }

    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();

    // Code blocks
    if (tag === 'pre') {
      const codeEl = el.querySelector('code') || el;
      const langClass = Array.from(codeEl.classList).find((c) => c.startsWith('language-'));
      const lang = langClass ? langClass.replace('language-', '') : '';
      return `\n${FENCE}${lang}\n${codeEl.textContent?.trim()}\n${FENCE}\n`;
    }

    if (tag === 'code') {
      return ` \`${el.textContent}\` `;
    }

    // Headers
    if (['h1', 'h2', 'h3', 'h4', 'h5', 'h6'].includes(tag)) {
      const level = '#'.repeat(parseInt(tag[1]));
      return `\n\n${level} ${this.getChildrenText(el)}\n\n`;
    }

    // Emphasis
    if (tag === 'strong' || tag === 'b') return `**${this.getChildrenText(el)}**`;
    if (tag === 'em' || tag === 'i') return `*${this.getChildrenText(el)}*`;

    // Links & Images
    if (tag === 'a') {
      const href = el.getAttribute('href');
      return href ? `[${this.getChildrenText(el)}](${href})` : this.getChildrenText(el);
    }
    if (tag === 'img') {
      const alt = el.getAttribute('alt') || 'image';
      const src = el.getAttribute('src') || '';
      return `![${alt}](${src})`;
    }

    // Lists
    if (tag === 'ul') return `\n${this.getChildrenText(el)}\n`;
    if (tag === 'ol') return `\n${this.getChildrenText(el)}\n`;
    if (tag === 'li') return `\n- ${this.getChildrenText(el)}`;

    // Blockquote
    if (tag === 'blockquote') return `\n> ${this.getChildrenText(el)}\n`;

    // Paragraphs / Divs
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