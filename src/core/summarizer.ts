import { Conversation, CCMFSchema } from '../types';

export interface AISettings {
  provider: 'offline' | 'ollama' | 'cloud' | 'chrome_nano';
  apiKey: string;
  endpoint: string;
  model: string;
}

export interface SummaryResult {
  executive_summary: string;
  engine_used: string;
  key_takeaways: string[];
}

export class ChatSummarizer {
  public static async getSettings(): Promise<AISettings> {
    try {
      const data = await chrome.storage.local.get([
        'aiProvider',
        'aiApiKey',
        'aiEndpoint',
        'aiModel',
        'summaryProvider',
        'cloudApiKey',
        'cloudApiUrl',
        'cloudModel',
        'ollamaEndpoint',
        'ollamaModel'
      ]);

      return {
        provider: data.aiProvider || data.summaryProvider || 'offline',
        apiKey: data.aiApiKey || data.cloudApiKey || '',
        endpoint: data.aiEndpoint || data.cloudApiUrl || data.ollamaEndpoint || 'http://localhost:11434',
        model: data.aiModel || data.cloudModel || data.ollamaModel || 'llama3.2',
      };
    } catch {
      return {
        provider: 'offline',
        apiKey: '',
        endpoint: 'http://localhost:11434',
        model: 'llama3.2',
      };
    }
  }

  public static async saveSettings(settings: AISettings): Promise<void> {
    await chrome.storage.local.set({
      aiProvider: settings.provider,
      aiApiKey: settings.apiKey,
      aiEndpoint: settings.endpoint,
      aiModel: settings.model,
      summaryProvider: settings.provider,
      cloudApiKey: settings.apiKey,
      cloudApiUrl: settings.endpoint,
      cloudModel: settings.model,
      ollamaEndpoint: settings.endpoint,
      ollamaModel: settings.model,
    });
  }

  public static async summarize(conv: Conversation): Promise<SummaryResult> {
    const settings = await this.getSettings();

    if (settings.provider === 'cloud' && settings.apiKey) {
      try {
        return await this.summarizeCloud(conv, settings);
      } catch (e: any) {
        console.warn('Cloud summary failed, falling back to offline:', e);
      }
    }

    if (settings.provider === 'ollama') {
      try {
        return await this.summarizeOllama(conv, settings);
      } catch (e: any) {
        console.warn('Ollama summary failed, falling back to offline:', e);
      }
    }

    if (settings.provider === 'chrome_nano' && typeof (window as any).ai !== 'undefined') {
      try {
        return await this.summarizeChromeNano(conv);
      } catch (e: any) {
        console.warn('Chrome Nano summary failed, falling back to offline:', e);
      }
    }

    return this.buildStructuredBriefResult(conv);
  }

  public static buildStructuredBrief(conv: Conversation): { summary: string; takeaways: string[] } {
    const res = this.buildStructuredBriefResult(conv);
    return {
      summary: res.executive_summary,
      takeaways: res.key_takeaways,
    };
  }

  private static buildStructuredBriefResult(conv: Conversation): SummaryResult {
    const userTurns = conv.turns.filter((t) => t.role === 'user');
    const aiTurns = conv.turns.filter((t) => t.role === 'assistant');

    const firstUserQuery = userTurns[0]?.content.slice(0, 200).replace(/\n/g, ' ') || 'Initial conversation prompt';
    const lastAiResponse = aiTurns[aiTurns.length - 1]?.content.slice(0, 200).replace(/\n/g, ' ') || 'Latest conclusion';

    const codeFilesDetected: string[] = [];
    conv.turns.forEach((t) => {
      if (t.codeBlocks) {
        t.codeBlocks.forEach((c) => {
          if (c.filename && !codeFilesDetected.includes(c.filename)) {
            codeFilesDetected.push(c.filename);
          }
        });
      }
    });

    const takeaways: string[] = [
      `Initial Objective: "${firstUserQuery}"`,
      `Total Interaction Turns: ${conv.turns.length} (${userTurns.length} user prompts, ${aiTurns.length} AI responses)`,
      codeFilesDetected.length > 0
        ? `Active Code Artifacts: ${codeFilesDetected.join(', ')}`
        : 'Discussion and solution analysis with direct inline answers',
      `Current State: "${lastAiResponse}"`,
    ];

    const execSummary = `This session covers "${conv.title}" on ${conv.platform.toUpperCase()}. Focus: ${firstUserQuery}. Last state: ${lastAiResponse}.`;

    return {
      executive_summary: execSummary,
      engine_used: 'Offline Heuristic Engine',
      key_takeaways: takeaways,
    };
  }

  private static async summarizeCloud(conv: Conversation, settings: AISettings): Promise<SummaryResult> {
    const endpoint = settings.endpoint.includes('/chat/completions')
      ? settings.endpoint
      : `${settings.endpoint.replace(/\/+$/, '')}/v1/chat/completions`;

    const promptText = `Summarize this conversation into 2 sentences and 3 bullet points:\n\n${conv.turns
      .slice(-6)
      .map((t) => `${t.role}: ${t.content.slice(0, 300)}`)
      .join('\n')}`;

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${settings.apiKey}`,
      },
      body: JSON.stringify({
        model: settings.model || 'gpt-4o-mini',
        messages: [{ role: 'user', content: promptText }],
        temperature: 0.3,
      }),
    });

    if (!res.ok) throw new Error(`Cloud API returned status ${res.status}`);
    const json = await res.json();
    const content = json.choices?.[0]?.message?.content || '';

    return {
      executive_summary: content.slice(0, 300),
      engine_used: `Cloud LLM (${settings.model})`,
      key_takeaways: [content.slice(0, 150)],
    };
  }

  private static async summarizeOllama(conv: Conversation, settings: AISettings): Promise<SummaryResult> {
    const endpoint = `${settings.endpoint.replace(/\/+$/, '')}/api/generate`;
    const promptText = `Summarize this conversation briefly:\n\n${conv.turns
      .slice(-4)
      .map((t) => `${t.role}: ${t.content.slice(0, 200)}`)
      .join('\n')}`;

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: settings.model || 'llama3.2',
        prompt: promptText,
        stream: false,
      }),
    });

    if (!res.ok) throw new Error(`Ollama returned status ${res.status}`);
    const json = await res.json();

    return {
      executive_summary: json.response?.slice(0, 300) || 'Summary generated by Ollama',
      engine_used: `Local Ollama (${settings.model})`,
      key_takeaways: [json.response?.slice(0, 150) || ''],
    };
  }

  private static async summarizeChromeNano(conv: Conversation): Promise<SummaryResult> {
    const session = await (window as any).ai.languageModel.create();
    const prompt = `Summarize this chat in 2 sentences:\n${conv.turns
      .slice(-4)
      .map((t) => `${t.role}: ${t.content.slice(0, 200)}`)
      .join('\n')}`;

    const text = await session.prompt(prompt);
    return {
      executive_summary: text,
      engine_used: 'Chrome Built-in Gemini Nano',
      key_takeaways: [text.slice(0, 150)],
    };
  }
}