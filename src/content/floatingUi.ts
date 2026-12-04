export class FloatingUi {
  private static rootId = 'omnicontext-floating-root';

  public static mount(): void {
    if (document.getElementById(this.rootId)) return;

    const host = document.createElement('div');
    host.id = this.rootId;
    host.style.cssText = `
      position: fixed;
      bottom: 20px;
      right: 20px;
      z-index: 2147483646;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    `;

    const shadow = host.attachShadow({ mode: 'open' });
    const pill = document.createElement('div');
    pill.innerHTML = `
      <style>
        .omni-pill {
          display: flex;
          align-items: center;
          gap: 8px;
          background: #0f172a;
          color: #f8fafc;
          padding: 6px 14px;
          border-radius: 9999px;
          box-shadow: 0 4px 18px rgba(0,0,0,0.45);
          border: 1px solid rgba(255,255,255,0.12);
          font-size: 13px;
          font-weight: 500;
          cursor: pointer;
          user-select: none;
          transition: transform 0.15s ease, border-color 0.15s ease;
        }
        .omni-pill:hover {
          transform: translateY(-2px);
          border-color: #38bdf8;
        }
        .omni-logo {
          font-size: 14px;
        }
        .omni-btn {
          background: rgba(255,255,255,0.08);
          border: none;
          color: #f8fafc;
          padding: 3px 8px;
          border-radius: 6px;
          cursor: pointer;
          font-size: 11px;
          font-weight: 600;
        }
        .omni-btn:hover {
          background: #38bdf8;
          color: #0f172a;
        }
        .toast {
          position: fixed;
          bottom: 70px;
          right: 20px;
          background: #0284c7;
          color: white;
          padding: 8px 16px;
          border-radius: 8px;
          font-size: 12px;
          font-weight: 600;
          opacity: 0;
          transition: opacity 0.2s ease;
          pointer-events: none;
        }
        .toast.show {
          opacity: 1;
        }
      </style>
      <div class="omni-pill">
        <span class="omni-logo">⚡</span>
        <span>OmniContext</span>
        <button id="btn-quick-md" class="omni-btn" title="Copy to Markdown (Ctrl+Shift+E)">Quick MD</button>
        <button id="btn-open-panel" class="omni-btn">Omni Panel →</button>
      </div>
      <div id="omni-toast" class="toast"></div>
    `;

    shadow.appendChild(pill);
    document.body.appendChild(host);

    shadow.getElementById('btn-open-panel')?.addEventListener('click', () => {
      try {
        if (typeof chrome !== 'undefined' && chrome.runtime?.id) {
          chrome.runtime.sendMessage({ type: 'OPEN_SIDEPANEL' }).catch(() => {});
        }
      } catch {
        // Safe catch for extension reload
      }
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
  }

  public static showToast(msg: string): void {
    const host = document.getElementById(this.rootId);
    if (!host || !host.shadowRoot) return;
    const toast = host.shadowRoot.getElementById('omni-toast');
    if (!toast) return;

    toast.textContent = msg;
    toast.classList.add('show');
    setTimeout(() => toast.classList.remove('show'), 2500);
  }

  public static destroy(): void {
    const host = document.getElementById(this.rootId);
    if (host) host.remove();
  }
}