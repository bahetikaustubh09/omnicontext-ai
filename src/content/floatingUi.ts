export class FloatingUi {
  private static rootId = 'omnicontext-floating-root';

  public static mount(): void {
    const doMount = () => {
      if (!document.body || document.getElementById(this.rootId)) return;

      const host = document.createElement('div');
      host.id = this.rootId;
      host.style.cssText = `
        position: fixed !important;
        bottom: 24px !important;
        right: 24px !important;
        z-index: 2147483647 !important;
        display: block !important;
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif !important;
      `;

      const shadow = host.attachShadow({ mode: 'open' });
      const pill = document.createElement('div');
      pill.innerHTML = `
        <style>
          .omni-pill {
            display: inline-flex;
            align-items: center;
            gap: 10px;
            background: #0f172a;
            color: #f8fafc;
            padding: 8px 16px;
            border-radius: 9999px;
            box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.6), 0 0 0 1px rgba(56, 189, 248, 0.3);
            font-size: 13px;
            font-weight: 600;
            user-select: none;
            transition: all 0.2s ease;
          }
          .omni-pill:hover {
            transform: translateY(-2px);
            box-shadow: 0 14px 28px -4px rgba(0, 0, 0, 0.7), 0 0 0 1px #38bdf8;
          }
          .omni-logo { font-size: 15px; }
          .omni-btn {
            background: rgba(255, 255, 255, 0.12);
            border: 1px solid rgba(255, 255, 255, 0.15);
            color: #f8fafc;
            padding: 4px 10px;
            border-radius: 6px;
            cursor: pointer;
            font-size: 11px;
            font-weight: 600;
            transition: all 0.15s ease;
          }
          .omni-btn:hover {
            background: #38bdf8;
            color: #0f172a;
            border-color: #38bdf8;
          }
          .toast {
            position: fixed;
            bottom: 80px;
            right: 24px;
            background: #0284c7;
            color: white;
            padding: 10px 18px;
            border-radius: 8px;
            font-size: 13px;
            font-weight: 600;
            opacity: 0;
            transition: opacity 0.2s ease;
            pointer-events: none;
            box-shadow: 0 10px 20px rgba(0,0,0,0.4);
          }
          .toast.show { opacity: 1; }
        </style>
        <div class="omni-pill">
          <span class="omni-logo">⚡</span>
          <span>OmniContext</span>
          <button id="btn-quick-md" class="omni-btn" title="Copy to Markdown (Ctrl+Shift+E)">Quick MD</button>
          <button id="btn-open-panel" class="omni-btn" title="Open Sidepanel">Omni Panel →</button>
        </div>
        <div id="omni-toast" class="toast"></div>
      `;

      shadow.appendChild(pill);
      document.body.appendChild(host);

      // Try opening side panel or show direct prompt
      shadow.getElementById('btn-open-panel')?.addEventListener('click', () => {
        try {
          chrome.runtime.sendMessage({ type: 'OPEN_SIDEPANEL' }).catch(() => {});
        } catch {}
        FloatingUi.showToast('Click ⚡ in Chrome toolbar (top right) to view Side Panel!');
      });

      shadow.getElementById('btn-quick-md')?.addEventListener('click', () => {
        window.dispatchEvent(
          new KeyboardEvent('keydown', {
            key: 'E',
            code: 'KeyE',
            ctrlKey: true,
            shiftKey: true,
            bubbles: true,
          })
        );
      });
    };

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', doMount);
    } else {
      doMount();
    }
    setTimeout(doMount, 1000);
  }

  public static showToast(msg: string): void {
    const host = document.getElementById(this.rootId);
    if (!host || !host.shadowRoot) return;
    const toast = host.shadowRoot.getElementById('omni-toast');
    if (!toast) return;

    toast.textContent = msg;
    toast.classList.add('show');
    setTimeout(() => toast.classList.remove('show'), 3000);
  }

  public static destroy(): void {
    const host = document.getElementById(this.rootId);
    if (host) host.remove();
  }
}