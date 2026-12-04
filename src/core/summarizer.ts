import { Conversation, MessageTurn } from '../types';
import { CompressionEngine } from './compression';

export class ChatSummarizer {
  public static async summarize(conv: Conversation): Promise<string> {
    const transcript = conv.turns
      .map(t => `[${t.role.toUpperCase()}]: ${t.content.slice(0, 600)}`)
      .join('\n\n')
      .slice(0, 6000);

    if (!transcript.trim()) return 'No messages to summarize.';

    const prompt = `Summarize this technical AI conversation into 3 concise bullet points: (1) Core Objective, (2) Key Decisions/Solutions, (3) Next Step:\n\n${transcript}`;

    const settings = await this.getLlmSettings();

    if (settings.apiKey && settings.apiUrl) {
      try {
        const res = await fetch(settings.apiUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${settings.apiKey}`
          },
          body: JSON.stringify({
            model: settings.model || 'gpt-4o-mini',
            messages: [{ role: 'user', content: prompt }],
            max_tokens: 250
          })
        });
        if (res.ok) {
          const data = await res.json();
          const reply = data.choices?.[0]?.message?.content;
          if (reply) return reply.trim();
        }
      } catch {
        // Fallback to local
      }
    }

    if (settings.ollamaUrl) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 2500);
        const res = await fetch(settings.ollamaUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: settings.ollamaModel || 'llama3.2',
            prompt,
            stream: false
          }),
          signal: controller.signal
        });
        clearTimeout(timer);
        if (res.ok) {
          const data = await res.json();
          if (data.response) return data.response.trim();
        }
      } catch {
        // Fallback if Ollama isn't running
      }
    }

    try {
      const windowAi = (window as unknown as { ai?: { languageModel?: { create: () => Promise<{ prompt: (text: string) => Promise<string> }> } } }).ai;
      if (windowAi?.languageModel) {
        const session = await windowAi.languageModel.create();
        const result = await session.prompt(prompt);
        if (result && result.trim()) return result.trim();
      }
    } catch {
      // Fallback to structured brief
    }

    return this.buildStructuredBrief(conv.turns);
  }

  private static buildStructuredBrief(turns: MessageTurn[]): string {
    const userTurns = turns.filter(t => t.role === 'user');
    const aiTurns = turns.filter(t => t.role !== 'user');
    const codebase = CompressionEngine.extractActiveCodebase(turns);
    const fileNames = Object.keys(codebase);

    const initialGoal = userTurns[0]?.content.slice(0, 110).replace(/\n/g, ' ') || 'General Inquiry';
    const latestState = aiTurns[aiTurns.length - 1]?.content.slice(0, 130).replace(/\n/g, ' ') || 'Pending response';

    let brief = `🎯 Objective: "${initialGoal}..."\n`;
    brief += `📊 Scope: ${turns.length} turns (${userTurns.length} prompts, ${aiTurns.length} responses).\n`;
    if (fileNames.length > 0) {
      brief += `💻 Active Code Files (${fileNames.length}): ${fileNames.slice(0, 4).join(', ')}\n`;
    }
    brief += `🔄 Latest State: "${latestState}..."`;
    return brief;
  }

  private static getLlmSettings(): Promise<{
    ollamaUrl?: string;
    ollamaModel?: string;
    apiUrl?: string;
    apiKey?: string;
    model?: string;
  }> {
    return new Promise(resolve => {
      chrome.storage.local.get(['ollama_url', 'ollama_model', 'cloud_api_url', 'cloud_api_key', 'cloud_model'], res => {
        resolve({
          ollamaUrl: res.ollama_url,
          ollamaModel: res.ollama_model,
          apiUrl: res.cloud_api_url,
          apiKey: res.cloud_api_key,
          model: res.cloud_model
        });
      });
    });
  }
}