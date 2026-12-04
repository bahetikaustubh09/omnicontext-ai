import { UniversalScraper } from './scraper';
import { ContextInjector, InjectionPayload } from './injector';
import { FloatingUi } from './floatingUi';
import { ChatExporter } from '../core/exporter';

const scraper = new UniversalScraper();
const injector = new ContextInjector();
const floatingUi = new FloatingUi();

floatingUi.mount(
  async () => {
    const conv = await scraper.scrape();
    const md = ChatExporter.exportMarkdown(conv);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    ChatExporter.triggerDownload(blob, `${conv.title.replace(/[^a-z0-9]/gi, '_').toLowerCase()}_${Date.now()}.md`);
  },
  () => {
    chrome.runtime.sendMessage({ action: 'OPEN_SIDEPANEL' });
  }
);

document.addEventListener('keydown', async (e) => {
  if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'e') {
    e.preventDefault();
    const conv = await scraper.scrape();
    const md = ChatExporter.exportMarkdown(conv);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    ChatExporter.triggerDownload(blob, `${conv.title.replace(/[^a-z0-9]/gi, '_').toLowerCase()}_${Date.now()}.md`);
  }
});

chrome.storage.session.get(['pending_injection'], async (res) => {
  if (res.pending_injection) {
    const payload = res.pending_injection as InjectionPayload;
    await chrome.storage.session.remove('pending_injection');
    await injector.inject(payload);
  }
});

chrome.runtime.onMessage.addListener((request, _sender, sendResponse) => {
  if (request.action === 'SCRAPE_CHAT') {
    scraper.scrape().then(conversation => {
      sendResponse({ success: true, conversation });
    }).catch(err => {
      sendResponse({ success: false, error: err.message });
    });
    return true;
  }

  if (request.action === 'INJECT_CONTEXT') {
    injector.inject(request.payload).then(ok => {
      sendResponse({ success: ok });
    });
    return true;
  }

  if (request.action === 'START_VISUAL_PICKER') {
    scraper.startVisualPicker((rule) => {
      alert(`✅ OmniContext learned ${rule.hostname}! Click Refresh in the Side Panel to extract.`);
    });
    sendResponse({ success: true });
    return true;
  }
});