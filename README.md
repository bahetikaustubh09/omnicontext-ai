\# OmniContext AI Pro ⚡ (v2.5)



> \*\*The Universal AI Context Switcher, Token Compressor (CCMF v2.0), Multi-Format Exporter, and Local Semantic Vault.\*\*  

> \*100% Client-Side. Zero Cloud Servers. Zero Data Collection.\*



\---



\## 🚀 Overview



\*\*OmniContext AI\*\* is a commercial-grade Manifest V3 browser extension that eliminates AI context fragmentation. It seamlessly extracts, token-compresses, sanitizes, archives, and migrates full conversation states, reasoning traces (DeepSeek R1 / Claude Extended Thinking), and code artifacts across any AI platform on the web.



Whether switching between \*\*ChatGPT, Claude, Gemini, DeepSeek R1, Grok, Perplexity, Copilot, LMSYS Chatbot Arena, Design Arena, v0, Bolt.new\*\*, or a local \*\*OpenWebUI / Ollama\*\* instance, OmniContext AI preserves the complete project context and active codebase state without manual copy-pasting.



\---



\## ✨ Key Features



\### 1. 🌐 Universal Multi-Platform Extraction

\- \*\*Tier 1 Native Adapters:\*\* ChatGPT (`chatgpt.com`), Claude (`claude.ai`), Gemini (`gemini.google.com`), DeepSeek R1 (`chat.deepseek.com`), Grok (`x.com/i/grok`), Perplexity (`perplexity.ai`), Microsoft Copilot, LMSYS Chatbot Arena (`lmarena.ai`), Design Arena (`designarena.ai`), v0 (`v0.dev`), Bolt (`bolt.new`), and OpenWebUI (`localhost:3000` / `127.0.0.1`).

\- \*\*LMSYS Side-by-Side Arena Support:\*\* Detects Model A vs Model B battles. Export both models for comparison or cherry-pick the winning model only.

\- \*\*Design \& Coding Artifact Extraction:\*\* Extracts generated HTML/React code blocks and preview metadata from Bolt, v0, and Design Arena.

\- \*\*DeepSeek R1 / Claude Extended Thinking:\*\* Captures hidden reasoning traces inside collapsible `<details>` blocks in Markdown.

\- \*\*AST HTML-to-Markdown Serializer:\*\* Cleans out UI buttons, copy badges, and ads, converting DOM nodes into clean GitHub-flavored Markdown.

\- \*\*Tier 2 Heuristic DOM Analyzer:\*\* Zero-config fallback scraper for unknown AI chatbots.

\- \*\*Tier 3 2-Click Visual Site Trainer:\*\* Train the extension on any AI website by simply clicking 1 user bubble and 1 AI bubble.



\### 2. 🗜️ Smart Token Compression (CCMF v2.0)

\- \*\*Compact Context Memory Format (CCMF v2.0):\*\* Generates structured JSON achieving \*\*up to 70% token reduction\*\* when migrating contexts between LLMs.

\- \*\*3 Compression Profiles:\*\*

&#x20; - `ultra\_ccmf`: Pruned dialogue, active codebase state, key decisions, and last 3 turns.

&#x20; - `balanced`: Active codebase state, architectural decisions, and last 6 turns.

&#x20; - `raw`: 100% full uncompressed dialogue turns.

\- \*\*Code Evolution Bundler:\*\* Deduplicates repeated code edits across turns, capturing only the latest working version of each file in `active\_codebase\_state`.

\- \*\*Local Privacy Shield:\*\* Automatically redacts OpenAI API keys, Anthropic keys, AWS secrets, GitHub tokens, JWTs, and email addresses.



\### 3. 🔄 Seamless Cross-Platform Context Switching

\- \*\*Universal Input Injector:\*\* Injects formatted context into React controlled textareas and ContentEditable DOMs (ProseMirror, Lexical, Draft.js).

\- \*\*Pinned Rules \& Architectural Directives:\*\* Prepend system rules and coding constraints before the context payload.

\- \*\*Opening Directive Presets:\*\* 1-click continuation presets (\*"Fix Bug"\*, \*"Optimize"\*, \*"Continue Build"\*, \*"Critique \& Refactor"\*).

\- \*\*Synthetic File-Drop Fallback:\*\* If context exceeds destination textarea limits, automatically bundles an in-memory `.md` file attachment via synthetic DataTransfer events.



\### 4. 📦 Multi-Format Exporter

\- \*\*Rich Markdown (`.md`):\*\* Complete with Obsidian/Notion YAML frontmatter and collapsible thinking traces.

\- \*\*Full ZIP Bundle (`.zip`):\*\* Contains `conversation.md`, `ccmf\_memory.json`, extracted source code files inside `/code/`, and media assets in `/assets/`.

\- \*\*Developer Rules (`.cursorrules.md`):\*\* Instant project rule file for Cursor, Windsurf, and Copilot IDEs.

\- \*\*Spreadsheet Data (`.csv`):\*\* Formatted for LLM fine-tuning datasets and evaluation pipelines.

\- \*\*Print / PDF Report:\*\* Clean styling optimized for PDF archiving.



\### 5. 🧠 Local Semantic Memory Vault

\- \*\*IndexedDB Persistent Storage:\*\* Every exported or switched chat is indexed locally.

\- \*\*Offline Semantic Search:\*\* Intent clustering and cosine similarity ranking with match percentage badges.

\- \*\*Local Directory Auto-Indexing:\*\* Index existing local Markdown and JSON chat backups directly from your disk using the File System Access API.



\---



\## 🛠️ Architecture \& Tech Stack



```text

omnicontext-ai/

├── public/

│   └── manifest.json         # Manifest V3 configuration

├── src/

│   ├── types/index.ts        # TypeScript data contracts \& CCMF schema

│   ├── core/

│   │   ├── platforms.ts      # Multi-platform selectors \& URL routing

│   │   ├── compression.ts    # CCMF v2.0 engine \& Privacy Shield redactor

│   │   ├── exporter.ts       # ZIP, Markdown, CSV, and .cursorrules builders

│   │   ├── summarizer.ts     # Multi-engine AI (Cloud API, Ollama, Chrome AI)

│   │   └── memoryVault.ts    # IndexedDB semantic vector store \& folder scanner

│   ├── content/

│   │   ├── scraper.ts        # Universal scraper, Arena handler, AST walker

│   │   ├── injector.ts       # Universal DOM injector \& synthetic file drop

│   │   ├── floatingUi.ts     # Shadow DOM floating pill overlay

│   │   └── index.ts          # Content script entry \& keyboard shortcut dispatcher

│   ├── background/

│   │   └── index.ts          # Service worker for side panel routing \& state

│   └── sidepanel/

│       ├── sidepanel.html    # 4-tab side panel UI

│       ├── sidepanel.css     # Premium dark theme stylesheet

│       └── index.ts          # UI state, event routing \& compression bars

├── build.mjs                 # Lightning-fast esbuild bundler script

├── tsconfig.json             # ES2022 TypeScript configuration

└── package.json              # Zero runtime bloat dependencies

