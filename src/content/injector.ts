import { detectPlatform, PLATFORMS } from '../core/platforms';
import { CCMFSchema, PlatformId } from '../types';

export interface InjectionPayload {
  pinnedNotes: string[];
  openingPrompt: string;
  formattedContext: string;
  ccmf?: CCMFSchema;
  autoSubmit: boolean;
}

export class ContextInjector {
  private hostname: string;

  constructor() {
    this.hostname = window.location.hostname;
  }

  /**
   * Main injection sequence with retry / polling for dynamic SPAs
   */
  public async inject(payload: InjectionPayload): Promise<boolean> {
    const platform = detectPlatform(this.hostname);
    console.log(`[OmniContext] Starting injection into ${platform.name}...`);

    // Wait for the input element to mount in the DOM
    const inputEl = await this.waitForElement(platform.inputSelectors, 12000);
    if (!inputEl) {
      console.error('[OmniContext] Could not find chat input element.');
      return false;
    }

    const fullPromptText = this.buildPromptString(payload);

    // If context is huge and platform has file upload, use synthetic file drop
    if (fullPromptText.length > platform.maxDirectPasteChars && platform.fileInputSelectors.length > 0) {
      console.log('[OmniContext] Context exceeds character limit. Attaching as file...');
      await this.attachSyntheticFile(payload.formattedContext, 'context_memory.md', platform.fileInputSelectors);
      // Inject only notes and opening directive into the text box
      const shortPrompt = this.buildShortPromptString(payload);
      await this.insertTextIntoElement(inputEl, shortPrompt);
    } else {
      // Inject full text directly
      await this.insertTextIntoElement(inputEl, fullPromptText);
    }

    // Auto-submit if enabled
    if (payload.autoSubmit) {
      setTimeout(() => {
        this.clickSubmitButton(platform.submitButtonSelectors, inputEl);
      }, 600);
    }

    return true;
  }

  /**
   * Universal text insertion handling React state, ProseMirror & standard inputs
   */
  private async insertTextIntoElement(element: HTMLElement, text: string): Promise<void> {
    element.focus();

    if (element instanceof HTMLTextAreaElement || element instanceof HTMLInputElement) {
      // Bypass React synthetic event value tracker
      const nativeSetter = Object.getOwnPropertyDescriptor(
        window.HTMLTextAreaElement.prototype,
        'value'
      )?.set;

      if (nativeSetter) {
        nativeSetter.call(element, text);
      } else {
        element.value = text;
      }

      // Dispatch standard input events
      element.dispatchEvent(new Event('input', { bubbles: true }));
      element.dispatchEvent(new Event('change', { bubbles: true }));
    } else if (element.isContentEditable) {
      // For Claude ProseMirror & Gemini Rich Text Editors
      element.focus();
      const success = document.execCommand('insertText', false, text);
      if (!success) {
        // Fallback for strict Lexical / Draft.js editors
        const dt = new DataTransfer();
        dt.setData('text/plain', text);
        const pasteEvent = new ClipboardEvent('paste', {
          bubbles: true,
          cancelable: true,
          clipboardData: dt
        });
        element.dispatchEvent(pasteEvent);
      }
      element.dispatchEvent(new Event('input', { bubbles: true }));
    }
  }

  /**
   * Creates an in-memory File and injects it into hidden file inputs
   */
  private async attachSyntheticFile(content: string, filename: string, selectors: string[]): Promise<boolean> {
    const file = new File([content], filename, { type: 'text/markdown' });
    const fileInput = document.querySelector(selectors.join(',')) as HTMLInputElement;

    if (fileInput) {
      const dt = new DataTransfer();
      dt.items.add(file);
      fileInput.files = dt.files;
      fileInput.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    }

    return false;
  }

  private clickSubmitButton(selectors: string[], inputEl: HTMLElement): void {
    for (const sel of selectors) {
      const btn = document.querySelector(sel) as HTMLElement;
      if (btn && !btn.hasAttribute('disabled') && btn.getAttribute('aria-disabled') !== 'true') {
        btn.click();
        return;
      }
    }
    // Fallback: send Enter key
    inputEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true }));
  }

  private buildPromptString(payload: InjectionPayload): string {
    let out = '';
    if (payload.pinnedNotes.length > 0) {
      out += `[SYSTEM RULES & MEMORY]:\n${payload.pinnedNotes.map(n => `• ${n}`).join('\n')}\n\n`;
    }
    out += `[PREVIOUS CONVERSATION CONTEXT]:\n${payload.formattedContext}\n\n`;
    out += `[CONTINUATION TASK]:\n${payload.openingPrompt || 'Please continue where we left off.'}`;
    return out;
  }

  private buildShortPromptString(payload: InjectionPayload): string {
    let out = '';
    if (payload.pinnedNotes.length > 0) {
      out += `[SYSTEM RULES & MEMORY]:\n${payload.pinnedNotes.map(n => `• ${n}`).join('\n')}\n\n`;
    }
    out += `I have attached my previous conversation context in 'context_memory.md'.\n\n`;
    out += `[TASK]: ${payload.openingPrompt || 'Please review the attached memory and continue where we left off.'}`;
    return out;
  }

  private waitForElement(selectors: string[], timeoutMs = 8000): Promise<HTMLElement | null> {
    return new Promise(resolve => {
      const selectorStr = selectors.join(',');
      const existing = document.querySelector(selectorStr) as HTMLElement;
      if (existing) return resolve(existing);

      const observer = new MutationObserver(() => {
        const el = document.querySelector(selectorStr) as HTMLElement;
        if (el) {
          observer.disconnect();
          resolve(el);
        }
      });

      observer.observe(document.body, { childList: true, subtree: true });

      setTimeout(() => {
        observer.disconnect();
        resolve(document.querySelector(selectorStr) as HTMLElement);
      }, timeoutMs);
    });
  }
}