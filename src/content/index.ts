import { ContextInjector } from './injector';
import { UniversalScraper } from './scraper';
import { FloatingUi } from './floatingUi';
import { ChatExporter } from '../core/exporter';

// --- INVALIDATION SHIELD ---
// Silences any harmless extension reload warnings from Chrome
window.addEventListener('error', (event) => {
  if (event.message && event.message.includes('Extension context invalidated')) {
    event.preventDefault();
    cleanupOrphanedContentScript();
  }
});

window.addEventListener('unhandledrejection', (event) => {
  if (event.reason && String(event.reason).includes('Extension context invalidated')) {
    event.preventDefault();
    cleanupOrphanedContentScript();
  }
});

function isExtensionValid(): boolean {
  try {
    return typeof chrome !== 'undefined' && !!chrome.runtime && !!chrome.runtime.id;
  } catch {
    return false;
  }
}

function cleanupOrphanedContentScript(): void {
  try {
    FloatingUi.destroy();
  } catch {
    // Ignore cleanup errors
  }
}

// 1. Mount Floating Pill Overlay (Bottom-Right)
try {
  if (isExtensionValid()) {
    FloatingUi.mount();
  }
} catch {
  // Silent catch
}

// 2. Global Shortcut: Ctrl+Shift+E (Cmd+Shift+E) for 1-Click Quick Scrape & Copy
window.addEventListener('keydown', async (e: KeyboardEvent) => {
  if (!isExtensionValid()) {
    cleanupOrphanedContentScript();
    return;
  }

  if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.code === 'KeyE') {
    e.preventDefault();
    try {
      const conv = await UniversalScraper.scrape();
      const md = ChatExporter.exportMarkdown(conv, {
        includeFrontmatter: true,
        includeThinking: true,
        shouldRedact: true,
      });
      await navigator.clipboard.writeText(md);

      FloatingUi.showToast('Copied full conversation to Markdown! ⚡');
    } catch {
      // Ignored
    }
  }
});

// 3. Message Dispatcher for Side Panel & Background Worker
if (isExtensionValid()) {
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (!isExtensionValid()) {
      cleanupOrphanedContentScript();
      return;
    }

    if (message.type === 'SCRAPE_CHAT') {
      UniversalScraper.scrape()
        .then((data) => sendResponse({ success: true, data }))
        .catch((err) => sendResponse({ success: false, error: err.message }));
      return true; // Keep channel open for async response
    }

    if (message.type === 'INJECT_CONTEXT') {
      ContextInjector.inject(message.payload)
        .then((result) => sendResponse(result))
        .catch((err) => sendResponse({ success: false, error: err.message }));
      return true;
    }

    if (message.type === 'START_VISUAL_PICKER') {
      startVisualTrainingMode();
      sendResponse({ success: true });
      return true;
    }
  });
}

// 4. Auto-Injection Check on Page Navigation
async function checkPendingInjection(): Promise<void> {
  if (!isExtensionValid()) return;

  try {
    const session = await chrome.storage.session.get('pending_injection');
    if (session && session.pending_injection) {
      await ContextInjector.inject(session.pending_injection);
      await chrome.storage.session.remove('pending_injection');
      FloatingUi.showToast('OmniContext: Context seamlessly injected! 🚀');
    }
  } catch {
    // Ignore context invalidation
  }
}

if (document.readyState === 'complete') {
  checkPendingInjection();
} else {
  window.addEventListener('load', checkPendingInjection);
}

// 5. Tier 3: 2-Click Interactive Visual Site Trainer
function startVisualTrainingMode(): void {
  let userBubbleSelector = '';
  let aiBubbleSelector = '';
  let step: 'user' | 'ai' = 'user';

  const overlay = document.createElement('div');
  overlay.id = 'omnicontext-trainer-banner';
  overlay.style.cssText = `
    position: fixed; top: 16px; left: 50%; transform: translateX(-50%);
    background: #0f172a; color: #f8fafc; padding: 12px 24px;
    border-radius: 9999px; font-family: sans-serif; font-size: 14px; font-weight: 600;
    box-shadow: 0 10px 25px -5px rgba(0,0,0,0.5); z-index: 2147483647;
    border: 1px solid #38bdf8; display: flex; align-items: center; gap: 12px;
  `;
  overlay.innerHTML = `<span>🎯 Step 1: Click any <strong>User Message Bubble</strong> (ESC to cancel)</span>`;
  document.body.appendChild(overlay);

  const prevOutline = new Map<HTMLElement, string>();

  const onMouseOver = (e: MouseEvent) => {
    const target = e.target as HTMLElement;
    if (target.id === 'omnicontext-trainer-banner') return;
    prevOutline.set(target, target.style.outline);
    target.style.outline = '2px dashed #38bdf8';
  };

  const onMouseOut = (e: MouseEvent) => {
    const target = e.target as HTMLElement;
    if (prevOutline.has(target)) {
      target.style.outline = prevOutline.get(target) || '';
      prevOutline.delete(target);
    }
  };

  const onClick = async (e: MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    const target = e.target as HTMLElement;
    const computedSel = computeGeneralizedSelector(target);

    if (step === 'user') {
      userBubbleSelector = computedSel;
      step = 'ai';
      overlay.innerHTML = `<span>🎯 Step 2: Click any <strong>AI Response Bubble</strong></span>`;
    } else {
      aiBubbleSelector = computedSel;
      cleanup();

      if (isExtensionValid()) {
        const rule = {
          hostname: window.location.hostname,
          userBubbleSelector,
          aiBubbleSelector,
          timestamp: Date.now(),
        };

        try {
          await chrome.storage.local.set({ [`rule_${window.location.hostname}`]: rule });
          FloatingUi.showToast(`Custom Rule Saved for ${window.location.hostname}! 🎉`);
        } catch {
          // Ignored
        }
      }
    }
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') cleanup();
  };

  const cleanup = () => {
    document.removeEventListener('mouseover', onMouseOver, true);
    document.removeEventListener('mouseout', onMouseOut, true);
    document.removeEventListener('click', onClick, true);
    document.removeEventListener('keydown', onKeyDown, true);
    overlay.remove();
  };

  document.addEventListener('mouseover', onMouseOver, true);
  document.addEventListener('mouseout', onMouseOut, true);
  document.addEventListener('click', onClick, true);
  document.addEventListener('keydown', onKeyDown, true);
}

function computeGeneralizedSelector(el: HTMLElement): string {
  if (el.id) return `#${el.id}`;

  const classes = Array.from(el.classList).filter(
    (c) => !c.includes('hover') && !c.includes('focus') && !c.startsWith('omnicontext')
  );

  if (classes.length > 0) {
    return `.${classes.slice(0, 2).join('.')}`;
  }

  return el.tagName.toLowerCase();
}