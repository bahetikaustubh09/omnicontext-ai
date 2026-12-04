import { VaultEntry, Conversation, CCMFSchema, PlatformId } from '../types';

/**
 * Semantic Intent & Synonym Expansion Map for Offline Semantic Search
 */
const SEMANTIC_SYNONYMS: Record<string, string[]> = {
  bug: ['error', 'issue', 'fix', 'crash', 'leak', 'exception', 'debug', 'broken', 'fail'],
  memory: ['leak', 'abortcontroller', 'cleanup', 'useeffect', 'ram', 'heap', 'garbage', 'context'],
  react: ['hooks', 'useeffect', 'usestate', 'usememo', 'usecallback', 'component', 'jsx', 'tsx', 'props'],
  performance: ['slow', 'optimize', 'fast', 'benchmark', 'latency', 'rerender', 'speed', 'bottleneck'],
  auth: ['login', 'jwt', 'token', 'oauth', 'session', 'password', 'security', 'cookie'],
  database: ['sql', 'postgres', 'mongodb', 'indexeddb', 'query', 'schema', 'prisma', 'supabase'],
  api: ['fetch', 'axios', 'endpoint', 'rest', 'graphql', 'webhook', 'request', 'response'],
  style: ['css', 'tailwind', 'design', 'ui', 'layout', 'flexbox', 'grid', 'animation', 'dark']
};

const DB_NAME = 'OmniContextVaultDB';
const STORE_NAME = 'conversations';

export class MemoryVault {
  private static dbPromise: Promise<IDBDatabase> | null = null;

  private static getDB(): Promise<IDBDatabase> {
    if (!this.dbPromise) {
      this.dbPromise = new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, 1);
        request.onupgradeneeded = () => {
          const db = request.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
            store.createIndex('createdAt', 'createdAt', { unique: false });
            store.createIndex('platform', 'platform', { unique: false });
          }
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    }
    return this.dbPromise;
  }

  /**
   * Saves a conversation to the 100% Local Semantic Vault
   */
  public static async saveToVault(
    conv: Conversation,
    summary: string,
    ccmf: CCMFSchema,
    rawMarkdown: string,
    tags: string[] = []
  ): Promise<VaultEntry> {
    const db = await this.getDB();
    const hasCode = conv.turns.some(t => t.codeBlocks.length > 0) || Object.keys(ccmf.active_codebase_state).length > 0;
    const hasImages = conv.turns.some(t => t.attachments.length > 0);

    const searchableText = `${conv.title} ${summary} ${rawMarkdown} ${tags.join(' ')}`;
    const termFrequencies = this.computeTermVector(searchableText);

    const entry: VaultEntry = {
      id: conv.id || `vault_${Date.now()}`,
      title: conv.title,
      platform: conv.platform,
      platformName: conv.platformName,
      url: conv.url,
      createdAt: conv.createdAt || Date.now(),
      summary,
      hasCode,
      hasImages,
      tokenCount: conv.estimatedTokens,
      tags,
      ccmf,
      rawMarkdown,
      termFrequencies
    };

    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(entry);
      tx.oncomplete = () => resolve(entry);
      tx.onerror = () => reject(tx.error);
    });
  }

  /**
   * Get all indexed conversations sorted by newest
   */
  public static async getAllEntries(): Promise<VaultEntry[]> {
    const db = await this.getDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => {
        const list = (req.result as VaultEntry[]).sort((a, b) => b.createdAt - a.createdAt);
        resolve(list);
      };
      req.onerror = () => reject(req.error);
    });
  }

  /**
   * Delete an entry from the Vault
   */
  public static async deleteEntry(id: string): Promise<void> {
    const db = await this.getDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  /**
   * Semantic Vector Search with Intent Expansion & Cosine Similarity Ranking (0% - 99%)
   */
  public static async semanticSearch(
    query: string,
    filterPlatform: PlatformId | 'all' = 'all',
    onlyWithCode = false
  ): Promise<Array<{ entry: VaultEntry; scorePercent: number }>> {
    let entries = await this.getAllEntries();

    if (filterPlatform !== 'all') {
      entries = entries.filter(e => e.platform === filterPlatform);
    }
    if (onlyWithCode) {
      entries = entries.filter(e => e.hasCode);
    }

    if (!query.trim()) {
      return entries.map(entry => ({ entry, scorePercent: 100 }));
    }

    const expandedQueryVector = this.computeExpandedQueryVector(query);

    const scored = entries.map(entry => {
      const similarity = this.cosineSimilarity(expandedQueryVector, entry.termFrequencies);
      // Boost direct title or summary substring matches
      const lowerQ = query.toLowerCase();
      const titleBoost = entry.title.toLowerCase().includes(lowerQ) ? 0.35 : 0;
      const summaryBoost = entry.summary.toLowerCase().includes(lowerQ) ? 0.2 : 0;

      const rawScore = Math.min(0.99, similarity * 1.4 + titleBoost + summaryBoost);
      const scorePercent = Math.round(rawScore * 100);
      return { entry, scorePercent };
    });

    return scored
      .filter(item => item.scorePercent > 12)
      .sort((a, b) => b.scorePercent - a.scorePercent);
  }

  /**
   * Scan a user-selected Local Folder via File System Access API and auto-index .json/.md exports
   */
  public static async scanLocalFolder(): Promise<number> {
    const picker = (window as unknown as { showDirectoryPicker?: () => Promise<FileSystemDirectoryHandle> }).showDirectoryPicker;
    if (!picker) {
      throw new Error('File System Access API is not supported in this browser view.');
    }

    const dirHandle = await picker();
    let indexedCount = 0;

    // @ts-expect-error FileSystemDirectoryHandle async iterator
    for await (const entry of dirHandle.values()) {
      if (entry.kind === 'file' && (entry.name.endsWith('.md') || entry.name.endsWith('.json'))) {
        const file = await entry.getFile();
        const text = await file.text();
        const conv: Conversation = {
          id: `folder_${entry.name}_${file.lastModified}`,
          title: entry.name.replace(/\.(md|json)$/i, ''),
          url: 'local://folder-sync',
          platform: 'custom',
          platformName: 'Local Folder',
          isArenaBattle: false,
          turns: [{
            id: 't1',
            index: 0,
            role: 'assistant',
            content: text,
            codeBlocks: [],
            attachments: [],
            selected: true,
            timestamp: file.lastModified
          }],
          artifacts: [],
          createdAt: file.lastModified,
          estimatedTokens: Math.ceil(text.length / 4)
        };

        const dummyCcmf: CCMFSchema = {
          ccmf_version: '2.0',
          meta: {
            source_platform: 'Local Folder',
            source_url: 'local://folder',
            exported_at: new Date(file.lastModified).toISOString(),
            title: conv.title,
            original_tokens: conv.estimatedTokens,
            compressed_tokens: conv.estimatedTokens,
            savings_percent: 0
          },
          pinned_rules: [],
          executive_summary: text.slice(0, 200),
          key_decisions_and_facts: [],
          active_codebase_state: {},
          recent_verbatim_turns: [{ role: 'assistant', content: text.slice(0, 1500) }],
          continuation_directive: 'Continue from imported local file.'
        };

        await this.saveToVault(conv, text.slice(0, 180) + '...', dummyCcmf, text, ['folder-sync']);
        indexedCount++;
      }
    }

    return indexedCount;
  }

  private static tokenize(text: string): string[] {
    return text
      .toLowerCase()
      .replace(/[^a-z0-9_+#-]/g, ' ')
      .split(/\s+/)
      .filter(w => w.length > 2);
  }

  private static computeTermVector(text: string): Record<string, number> {
    const tokens = this.tokenize(text);
    const vec: Record<string, number> = {};
    for (const token of tokens) {
      vec[token] = (vec[token] || 0) + 1;
    }
    return vec;
  }

  private static computeExpandedQueryVector(query: string): Record<string, number> {
    const tokens = this.tokenize(query);
    const vec: Record<string, number> = {};

    for (const token of tokens) {
      vec[token] = (vec[token] || 0) + 3; // Primary query term weight
      // Expand with semantic intent cluster
      for (const [root, synonyms] of Object.entries(SEMANTIC_SYNONYMS)) {
        if (token.includes(root) || synonyms.includes(token)) {
          vec[root] = (vec[root] || 0) + 1.5;
          for (const syn of synonyms) {
            vec[syn] = (vec[syn] || 0) + 1.2;
          }
        }
      }
    }
    return vec;
  }

  private static cosineSimilarity(vecA: Record<string, number>, vecB: Record<string, number>): number {
    let dot = 0;
    let normA = 0;
    let normB = 0;

    for (const [k, valA] of Object.entries(vecA)) {
      normA += valA * valA;
      if (vecB[k]) {
        dot += valA * vecB[k];
      }
    }
    for (const valB of Object.values(vecB)) {
      normB += valB * valB;
    }

    if (normA === 0 || normB === 0) return 0;
    return dot / (Math.sqrt(normA) * Math.sqrt(normB));
  }
}