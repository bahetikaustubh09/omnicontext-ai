import {
  Conversation,
  MessageTurn,
  DesignArtifact,
  CodeBlock,
  AttachmentItem,
  CustomSiteRule
} from '../types';
import { detectPlatform } from '../core/platforms';

export class UniversalScraper {
  private url: string;
  private hostname: string;

  constructor() {
    this.url = window.location.href;
    this.hostname = window.location.hostname;
  }

  public async scrape(): Promise<Conversation> {
    const platform = detectPlatform(this.hostname);
    let turns: MessageTurn[] = [];
    let artifacts: DesignArtifact[] = [];
    let isArena = false;
    let modelAName: string | undefined;
    let modelBName: string | undefined;

    // 1. Check if user trained a custom visual rule for this domain first
    const savedRule = await this.getSavedRuleForSite(this.hostname);
    if (savedRule) {
      turns = this.scrapeWithCustomRule(savedRule);
    } else if (platform.id === 'lmarena') {
      const arenaResult = this.scrapeLmsysArena();
      turns = arenaResult.turns;
      isArena = arenaResult.isBattle;
      modelAName = arenaResult.modelA;
      modelBName = arenaResult.modelB;
    } else if (platform.id === 'design_arena' || platform.id === 'v0' || platform.id === 'bolt') {
      const designResult = this.scrapeDesignPlatform(platform.id);
      turns = designResult.turns;
      artifacts = designResult.artifacts;
    } else if (platform.id === 'claude') {
      turns = this.scrapeClaude();
    } else if (platform.id === 'chatgpt') {
      turns = this.scrapeChatGPT();
    } else if (platform.id === 'deepseek') {
      turns = this.scrapeDeepSeek();
    } else if (platform.id === 'gemini') {
      turns = this.scrapeGemini();
    } else if (platform.id === 'perplexity') {
      turns = this.scrapePerplexity();
    } else {
      turns = this.scrapeHeuristicFallback();
    }

    const fullText = turns.map(t => t.content + (t.thinking || '')).join(' ');
    const estimatedTokens = Math.ceil(fullText.length / 4);

    return {
      id: `conv_${Date.now()}`,
      title: this.extractCleanTitle(),
      url: this.url,
      platform: platform.id,
      platformName: platform.name,
      isArenaBattle: isArena,
      modelAName,
      modelBName,
      turns,
      artifacts,
      createdAt: Date.now(),
      estimatedTokens
    };
  }

  private extractCleanTitle(): string {
    const raw = document.title || 'AI Conversation';
    return raw
      .replace(/\s*[-|–]\s*(ChatGPT|Claude|Gemini|DeepSeek|Perplexity|Grok|LMSYS).*$/i, '')
      .trim() || raw;
  }

  // ==========================================
  // INTERACTIVE 2-CLICK VISUAL SITE TRAINER
  // ==========================================
  public startVisualPicker(onComplete: (rule: CustomSiteRule) => void): void {
    let step: 'user' | 'assistant' = 'user';
    let userSelector = '';

    const banner = document.createElement('div');
    banner.style.cssText = `
      position: fixed; top: 16px; left: 50%; transform: translateX(-50%);
      z-index: 2147483647; background: #0f172a; color: #f8fafc;
      border: 2px solid #38bdf8; border-radius: 999px; padding: 10px 20px;
      font-family: system-ui, sans-serif; font-size: 13px; font-weight: 700;
      box-shadow: 0 10px 30px rgba(0,0,0,0.6); pointer-events: none;
    `;
    banner.textContent = '🎯 Step 1/2: Click on any USER message bubble on the page (ESC to cancel)';
    document.body.appendChild(banner);

    let lastHovered: HTMLElement | null = null;

    const onMouseOver = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target || target === banner) return;
      if (lastHovered) lastHovered.style.outline = '';
      lastHovered = target;
      lastHovered.style.outline = step === 'user' ? '2px solid #38bdf8' : '2px solid #10b981';
    };

    const onClick = (e: MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const target = e.target as HTMLElement;
      if (!target) return;

      const selector = this.computeGeneralSelector(target);

      if (step === 'user') {
        userSelector = selector;
        step = 'assistant';
        banner.style.borderColor = '#10b981';
        banner.textContent = '🤖 Step 2/2: Now click on any AI RESPONSE bubble on the page';
      } else {
        cleanup();
        const rule: CustomSiteRule = {
          hostname: this.hostname,
          userSelector,
          assistantSelector: selector,
          createdAt: Date.now()
        };
        chrome.storage.local.set({ [`rule_${this.hostname}`]: rule }, () => {
          onComplete(rule);
        });
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') cleanup();
    };

    const cleanup = () => {
      if (lastHovered) lastHovered.style.outline = '';
      banner.remove();
      document.removeEventListener('mouseover', onMouseOver, true);
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('keydown', onKeyDown, true);
    };

    document.addEventListener('mouseover', onMouseOver, true);
    document.addEventListener('click', onClick, true);
    document.addEventListener('keydown', onKeyDown, true);
  }

  private computeGeneralSelector(el: HTMLElement): string {
    let curr: HTMLElement | null = el;
    // Climb up slightly if user clicked a <p> or <span> inside a message bubble
    while (curr && ['SPAN', 'P', 'CODE', 'STRONG', 'EM'].includes(curr.tagName) && curr.parentElement) {
      curr = curr.parentElement;
    }
    const target = curr || el;
    const tag = target.tagName.toLowerCase();
    const roleAttr = target.getAttribute('data-message-author-role');
    if (roleAttr) return `[data-message-author-role="${roleAttr}"]`;

    const validClasses = Array.from(target.classList).filter(
      c => !c.includes(':') && !c.startsWith('hover') && c.length > 2
    );
    if (validClasses.length > 0) {
      return `${tag}.${validClasses.slice(0, 2).join('.')}`;
    }
    return tag;
  }

  // ==========================================
  // LMSYS ARENA ADAPTER (Side-by-Side Battles)
  // ==========================================
  private scrapeLmsysArena() {
    const turns: MessageTurn[] = [];
    const chatWrappers = document.querySelectorAll('.chat-wrap, .chatbot, [data-testid="chatbot"]');
    const isBattle = chatWrappers.length >= 2;

    const labels = document.querySelectorAll('.model-name, .label-content, h3');
    let modelA = 'Model A';
    let modelB = 'Model B';
    labels.forEach(l => {
      const txt = (l as HTMLElement).innerText || '';
      if (txt.includes('Model A:') || txt.includes('Model A (')) modelA = txt.trim();
      if (txt.includes('Model B:') || txt.includes('Model B (')) modelB = txt.trim();
    });

    if (isBattle) {
      this.extractArenaColumn(chatWrappers[0], 'model_a', modelA, turns);
      this.extractArenaColumn(chatWrappers[1], 'model_b', modelB, turns);
    } else {
      const singleContainer = chatWrappers[0] || document.body;
      const bubbles = singleContainer.querySelectorAll('.message, .user, .bot, [data-testid="bot"], [data-testid="user"]');
      bubbles.forEach((b, idx) => {
        const isUser = b.classList.contains('user') || b.getAttribute('data-testid') === 'user';
        turns.push(this.packageTurn(b as HTMLElement, isUser ? 'user' : 'assistant', idx, isUser ? 'User' : 'Arena Model'));
      });
    }

    return { turns, isBattle, modelA, modelB };
  }

  private extractArenaColumn(columnEl: Element, role: 'model_a' | 'model_b', label: string, outTurns: MessageTurn[]) {
    const messages = columnEl.querySelectorAll('.message, [data-testid="bot"], [data-testid="user"]');
    messages.forEach(m => {
      const isUser = m.classList.contains('user') || m.getAttribute('data-testid') === 'user';
      outTurns.push(
        this.packageTurn(m as HTMLElement, isUser ? 'user' : role, outTurns.length, isUser ? 'User' : label)
      );
    });
  }

  // ==========================================
  // DESIGN ARENA / V0 / BOLT ADAPTER
  // ==========================================
  private scrapeDesignPlatform(platformId: string) {
    const turns = this.scrapeHeuristicFallback();
    const artifacts: DesignArtifact[] = [];

    const codeElements = document.querySelectorAll('pre code, .monaco-editor, [data-component-name]');
    codeElements.forEach((codeEl, i) => {
      const code = (codeEl as HTMLElement).innerText || '';
      if (code.length > 50) {
        artifacts.push({
          id: `art_${i}`,
          title: `Generated Component ${i + 1}`,
          type: 'code',
          content: code,
          language: 'tsx'
        });
      }
    });

    const iframes = document.querySelectorAll('iframe[src*="preview"], iframe[title*="preview"]');
    iframes.forEach((_, i) => {
      artifacts.push({
        id: `preview_${i}`,
        title: `Live UI Preview ${i + 1}`,
        type: 'html_preview',
        content: `<!-- Live UI Preview from ${platformId} -->`
      });
    });

    return { turns, artifacts };
  }

  private scrapeDeepSeek(): MessageTurn[] {
    const turns: MessageTurn[] = [];
    const elements = document.querySelectorAll('.ds-message, [class*="messageWrapper"]');

    elements.forEach((el, idx) => {
      const htmlEl = el as HTMLElement;
      const isUser = htmlEl.querySelector('.ds-user-avatar') !== null || htmlEl.innerText.startsWith('User:');
      let thinking: string | undefined;
      const thinkEl = htmlEl.querySelector('.ds-think, [class*="thinking"]');
      if (thinkEl) thinking = (thinkEl as HTMLElement).innerText?.trim();

      const turn = this.packageTurn(htmlEl, isUser ? 'user' : 'assistant', idx, isUser ? 'User' : 'DeepSeek R1');
      if (thinking) turn.thinking = thinking;
      turns.push(turn);
    });

    return turns.length > 0 ? turns : this.scrapeHeuristicFallback();
  }

  private scrapeClaude(): MessageTurn[] {
    const turns: MessageTurn[] = [];
    const nodes = document.querySelectorAll('div[data-is-streaming="false"], .font-claude-message, .font-user-message');

    nodes.forEach((node, idx) => {
      const htmlEl = node as HTMLElement;
      const isUser = htmlEl.classList.contains('font-user-message') || htmlEl.getAttribute('data-testid') === 'user-message';
      let thinking: string | undefined;
      const thoughtBlock = htmlEl.querySelector('[data-testid="thought"], .thought-block');
      if (thoughtBlock) thinking = (thoughtBlock as HTMLElement).innerText?.trim();

      const turn = this.packageTurn(htmlEl, isUser ? 'user' : 'assistant', idx, isUser ? 'User' : 'Claude');
      if (thinking) turn.thinking = thinking;
      turns.push(turn);
    });

    return turns.length > 0 ? turns : this.scrapeHeuristicFallback();
  }

  private scrapeChatGPT(): MessageTurn[] {
    const turns: MessageTurn[] = [];
    const rows = document.querySelectorAll('[data-message-author-role]');

    rows.forEach((row, idx) => {
      const roleAttr = row.getAttribute('data-message-author-role');
      const isUser = roleAttr === 'user';
      turns.push(this.packageTurn(row as HTMLElement, isUser ? 'user' : 'assistant', idx, isUser ? 'User' : 'ChatGPT'));
    });

    return turns.length > 0 ? turns : this.scrapeHeuristicFallback();
  }

  private scrapeGemini(): MessageTurn[] {
    const turns: MessageTurn[] = [];
    const bubbles = document.querySelectorAll('user-query, model-response, .query-content, .response-content');

    bubbles.forEach((b, idx) => {
      const tag = b.tagName.toLowerCase();
      const isUser = tag === 'user-query' || b.classList.contains('query-content');
      turns.push(this.packageTurn(b as HTMLElement, isUser ? 'user' : 'assistant', idx, isUser ? 'User' : 'Gemini'));
    });

    return turns.length > 0 ? turns : this.scrapeHeuristicFallback();
  }

  private scrapePerplexity(): MessageTurn[] {
    const turns: MessageTurn[] = [];
    const queries = document.querySelectorAll('div[class*="queryWrapper"], div[class*="answerWrapper"]');

    queries.forEach((q, idx) => {
      const isUser = q.className.includes('query');
      turns.push(this.packageTurn(q as HTMLElement, isUser ? 'user' : 'assistant', idx, isUser ? 'User' : 'Perplexity'));
    });

    return turns.length > 0 ? turns : this.scrapeHeuristicFallback();
  }

  private scrapeHeuristicFallback(): MessageTurn[] {
    const turns: MessageTurn[] = [];
    const candidates = Array.from(document.querySelectorAll('article, [role="listitem"], .message, .chat-message, div')).filter(el => {
      const text = (el as HTMLElement).innerText || '';
      return text.length > 25 && text.length < 25000 && el.children.length > 0 && el.children.length < 35;
    });

    let detectedIndex = 0;
    for (const el of candidates) {
      if (el === document.body || el.clientWidth < 180) continue;
      const rect = el.getBoundingClientRect();
      const text = (el as HTMLElement).innerText?.trim() || '';
      const isRightAligned = (rect.left + rect.width / 2) > (window.innerWidth / 2 + 40);
      const role = isRightAligned ? 'user' : 'assistant';

      if (text.length > 10 && !this.isDuplicateTurn(turns, text)) {
        turns.push(this.packageTurn(el as HTMLElement, role, detectedIndex++, role === 'user' ? 'User' : 'AI Assistant'));
      }
    }
    return turns;
  }

  private scrapeWithCustomRule(rule: CustomSiteRule): MessageTurn[] {
    const turns: MessageTurn[] = [];
    const userNodes = document.querySelectorAll(rule.userSelector);
    const aiNodes = document.querySelectorAll(rule.assistantSelector);

    const merged: Array<{ el: HTMLElement; role: 'user' | 'assistant' }> = [];
    userNodes.forEach(u => merged.push({ el: u as HTMLElement, role: 'user' }));
    aiNodes.forEach(a => merged.push({ el: a as HTMLElement, role: 'assistant' }));

    merged.sort((a, b) => (a.el.compareDocumentPosition(b.el) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
    merged.forEach((item, idx) => {
      turns.push(this.packageTurn(item.el, item.role, idx, item.role === 'user' ? 'User' : 'Custom AI'));
    });
    return turns;
  }

  // ==========================================
  // RICH HTML-TO-MARKDOWN AST SERIALIZER
  // ==========================================
  private htmlToMarkdown(root: HTMLElement): string {
    const clone = root.cloneNode(true) as HTMLElement;
    // Remove UI noise buttons inside message bubbles
    clone.querySelectorAll('button, svg, [role="toolbar"], .sr-only').forEach(n => n.remove());

    const walk = (node: Node): string => {
      if (node.nodeType === Node.TEXT_NODE) {
        return node.textContent || '';
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return '';

      const el = node as HTMLElement;
      const tag = el.tagName.toLowerCase();
      const childrenMd = Array.from(el.childNodes).map(walk).join('');

      switch (tag) {
        case 'h1': return `\n# ${childrenMd.trim()}\n\n`;
        case 'h2': return `\n## ${childrenMd.trim()}\n\n`;
        case 'h3': return `\n### ${childrenMd.trim()}\n\n`;
        case 'h4': return `\n#### ${childrenMd.trim()}\n\n`;
        case 'strong':
        case 'b': return `**${childrenMd.trim()}**`;
        case 'em':
        case 'i': return `*${childrenMd.trim()}*`;
        case 'code': {
          if (el.parentElement?.tagName.toLowerCase() === 'pre') return childrenMd;
          return `\`${childrenMd.trim()}\``;
        }
        case 'pre': {
          const codeEl = el.querySelector('code') || el;
          const langClass = Array.from(codeEl.classList).find(c => c.startsWith('language-') || c.startsWith('lang-'));
          const lang = langClass ? langClass.replace(/^lang(uage)?-/, '') : '';
          const rawCode = (codeEl as HTMLElement).innerText || childrenMd;
          return `\n\`\`\`${lang}\n${rawCode.trim()}\n\`\`\`\n\n`;
        }
        case 'li': return `- ${childrenMd.trim()}\n`;
        case 'ul':
        case 'ol': return `\n${childrenMd}\n`;
        case 'blockquote': return `\n> ${childrenMd.trim().replace(/\n/g, '\n> ')}\n\n`;
        case 'a': {
          const href = el.getAttribute('href');
          return href ? `[${childrenMd.trim()}](${href})` : childrenMd;
        }
        case 'p':
        case 'div': return `${childrenMd}\n\n`;
        case 'br': return '\n';
        default: return childrenMd;
      }
    };

    return walk(clone).replace(/\n{3,}/g, '\n\n').trim();
  }

  private packageTurn(
    el: HTMLElement,
    role: MessageTurn['role'],
    index: number,
    modelLabel: string
  ): MessageTurn {
    const codeBlocks: CodeBlock[] = [];
    const attachments: AttachmentItem[] = [];

    const pres = el.querySelectorAll('pre');
    pres.forEach(pre => {
      const codeEl = pre.querySelector('code') || pre;
      const code = (codeEl as HTMLElement).innerText || '';
      const langClass = Array.from(codeEl.classList).find(c => c.startsWith('language-') || c.startsWith('lang-'));
      const language = langClass ? langClass.replace(/^lang(uage)?-/, '') : 'typescript';
      codeBlocks.push({ language, code });
    });

    const imgs = el.querySelectorAll('img');
    imgs.forEach(img => {
      const src = img.src;
      if (src && !src.includes('avatar') && !src.includes('profile') && !src.startsWith('data:image/svg')) {
        attachments.push({
          type: 'image',
          url: src,
          name: `img_${attachments.length + 1}.png`
        });
      }
    });

    const markdownContent = this.htmlToMarkdown(el) || el.innerText.trim();

    return {
      id: `turn_${index}_${Date.now()}`,
      index,
      role,
      modelLabel,
      content: markdownContent,
      codeBlocks,
      attachments,
      selected: true,
      timestamp: Date.now()
    };
  }

  private isDuplicateTurn(turns: MessageTurn[], text: string): boolean {
    return turns.some(t => t.content === text || (t.content.length > 50 && text.includes(t.content)));
  }

  private async getSavedRuleForSite(hostname: string): Promise<CustomSiteRule | null> {
    return new Promise(resolve => {
      chrome.storage.local.get(`rule_${hostname}`, result => {
        resolve(result[`rule_${hostname}`] || null);
      });
    });
  }
}