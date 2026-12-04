export class FloatingUi {
  private container: HTMLDivElement | null = null;
  private shadow: ShadowRoot | null = null;

  public mount(onExportMd: () => void, onOpenSidePanel: () => void): void {
    if (document.getElementById('omnicontext-floating-root')) return;

    this.container = document.createElement('div');
    this.container.id = 'omnicontext-floating-root';
    this.shadow = this.container.attachShadow({ mode: 'open' });

    const style = document.createElement('style');
    style.textContent = `
      .omni-hud {
        position: fixed;
        bottom: 24px;
        right: 24px;
        z-index: 2147483647;
        display: flex;
        align-items: center;
        gap: 8px;
        background: #0f172a;
        color: #f8fafc;
        border: 1px solid #334155;
        border-radius: 9999px;
        padding: 6px 12px;
        box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.5), 0 8px 10px -6px rgba(0, 0, 0, 0.4);
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        font-size: 13px;
        font-weight: 500;
        transition: transform 0.2s, opacity 0.2s;
      }
      .omni-hud:hover {
        transform: translateY(-2px);
      }
      .omni-btn {
        background: #1e293b;
        color: #f1f5f9;
        border: 1px solid #475569;
        border-radius: 9999px;
        padding: 6px 12px;
        cursor: pointer;
        display: flex;
        align-items: center;
        gap: 6px;
        font-size: 12px;
        font-weight: 600;
        transition: all 0.15s;
      }
      .omni-btn:hover {
        background: #3b82f6;
        border-color: #3b82f6;
        color: #ffffff;
      }
      .omni-btn-primary {
        background: #3b82f6;
        border-color: #3b82f6;
        color: white;
      }
      .omni-btn-primary:hover {
        background: #2563eb;
      }
      .omni-logo {
        font-size: 14px;
      }
    `;

    const hud = document.createElement('div');
    hud.className = 'omni-hud';
    hud.innerHTML = `
      <span class="omni-logo">⚡</span>
      <button class="omni-btn" id="btn-quick-md">📥 Quick MD</button>
      <button class="omni-btn omni-btn-primary" id="btn-open-panel">Omni Panel →</button>
    `;

    this.shadow.appendChild(style);
    this.shadow.appendChild(hud);
    document.body.appendChild(this.container);

    this.shadow.getElementById('btn-quick-md')?.addEventListener('click', onExportMd);
    this.shadow.getElementById('btn-open-panel')?.addEventListener('click', onOpenSidePanel);
  }
}