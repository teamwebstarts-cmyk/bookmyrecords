/**
 * BookMyRecords — provider-agnostic OpenAI-compatible AI client.
 * Reads everything from environment so the provider can be swapped with env vars only.
 */

'use strict';

const aiConfigStore = require('./ai-config');

let lastError = null;
let lastCallMeta = null;

function clean(value) {
  if (typeof value !== 'string') return '';
  const v = value.trim();
  if (!v || /^(replace|your-|optional|none)$/i.test(v)) return '';
  return v;
}

function ollamaRoot(baseUrl) {
  return clean(baseUrl).replace(/\/+$/, '').replace(/\/v1$/i, '').replace(/\/api\/chat$/i, '');
}

function getKeys() {
  const saved = aiConfigStore.loadRawConfig();
  return [saved.apiKey, process.env.AI_API_KEY, process.env.AI_API_KEY_ALT]
    .map(clean)
    .filter((v, i, arr) => v && arr.indexOf(v) === i);
}

function getAiConfig() {
  const saved = aiConfigStore.loadRawConfig();
  const baseUrl = clean(saved.baseUrl).replace(/\/+$/, '');
  const model = clean(saved.model) || 'deepseek-chat';
  const keys = getKeys();
  const mock = !!saved.mockMode;
  const isOllama = aiConfigStore.isOllamaConfig({ provider: saved.provider, baseUrl });
  return {
    baseUrl,
    model,
    keys,
    mock,
    enabled: !mock && !!baseUrl && (keys.length > 0 || isOllama),
    provider: saved.provider || 'configured',
    isOllama,
    temperature: typeof saved.temperature === 'number' ? saved.temperature : 0.15,
    maxTokens: typeof saved.maxTokens === 'number' ? saved.maxTokens : 4096,
    reportStyle: saved.reportStyle || 'detailed',
  };
}

function isAiEnabled() {
  return getAiConfig().enabled;
}

function isOllamaMode() {
  return getAiConfig().isOllama;
}

function getEngineLabel() {
  const cfg = getAiConfig();
  return cfg.model || 'ai-provider';
}

function getLastError() {
  return lastError;
}

function getLastCallMeta() {
  return lastCallMeta;
}

function extractJson(text) {
  if (typeof text !== 'string') throw new Error('AI returned no text content');
  let cleanText = text.replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```$/g, '').trim();
  try {
    return JSON.parse(cleanText);
  } catch (err) {
    const start = cleanText.indexOf('{');
    const end = cleanText.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(cleanText.slice(start, end + 1));
      } catch (_) { /* fall through */ }
    }
    throw new Error('AI response was not valid JSON: ' + err.message);
  }
}

/**
 * Call a local Ollama server through its native /api/chat endpoint.
 * Uses think:false, JSON format and a bounded num_predict so a CPU-only
 * instance (t3a.medium, ~4.4 tok/s) can finish without timing out.
 */
async function callOllamaJson({ cfg, system = '', user = '', timeoutMs = 300000, schema = null, numPredict = null, numCtx = 2048 }) {
  const root = ollamaRoot(cfg.baseUrl);
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const systemText = system || aiConfigStore.buildEffectiveSystemPrompt('');
  try {
    const response = await fetch(`${root}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: cfg.model,
        stream: false,
        think: false,
        keep_alive: '15m',
        format: schema || 'json',
        messages: [
          ...(systemText ? [{ role: 'system', content: systemText }] : []),
          { role: 'user', content: user }
        ],
        options: {
          temperature: cfg.temperature,
          num_ctx: numCtx,
          num_predict: numPredict || Math.min(cfg.maxTokens || 900, 900)
        }
      }),
      signal: controller.signal
    });

    if (!response.ok) {
      const body = await response.text();
      throw new Error(`Ollama returned HTTP ${response.status}: ${body.slice(0, 300)}`);
    }

    const data = await response.json();
    const content = data && data.message && data.message.content ? String(data.message.content) : '';
    let parsed;
    try {
      parsed = extractJson(content);
    } catch (parseErr) {
      lastError = new Error(`Ollama JSON parse failed (${content.length} chars, ${Number(data.eval_count || 0)} tokens): ${parseErr.message}`);
      throw lastError;
    }

    const promptTokens = Number(data.prompt_eval_count || 0);
    const outputTokens = Number(data.eval_count || 0);
    const evalSec = data.eval_duration ? data.eval_duration / 1e9 : 0;
    lastCallMeta = {
      provider: 'ollama',
      model: cfg.model,
      durationMs: Date.now() - started,
      promptTokens,
      outputTokens,
      tokPerSec: evalSec > 0 ? Math.round((outputTokens / evalSec) * 100) / 100 : null,
    };
    lastError = null;
    return parsed;
  } catch (err) {
    lastError = err;
    if (err && err.name === 'AbortError') {
      throw new Error(`Ollama request timed out after ${Math.round(timeoutMs / 1000)}s`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Call the configured chat-completions endpoint and return a parsed JSON object.
 * Tries each configured key; a 401/403 moves to the next key, other errors abort.
 * When the provider is Ollama, uses the native /api/chat endpoint instead.
 */
async function callAiJson({ system = '', user = '', timeoutMs = 120000, maxTokens = 8192, schema = null, numPredict = null, numCtx = 2048 } = {}) {
  const cfg = getAiConfig();
  if (!cfg.enabled) throw new Error('AI is disabled (AI_MOCK_MODE or missing base URL/key)');

  lastError = null;
  lastCallMeta = null;

  if (cfg.isOllama) {
    return callOllamaJson({ cfg, system, user, timeoutMs, schema, numPredict, numCtx });
  }

  let authError = null;

  const effectiveSystem = aiConfigStore.buildEffectiveSystemPrompt(system);
  const effectiveMaxTokens = cfg.maxTokens || maxTokens;

  for (const key of cfg.keys) {
    const started = Date.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(`${cfg.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${key}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model: cfg.model,
          messages: [
            ...(effectiveSystem ? [{ role: 'system', content: effectiveSystem }] : []),
            { role: 'user', content: user }
          ],
          temperature: cfg.temperature,
          max_tokens: effectiveMaxTokens,
          response_format: { type: 'json_object' }
        }),
        signal: controller.signal
      });

      if ((response.status === 401 || response.status === 403)) {
        authError = new Error(`AI authentication failed (HTTP ${response.status})`);
        continue;
      }

      if (!response.ok) {
        const body = await response.text();
        throw new Error(`AI provider returned HTTP ${response.status}: ${body.slice(0, 300)}`);
      }

      const data = await response.json();
      const content = data && data.choices && data.choices[0] && data.choices[0].message
        ? data.choices[0].message.content
        : null;
      const parsed = extractJson(content);
      const usage = data && data.usage ? data.usage : null;
      lastCallMeta = {
        provider: cfg.provider,
        model: cfg.model,
        durationMs: Date.now() - started,
        promptTokens: usage ? Number(usage.prompt_tokens || 0) : 0,
        outputTokens: usage ? Number(usage.completion_tokens || 0) : 0,
        tokPerSec: null,
      };
      lastError = null;
      return parsed;
    } catch (err) {
      lastError = err;
      if (authError && err === authError) continue;
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  throw authError || lastError || new Error('No AI provider key available');
}

module.exports = {
  getAiConfig,
  isAiEnabled,
  isOllamaMode,
  getEngineLabel,
  getLastError,
  getLastCallMeta,
  callAiJson,
  extractJson,
  ollamaRoot
};
