import { PlatformId } from '../types';

export interface PlatformConfig {
  id: PlatformId;
  name: string;
  shortCode: string;
  badgeColor: string;
  hostPatterns: string[];
  newChatUrl: string;
  inputSelectors: string[];
  submitButtonSelectors: string[];
  fileInputSelectors: string[];
  maxDirectPasteChars: number;
}

export const PLATFORMS: Record<PlatformId, PlatformConfig> = {
  chatgpt: {
    id: 'chatgpt',
    name: 'ChatGPT',
    shortCode: 'CHA',
    badgeColor: '#10a37f',
    hostPatterns: ['chatgpt.com', 'chat.openai.com'],
    newChatUrl: 'https://chatgpt.com/',
    inputSelectors: ['#prompt-textarea', 'div[contenteditable="true"]#prompt-textarea', 'textarea[data-id="root"]'],
    submitButtonSelectors: ['button[data-testid="send-button"]', 'button[aria-label="Send prompt"]'],
    fileInputSelectors: ['input[type="file"]'],
    maxDirectPasteChars: 45000
  },
  claude: {
    id: 'claude',
    name: 'Claude',
    shortCode: 'CLA',
    badgeColor: '#d97757',
    hostPatterns: ['claude.ai'],
    newChatUrl: 'https://claude.ai/new',
    inputSelectors: ['div.ProseMirror[contenteditable="true"]', 'fieldset div[contenteditable="true"]'],
    submitButtonSelectors: ['button[aria-label="Send Message"]', 'button[aria-label="Send message"]'],
    fileInputSelectors: ['input[type="file"][data-testid="file-upload"]', 'input[type="file"]'],
    maxDirectPasteChars: 55000
  },
  gemini: {
    id: 'gemini',
    name: 'Gemini',
    shortCode: 'GEM',
    badgeColor: '#4285f4',
    hostPatterns: ['gemini.google.com', 'aistudio.google.com'],
    newChatUrl: 'https://gemini.google.com/app',
    inputSelectors: ['rich-textarea div.ql-editor[contenteditable="true"]', 'div[contenteditable="true"][role="textbox"]', 'textarea'],
    submitButtonSelectors: ['button.send-button', 'button[aria-label="Send message"]'],
    fileInputSelectors: ['input[type="file"]'],
    maxDirectPasteChars: 60000
  },
  deepseek: {
    id: 'deepseek',
    name: 'DeepSeek',
    shortCode: 'DEE',
    badgeColor: '#4d6bfe',
    hostPatterns: ['chat.deepseek.com', 'deepseek.com'],
    newChatUrl: 'https://chat.deepseek.com/',
    inputSelectors: ['textarea#chat-input', 'textarea[placeholder*="DeepSeek"]', 'textarea'],
    submitButtonSelectors: ['div[role="button"][aria-disabled="false"]', 'button[type="submit"]'],
    fileInputSelectors: ['input[type="file"]'],
    maxDirectPasteChars: 40000
  },
  grok: {
    id: 'grok',
    name: 'Grok',
    shortCode: 'GRO',
    badgeColor: '#ef4444',
    hostPatterns: ['grok.com', 'x.com'],
    newChatUrl: 'https://grok.com/',
    inputSelectors: ['textarea[aria-label*="Grok"]', 'div[contenteditable="true"]', 'textarea'],
    submitButtonSelectors: ['button[aria-label="Submit"]', 'button[type="submit"]'],
    fileInputSelectors: ['input[type="file"]'],
    maxDirectPasteChars: 45000
  },
  perplexity: {
    id: 'perplexity',
    name: 'Perplexity',
    shortCode: 'PER',
    badgeColor: '#20b8cd',
    hostPatterns: ['perplexity.ai', 'www.perplexity.ai'],
    newChatUrl: 'https://www.perplexity.ai/',
    inputSelectors: ['textarea[placeholder*="Ask"]', '#ask-input', 'textarea'],
    submitButtonSelectors: ['button[aria-label="Submit"]', 'button[type="button"].bg-super'],
    fileInputSelectors: ['input[type="file"]'],
    maxDirectPasteChars: 28000
  },
  copilot: {
    id: 'copilot',
    name: 'Copilot',
    shortCode: 'COP',
    badgeColor: '#8b5cf6',
    hostPatterns: ['copilot.microsoft.com'],
    newChatUrl: 'https://copilot.microsoft.com/',
    inputSelectors: ['textarea#userInput', 'textarea[placeholder*="Message"]', 'textarea'],
    submitButtonSelectors: ['button[aria-label="Submit message"]', 'button[type="submit"]'],
    fileInputSelectors: ['input[type="file"]'],
    maxDirectPasteChars: 18000
  },
  lmarena: {
    id: 'lmarena',
    name: 'Arena AI',
    shortCode: 'ARE',
    badgeColor: '#f59e0b',
    hostPatterns: ['lmarena.ai', 'chat.lmsys.org', 'arena.lmsys.org'],
    newChatUrl: 'https://lmarena.ai/',
    inputSelectors: ['textarea[data-testid="textbox"]', '.gradio-container textarea', 'textarea'],
    submitButtonSelectors: ['button.submit-button', 'button[id*="submit"]', '.gradio-container button.primary'],
    fileInputSelectors: ['input[type="file"]'],
    maxDirectPasteChars: 35000
  },
  design_arena: {
    id: 'design_arena',
    name: 'Design Arena',
    shortCode: 'DES',
    badgeColor: '#ec4899',
    hostPatterns: ['designarena.ai', 'www.designarena.ai'],
    newChatUrl: 'https://www.designarena.ai/',
    inputSelectors: ['textarea', 'div[contenteditable="true"]'],
    submitButtonSelectors: ['button[type="submit"]', 'button[aria-label*="Send"]'],
    fileInputSelectors: ['input[type="file"]'],
    maxDirectPasteChars: 35000
  },
  v0: {
    id: 'v0',
    name: 'v0.dev',
    shortCode: 'V0',
    badgeColor: '#64748b',
    hostPatterns: ['v0.dev'],
    newChatUrl: 'https://v0.dev/',
    inputSelectors: ['textarea[id*="prompt"]', 'textarea'],
    submitButtonSelectors: ['button[type="submit"]'],
    fileInputSelectors: ['input[type="file"]'],
    maxDirectPasteChars: 35000
  },
  bolt: {
    id: 'bolt',
    name: 'Bolt.new',
    shortCode: 'BLT',
    badgeColor: '#14b8a6',
    hostPatterns: ['bolt.new'],
    newChatUrl: 'https://bolt.new/',
    inputSelectors: ['textarea'],
    submitButtonSelectors: ['button[type="submit"]'],
    fileInputSelectors: ['input[type="file"]'],
    maxDirectPasteChars: 40000
  },
  openwebui: {
    id: 'openwebui',
    name: 'Local AI',
    shortCode: 'LOC',
    badgeColor: '#22c55e',
    hostPatterns: ['localhost', '127.0.0.1'],
    newChatUrl: 'http://localhost:3000/',
    inputSelectors: ['#chat-textarea', 'div[contenteditable="true"]', 'textarea'],
    submitButtonSelectors: ['button[type="submit"]', '#send-message-button'],
    fileInputSelectors: ['input[type="file"]'],
    maxDirectPasteChars: 100000
  },
  custom: {
    id: 'custom',
    name: 'Any AI Site',
    shortCode: 'ANY',
    badgeColor: '#6366f1',
    hostPatterns: [],
    newChatUrl: '',
    inputSelectors: ['textarea', 'div[contenteditable="true"]'],
    submitButtonSelectors: ['button[type="submit"]', 'button[aria-label*="Send" i]'],
    fileInputSelectors: ['input[type="file"]'],
    maxDirectPasteChars: 30000
  }
};

export function detectPlatform(hostname: string): PlatformConfig {
  const lowerHost = hostname.toLowerCase();
  for (const config of Object.values(PLATFORMS)) {
    if (config.id === 'custom') continue;
    if (config.hostPatterns.some(pattern => lowerHost.includes(pattern))) {
      return config;
    }
  }
  return PLATFORMS.custom;
}