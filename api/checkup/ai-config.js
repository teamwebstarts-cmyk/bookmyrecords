/**
 * BookMyRecords — Server-side AI Report Configuration & Prompt Store
 * Persists provider, model, API key, system prompt, and training guidelines on the server
 * in `storage/ai-config.json` so Admin Panel changes immediately govern all AI reports.
 */

'use strict';

const fs = require('fs');
const path = require('path');

const CONFIG_DIR = path.join(__dirname, '..', '..', 'storage');
const CONFIG_FILE = path.join(CONFIG_DIR, 'ai-config.json');

const DEFAULT_SYSTEM_PROMPT = `You are a senior Chartered Accountant (CA), Company Secretary (CS), and senior financial advisor at Book My Records (India).
Analyze the submitted Indian MSME / startup business health diagnostic data and produce a structured, actionable JSON report.
Be specific to Indian compliance (GST, TDS, ITR, ROC/MCA, PF/ESIC, MSME), working capital, cash flow, and profitability.
Always return valid JSON with keys: executive_summary, key_findings (array), top_risks (array), recommendations (array of {title, description, priority}).`;

const DEFAULT_TRAINING_GUIDELINES = `- Tone: Professional, consultative, practical, and easy for Indian business founders to act on.
- Highlight statutory penalty risks (GST late fees, TDS defaults, ROC non-filing) clearly.
- Prioritize quick 30-day financial & compliance wins before long-term restructuring.
- Recommend relevant Book My Records services (Accounting Outsourcing, Financial Advisory, Taxation, Compliance) naturally where gaps exist.`;

function clean(v) {
  if (typeof v !== 'string') return '';
  const s = v.trim();
  if (!s || /^(replace|your-|optional|none)$/i.test(s)) return '';
  return s;
}

function isOllamaConfig(cfg) {
  if (!cfg || typeof cfg !== 'object') return false;
  const provider = clean(cfg.provider).toLowerCase();
  const baseUrl = clean(cfg.baseUrl).toLowerCase();
  return provider === 'ollama' || /:11434(\/|$)/.test(baseUrl) || /\/ollama(\/|$)/.test(baseUrl);
}

function getEnvDefaults() {
  const groqKey = clean(process.env.GROQ_API_KEY);
  const groqBase = clean(process.env.GROQ_BASE_URL).replace(/\/+$/, '');
  const useGroq = !!(groqKey && groqBase);
  const explicitProvider = clean(process.env.AI_PROVIDER).toLowerCase();
  const aiBase = clean(process.env.AI_BASE_URL).replace(/\/+$/, '');
  const aiKey = clean(process.env.AI_API_KEY);
  const aiModel = clean(process.env.AI_MODEL);
  const ollamaMode = explicitProvider === 'ollama' || /:11434(\/|$)/.test(aiBase) || aiBase.toLowerCase().includes('ollama');

  if (ollamaMode) {
    return {
      provider: 'ollama',
      baseUrl: aiBase || 'http://127.0.0.1:11434/v1',
      model: aiModel || 'qwen3.5:2b-q4_K_M',
      apiKey: aiKey || 'ollama',
      mockMode: process.env.AI_MOCK_MODE === 'true',
      temperature: 0.15,
      maxTokens: 4096,
      reportStyle: 'detailed',
      systemPrompt: DEFAULT_SYSTEM_PROMPT,
      trainingGuidelines: DEFAULT_TRAINING_GUIDELINES,
      updatedAt: null,
    };
  }

  return {
    provider: explicitProvider || (useGroq ? 'groq' : 'deepseek'),
    baseUrl: useGroq
      ? groqBase
      : aiBase || 'https://api.deepseek.com/v1',
    model: useGroq
      ? clean(process.env.GROQ_MODEL) || 'openai/gpt-oss-120b'
      : aiModel || 'deepseek-chat',
    apiKey: useGroq ? groqKey : aiKey,
    mockMode: process.env.AI_MOCK_MODE === 'true' || !(useGroq ? groqKey : aiKey),
    temperature: 0.15,
    maxTokens: 4096,
    reportStyle: 'detailed',
    systemPrompt: DEFAULT_SYSTEM_PROMPT,
    trainingGuidelines: DEFAULT_TRAINING_GUIDELINES,
    updatedAt: null,
  };
}

function loadRawConfig() {
  const defaults = getEnvDefaults();
  try {
    if (fs.existsSync(CONFIG_FILE)) {
      const saved = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
      return {
        ...defaults,
        ...saved,
        // Preserve env key if saved key is empty
        apiKey: clean(saved.apiKey) || defaults.apiKey,
      };
    }
  } catch (err) {
    console.error('[AI Config] Failed to read config file:', err.message);
  }
  return defaults;
}

function maskKey(key) {
  if (!key || key.length < 8) return key ? '••••••••' : '';
  return `${key.slice(0, 4)}••••••••${key.slice(-4)}`;
}

function getPublicConfig() {
  const cfg = loadRawConfig();
  return {
    provider: cfg.provider,
    baseUrl: cfg.baseUrl,
    model: cfg.model,
    hasApiKey: !!clean(cfg.apiKey),
    apiKeyMasked: maskKey(cfg.apiKey),
    mockMode: !!cfg.mockMode,
    temperature: typeof cfg.temperature === 'number' ? cfg.temperature : 0.15,
    maxTokens: typeof cfg.maxTokens === 'number' ? cfg.maxTokens : 4096,
    reportStyle: cfg.reportStyle || 'detailed',
    systemPrompt: cfg.systemPrompt || DEFAULT_SYSTEM_PROMPT,
    trainingGuidelines: cfg.trainingGuidelines || DEFAULT_TRAINING_GUIDELINES,
    updatedAt: cfg.updatedAt || null,
  };
}

function saveConfig(patch = {}) {
  const current = loadRawConfig();
  const next = {
    ...current,
    provider: typeof patch.provider === 'string' && patch.provider.trim() ? patch.provider.trim() : current.provider,
    baseUrl: typeof patch.baseUrl === 'string' ? patch.baseUrl.trim().replace(/\/+$/, '') : current.baseUrl,
    model: typeof patch.model === 'string' && patch.model.trim() ? patch.model.trim() : current.model,
    mockMode: typeof patch.mockMode === 'boolean' ? patch.mockMode : current.mockMode,
    temperature:
      typeof patch.temperature === 'number' && !Number.isNaN(patch.temperature)
        ? Math.max(0, Math.min(1, patch.temperature))
        : current.temperature,
    maxTokens:
      typeof patch.maxTokens === 'number' && !Number.isNaN(patch.maxTokens)
        ? Math.max(512, Math.min(16384, Math.round(patch.maxTokens)))
        : current.maxTokens,
    reportStyle:
      typeof patch.reportStyle === 'string' && patch.reportStyle.trim()
        ? patch.reportStyle.trim()
        : current.reportStyle,
    systemPrompt:
      typeof patch.systemPrompt === 'string' && patch.systemPrompt.trim()
        ? patch.systemPrompt.trim()
        : current.systemPrompt,
    trainingGuidelines:
      typeof patch.trainingGuidelines === 'string'
        ? patch.trainingGuidelines.trim()
        : current.trainingGuidelines,
    updatedAt: new Date().toISOString(),
  };

  // Only overwrite apiKey if a new non-masked key is explicitly provided
  if (typeof patch.apiKey === 'string') {
    const trimmed = patch.apiKey.trim();
    if (trimmed && !trimmed.includes('••••')) {
      next.apiKey = trimmed;
    } else if (patch.clearApiKey === true) {
      next.apiKey = '';
    }
  }

  fs.mkdirSync(CONFIG_DIR, { recursive: true });
  const tmpFile = `${CONFIG_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(next, null, 2), 'utf8');
  fs.renameSync(tmpFile, CONFIG_FILE);

  return getPublicConfig();
}

function buildEffectiveSystemPrompt(baseSystem = '') {
  const cfg = loadRawConfig();
  const parts = [];
  if (cfg.systemPrompt) parts.push(cfg.systemPrompt);
  if (cfg.reportStyle) parts.push(`Report Detail Style: ${cfg.reportStyle}`);
  if (cfg.trainingGuidelines) parts.push(`Custom Advisory & Training Guidelines:\n${cfg.trainingGuidelines}`);
  if (baseSystem) parts.push(baseSystem);
  return parts.join('\n\n');
}

module.exports = {
  loadRawConfig,
  getPublicConfig,
  saveConfig,
  buildEffectiveSystemPrompt,
  isOllamaConfig,
  DEFAULT_SYSTEM_PROMPT,
  DEFAULT_TRAINING_GUIDELINES,
};
