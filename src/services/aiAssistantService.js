/**
 * Unified AI Assistant Service
 * Routes all chat and optimizer intelligence through the shared Edge-proxied
 * open-source model (`unifiedAiClient.js`), while keeping the legacy client-side
 * BYOK cloud API system separate and disabled internally.
 */
import { publicHolidays, isWeekend, isHoliday } from '../data/holidays';
import { findOptimalWindows } from '../utils/leaveOptimizer';
import { parseNaturalLanguage } from '../utils/nlpParser';
import {
  LEGACY_CLOUD_AI_ENABLED,
  UNIFIED_AI_MODEL,
  UNIFIED_AI_MODEL_LABEL,
  invokeUnifiedAi,
  checkUnifiedAiHealth,
} from './unifiedAiClient';

export { LEGACY_CLOUD_AI_ENABLED, UNIFIED_AI_MODEL, UNIFIED_AI_MODEL_LABEL };

export const extractDatesFromNaturalText = (text, todayStr = new Date().toISOString().split('T')[0]) => {
  if (!text || typeof text !== 'string') return null;
  const msg = text.toLowerCase();
  const today = new Date(todayStr);

  // Check relative days
  if (/\bday after tomorrow\b/i.test(msg)) {
    const d = new Date(today);
    d.setDate(d.getDate() + 2);
    const dStr = d.toISOString().split('T')[0];
    return { startDate: dStr, endDate: dStr, dates: [dStr] };
  }
  if (/\btomorrow\b/i.test(msg)) {
    const d = new Date(today);
    d.setDate(d.getDate() + 1);
    const dStr = d.toISOString().split('T')[0];
    return { startDate: dStr, endDate: dStr, dates: [dStr] };
  }
  if (/\btoday\b/i.test(msg)) {
    return { startDate: todayStr, endDate: todayStr, dates: [todayStr] };
  }

  // Recurring / upcoming weekday patterns (e.g., "all upcoming Tuesdays and Thursdays of the month", "every Friday in Jan")
  const weekdayDefs = [
    { idx: 0, pattern: /\b(?:sundays?|sun)\b/i },
    { idx: 1, pattern: /\b(?:mondays?|mon)\b/i },
    { idx: 2, pattern: /\b(?:tuesdays?|tues|tue)\b/i },
    { idx: 3, pattern: /\b(?:wednesdays?|wed)\b/i },
    { idx: 4, pattern: /\b(?:thursdays?|thurs|thur|thu)\b/i },
    { idx: 5, pattern: /\b(?:fridays?|fri)\b/i },
    { idx: 6, pattern: /\b(?:saturdays?|sat)\b/i },
  ];
  const matchedWeekdays = weekdayDefs.filter((w) => w.pattern.test(msg)).map((w) => w.idx);

  if (matchedWeekdays.length > 0) {
    const isRecurring =
      /\b(all|every|upcoming|remaining|rest of|this month|of the month|for the month)\b/i.test(msg) ||
      matchedWeekdays.length > 1;

    const monthsLookup = {
      jan: 0, january: 0, feb: 1, february: 1, mar: 2, march: 2, apr: 3, april: 3,
      may: 4, jun: 5, june: 5, jul: 6, july: 6, aug: 7, august: 7,
      sep: 8, sept: 8, september: 8, oct: 9, october: 9, nov: 10, november: 10, dec: 11, december: 11,
    };
    const explicitMonth = msg.match(/\b(january|jan|february|feb|march|mar|april|apr|may|june|jun|july|jul|august|aug|september|sept|sep|october|oct|november|nov|december|dec)\b/i);
    const [baseYearStr, baseMonthStr, baseDayStr] = todayStr.split('-');
    const baseYear = parseInt(baseYearStr, 10) || today.getFullYear();
    const baseMonth = (parseInt(baseMonthStr, 10) || (today.getMonth() + 1)) - 1;
    const baseDay = parseInt(baseDayStr, 10) || today.getDate();

    const targetMonth = explicitMonth ? monthsLookup[explicitMonth[1].toLowerCase()] : baseMonth;
    const targetYear = targetMonth < baseMonth && /\bupcoming|next\b/i.test(msg) ? baseYear + 1 : baseYear;

    if (isRecurring) {
      const daysInMonth = new Date(targetYear, targetMonth + 1, 0).getDate();
      const startDay = (targetYear === baseYear && targetMonth === baseMonth) ? baseDay : 1;
      const dates = [];
      for (let d = startDay; d <= daysInMonth; d++) {
        const dt = new Date(targetYear, targetMonth, d);
        if (matchedWeekdays.includes(dt.getDay())) {
          const iso = `${targetYear}-${String(targetMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
          dates.push(iso);
        }
      }
      if (dates.length > 0) {
        return { startDate: dates[0], endDate: dates[dates.length - 1], dates };
      }
    } else {
      // Single next occurrence of that weekday (e.g., "next Tuesday", "this Friday")
      const targetDow = matchedWeekdays[0];
      const currentDow = new Date(baseYear, baseMonth, baseDay).getDay();
      let offset = (targetDow - currentDow + 7) % 7;
      if (offset === 0 && /\bnext\b/i.test(msg)) offset = 7;
      const dt = new Date(baseYear, baseMonth, baseDay + offset);
      const iso = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
      return { startDate: iso, endDate: iso, dates: [iso] };
    }
  }

  const monthsMap = {
    jan: 1, january: 1,
    feb: 2, february: 2,
    mar: 3, march: 3,
    apr: 4, april: 4,
    may: 5,
    jun: 6, june: 6,
    jul: 7, july: 7,
    aug: 8, august: 8,
    sep: 9, sept: 9, september: 9,
    oct: 10, october: 10,
    nov: 11, november: 11,
    dec: 12, december: 12
  };

  // Pattern 1: ISO dates like 2026-08-25 or 2027-08-25
  const defaultYr = today.getFullYear();
  const isoMatch = msg.match(/\b(202[5-9])-(\d{1,2})-(\d{1,2})\b/);
  if (isoMatch) {
    const dStr = `${isoMatch[1]}-${String(isoMatch[2]).padStart(2, '0')}-${String(isoMatch[3]).padStart(2, '0')}`;
    return { startDate: dStr, endDate: dStr, dates: [dStr] };
  }

  // Pattern 2: "the 25th of august", "25th august", "25 aug", "25th of aug"
  const dayOfMonthMatch = msg.match(/\b(?:the\s+)?(\d{1,2})(?:st|nd|rd|th)?\s+(?:of\s+)?(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec)\b/i);
  if (dayOfMonthMatch) {
    const day = parseInt(dayOfMonthMatch[1], 10);
    const mNum = monthsMap[dayOfMonthMatch[2].toLowerCase()];
    if (day >= 1 && day <= 31 && mNum) {
      const dStr = `${defaultYr}-${String(mNum).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      return { startDate: dStr, endDate: dStr, dates: [dStr] };
    }
  }

  // Pattern 3: "august 25th", "aug 25", "august 25"
  const monthDayMatch = msg.match(/\b(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec)\s+(?:the\s+)?(\d{1,2})(?:st|nd|rd|th)?\b/i);
  if (monthDayMatch) {
    const mNum = monthsMap[monthDayMatch[1].toLowerCase()];
    const day = parseInt(monthDayMatch[2], 10);
    if (day >= 1 && day <= 31 && mNum) {
      const dStr = `${defaultYr}-${String(mNum).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      return { startDate: dStr, endDate: dStr, dates: [dStr] };
    }
  }

  return null;
};

export const OPENSOURCE_PRESETS = [
  { id: 'openrouter', name: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1', prefix: 'sk-or-' },
  { id: 'groq', name: 'Groq', baseUrl: 'https://api.groq.com/openai/v1', prefix: 'gsk_' },
  { id: 'together', name: 'Together AI', baseUrl: 'https://api.together.xyz/v1', prefix: '' },
  { id: 'ollama', name: 'Ollama (Local)', baseUrl: 'http://localhost:11434/v1', prefix: '' },
  { id: 'custom', name: 'Custom URL', baseUrl: '', prefix: '' },
];

export const AI_PROVIDERS = {
  gemini: {
    id: 'gemini',
    name: 'Google Gemini',
    shortName: 'Gemini',
    keyPlaceholder: 'Paste Gemini key (starts with AIzaSy...)',
    keyUrl: 'https://aistudio.google.com/app/apikey',
    keyLabel: 'Get a free key (Google AI Studio)',
    defaultModel: 'gemini-3.8-flash',
    defaultModels: [
      {
        id: 'gemini-3.8-flash',
        name: 'Gemini 3.8 Flash',
        badge: 'Recommended',
        description: 'Next-Gen Gemini multimodal flash model with ultra-fast latency and native structured JSON.',
        speed: 'Ultra Fast',
        tier: 'Free / Pay-go',
      },
      {
        id: 'gemini-3.5-flash',
        name: 'Gemini 3.5 Flash',
        badge: 'Balanced',
        description: 'High-throughput reasoning model for leave optimization and multi-day scheduling.',
        speed: 'Very Fast',
        tier: 'Free / Pay-go',
      },
      {
        id: 'gemini-3.1-flash-lite',
        name: 'Gemini 3.1 Flash Lite',
        badge: 'High RPM',
        description: 'Lightweight model with lowest latency & maximum request rate.',
        speed: 'Instant',
        tier: 'Free / High RPM',
      },
      {
        id: 'gemini-3.1-pro-preview',
        name: 'Gemini 3.1 Pro',
        badge: 'Deep Reasoning',
        description: 'Deepest reasoning for complex multi-month vacation planning and team constraints.',
        speed: 'Standard',
        tier: 'Pro',
      },
    ],
  },
  openai: {
    id: 'openai',
    name: 'OpenAI',
    shortName: 'OpenAI',
    keyPlaceholder: 'Paste OpenAI key (starts with sk-...)',
    keyUrl: 'https://platform.openai.com/api-keys',
    keyLabel: 'Get key (OpenAI Platform)',
    defaultModel: 'gpt-4o-mini',
    defaultModels: [
      {
        id: 'gpt-4o-mini',
        name: 'GPT-4o mini',
        badge: 'Recommended',
        description: 'Fast, cost-efficient OpenAI model with native JSON structured outputs.',
        speed: 'Ultra Fast',
        tier: 'API Tier',
      },
      {
        id: 'gpt-4o',
        name: 'GPT-4o',
        badge: 'Flagship',
        description: 'High-intelligence multimodal model for complex schedule planning.',
        speed: 'Fast',
        tier: 'API Tier',
      },
      {
        id: 'o3-mini',
        name: 'o3-mini',
        badge: 'Reasoning',
        description: 'Compact reasoning model for multi-constraint vacation optimization.',
        speed: 'Standard',
        tier: 'API Tier',
      },
    ],
  },
  anthropic: {
    id: 'anthropic',
    name: 'Anthropic',
    shortName: 'Anthropic',
    keyPlaceholder: 'Paste Anthropic key (starts with sk-ant-...)',
    keyUrl: 'https://console.anthropic.com/settings/keys',
    keyLabel: 'Get key (Anthropic Console)',
    defaultModel: 'claude-3-5-sonnet-latest',
    defaultModels: [
      {
        id: 'claude-3-5-sonnet-latest',
        name: 'Claude 3.5 Sonnet',
        badge: 'Recommended',
        description: 'Balanced intelligence and speed for natural language trip & leave planning.',
        speed: 'Fast',
        tier: 'API Tier',
      },
      {
        id: 'claude-3-5-haiku-latest',
        name: 'Claude 3.5 Haiku',
        badge: 'Instant',
        description: 'Lowest-latency Claude model for quick leave queries and bookings.',
        speed: 'Ultra Fast',
        tier: 'API Tier',
      },
    ],
  },
  deepseek: {
    id: 'deepseek',
    name: 'DeepSeek',
    shortName: 'DeepSeek',
    keyPlaceholder: 'Paste DeepSeek key (starts with sk-...)',
    keyUrl: 'https://platform.deepseek.com/api_keys',
    keyLabel: 'Get key (DeepSeek Platform)',
    defaultModel: 'deepseek-chat',
    defaultModels: [
      {
        id: 'deepseek-chat',
        name: 'DeepSeek Chat (V3)',
        badge: 'Recommended',
        description: 'Fast, low-cost general chat & JSON model via DeepSeek API.',
        speed: 'Fast',
        tier: 'API Tier',
      },
      {
        id: 'deepseek-reasoner',
        name: 'DeepSeek Reasoner (R1)',
        badge: 'Deep Reasoning',
        description: 'Chain-of-thought reasoning model for complex leave optimization.',
        speed: 'Standard',
        tier: 'API Tier',
      },
    ],
  },
  opensource: {
    id: 'opensource',
    name: 'Open Source / Custom',
    shortName: 'Open Source',
    keyPlaceholder: 'Paste key (sk-or-..., gsk_...) or leave blank for Ollama',
    keyUrl: 'https://openrouter.ai/keys',
    keyLabel: 'Get key (OpenRouter / Groq)',
    defaultModel: 'llama-3.3-70b-versatile',
    defaultModels: [
      {
        id: 'llama-3.3-70b-versatile',
        name: 'Llama 3.3 70B',
        badge: 'Open Weights',
        description: 'Meta Llama 3.3 70B via Groq, OpenRouter, or compatible endpoint.',
        speed: 'Ultra Fast',
        tier: 'Open Source',
      },
      {
        id: 'qwen2.5-72b-instruct',
        name: 'Qwen 2.5 72B',
        badge: 'Open Weights',
        description: 'Alibaba Qwen 2.5 72B Instruct for structured JSON planning.',
        speed: 'Fast',
        tier: 'Open Source',
      },
    ],
  },
};

export const AVAILABLE_MODELS = AI_PROVIDERS.gemini.defaultModels;

/**
 * Auto-detects provider (and preset base URL if applicable) from an API key prefix.
 */
export const detectProviderFromKey = (key = '') => {
  const trimmed = (key || '').trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('AIza') || trimmed.startsWith('AQ.')) {
    return { provider: 'gemini', confident: true };
  }
  if (trimmed.startsWith('sk-ant-')) {
    return { provider: 'anthropic', confident: true };
  }
  if (trimmed.startsWith('sk-or-')) {
    return { provider: 'opensource', baseUrl: 'https://openrouter.ai/api/v1', preset: 'openrouter', confident: true };
  }
  if (trimmed.startsWith('gsk_')) {
    return { provider: 'opensource', baseUrl: 'https://api.groq.com/openai/v1', preset: 'groq', confident: true };
  }
  if (trimmed.startsWith('sk-proj-')) {
    return { provider: 'openai', confident: true };
  }
  if (trimmed.startsWith('sk-')) {
    return { provider: 'openai', confident: false };
  }
  return null;
};

export const getStoredAiProvider = () => {
  if (!LEGACY_CLOUD_AI_ENABLED) return 'opensource';
  if (typeof window === 'undefined') return 'gemini';
  const stored = localStorage.getItem('ai_provider');
  if (stored && AI_PROVIDERS[stored]) return stored;
  const key = getStoredGeminiApiKey();
  const detected = detectProviderFromKey(key);
  return detected?.provider || 'gemini';
};

export const setStoredAiProvider = (provider) => {
  if (typeof window === 'undefined') return;
  if (AI_PROVIDERS[provider]) {
    localStorage.setItem('ai_provider', provider);
  }
};

export const validateCustomBaseUrl = (rawUrl) => {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return 'https://openrouter.ai/api/v1';
  try {
    const parsed = new URL(trimmed);
    const isLocalHost = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
    if (parsed.protocol === 'https:') {
      // Block link-local / cloud metadata IPs
      if (parsed.hostname.startsWith('169.254.')) {
        throw new Error('Blocked metadata IP');
      }
      return trimmed.replace(/\/+$/, '');
    }
    if (parsed.protocol === 'http:' && isLocalHost) {
      return trimmed.replace(/\/+$/, '');
    }
  } catch (_) {}
  throw new Error('Invalid custom AI endpoint URL. Only HTTPS URLs or http://localhost are allowed.');
};

export const getStoredCustomBaseUrl = () => {
  if (typeof window === 'undefined') return 'https://openrouter.ai/api/v1';
  return localStorage.getItem('ai_custom_base_url') || 'https://openrouter.ai/api/v1';
};

export const setStoredCustomBaseUrl = (url) => {
  if (typeof window === 'undefined') return;
  const trimmed = (url || '').trim();
  if (!trimmed) {
    localStorage.setItem('ai_custom_base_url', '');
    return;
  }
  const validated = validateCustomBaseUrl(trimmed);
  localStorage.setItem('ai_custom_base_url', validated);
};

export const getCachedProviderModels = (provider) => {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(`ai_cached_models_${provider}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : null;
  } catch {
    return null;
  }
};

export const setCachedProviderModels = (provider, models) => {
  if (typeof window === 'undefined') return;
  try {
    if (Array.isArray(models) && models.length > 0) {
      localStorage.setItem(`ai_cached_models_${provider}`, JSON.stringify(models));
    }
  } catch {}
};

export const clearCachedProviderModels = (provider) => {
  if (typeof window === 'undefined') return;
  try {
    if (provider) {
      localStorage.removeItem(`ai_cached_models_${provider}`);
    } else {
      Object.keys(AI_PROVIDERS).forEach((p) => localStorage.removeItem(`ai_cached_models_${p}`));
    }
  } catch {}
};

export const getStoredGeminiModel = () => {
  if (!LEGACY_CLOUD_AI_ENABLED) return UNIFIED_AI_MODEL;
  if (typeof window === 'undefined') return 'gemini-3.8-flash';
  const stored = localStorage.getItem('gemini_preferred_model');
  if (stored) return stored;
  const provider = getStoredAiProvider();
  return AI_PROVIDERS[provider]?.defaultModel || 'gemini-3.8-flash';
};

export const setStoredGeminiModel = (modelId) => {
  if (typeof window === 'undefined') return;
  localStorage.setItem('gemini_preferred_model', modelId);
};

export const DEFAULT_DEV_KEY = '';

export const getStoredGeminiApiKey = () => {
  if (typeof window === 'undefined') return '';
  if (localStorage.getItem('gemini_api_key_cleared') === 'true') {
    return '';
  }
  const localKey = localStorage.getItem('gemini_api_key');
  if (localKey && localKey.trim()) {
    return localKey.trim();
  }
  return '';
};

export const setStoredGeminiApiKey = (key) => {
  if (typeof window === 'undefined') return;
  const trimmed = (key || '').trim();
  if (!trimmed) {
    localStorage.removeItem('gemini_api_key');
    localStorage.setItem('gemini_api_key', '');
    localStorage.setItem('gemini_api_key_cleared', 'true');
  } else {
    localStorage.setItem('gemini_api_key', trimmed);
    localStorage.removeItem('gemini_api_key_cleared');
  }
  try {
    window.dispatchEvent(new CustomEvent('gemini-key-changed', { detail: { hasKey: Boolean(trimmed) } }));
  } catch (e) {}
};

export const hasGeminiApiKey = () => {
  if (!LEGACY_CLOUD_AI_ENABLED) return true;
  return Boolean(getStoredGeminiApiKey()) || getStoredAiProvider() === 'opensource';
};

const formatModelDisplayName = (id) => {
  return id
    .replace(/^models\//, '')
    .split(/[-_]/)
    .map((part) => {
      if (/^(gpt|o\d|v\d|r\d)/i.test(part)) return part.toUpperCase();
      return part.charAt(0).toUpperCase() + part.slice(1);
    })
    .join(' ');
};

/**
 * Dynamically fetches available models from the selected provider's live API.
 */
export const fetchAvailableModels = async ({ provider = 'gemini', apiKey = '', baseUrl = '' }) => {
  if (!LEGACY_CLOUD_AI_ENABLED) {
    return {
      models: [
        {
          id: UNIFIED_AI_MODEL,
          name: UNIFIED_AI_MODEL_LABEL,
          badge: 'Unified',
          description: 'Shared open-source model served via Supabase Edge Function for all users.',
          speed: 'Ultra Fast',
          tier: 'Open Source',
        },
      ],
      source: 'unified-backend',
    };
  }
  const trimmedKey = (apiKey || '').trim();
  const providerConfig = AI_PROVIDERS[provider] || AI_PROVIDERS.gemini;
  const fallback = providerConfig.defaultModels;

  if (!trimmedKey && !(provider === 'opensource' && baseUrl && baseUrl.includes('localhost'))) {
    return { models: [], source: 'none' };
  }

  try {
    let normalizedModels = [];

    if (provider === 'gemini') {
      const res = await fetch(
        'https://generativelanguage.googleapis.com/v1beta/models?pageSize=100',
        { headers: { 'x-goog-api-key': trimmedKey } }
      );
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.error?.message || `HTTP ${res.status}`);
      }
      const data = await res.json();
      const raw = Array.isArray(data.models) ? data.models : [];
      normalizedModels = raw
        .filter((m) => {
          const methods = m.supportedGenerationMethods || [];
          const id = (m.name || '').replace(/^models\//, '').toLowerCase();
          if (!methods.includes('generateContent')) return false;
          if (/(embedding|imagen|veo|aqa|tts|robotics|lyria|transcribe|audio|image|banana|customtools|deep-research|computer-use|gemma|learnlm|argon|exp|-\d{3}$)/i.test(id)) return false;
          return id.startsWith('gemini-');
        })
        .map((m) => {
          const id = (m.name || '').replace(/^models\//, '');
          const isPro = /pro/i.test(id);
          const isLite = /lite/i.test(id);
          return {
            id,
            name: m.displayName || formatModelDisplayName(id),
            badge: /preview/i.test(id) ? 'Preview' : isPro ? 'Reasoning' : isLite ? 'Lite' : 'Recommended',
            description: isPro
              ? 'Deep reasoning for complex multi-month vacation planning.'
              : isLite
                ? 'Lowest latency & highest free-tier request rate.'
                : 'Fast multimodal chat & structured JSON planning.',
            speed: isLite ? 'Instant' : isPro ? 'Standard' : 'Ultra Fast',
            tier: 'API Live',
          };
        })
        .sort((a, b) => {
          const score = (id) => {
            let s = 0;
            if (id.includes('4')) s += 400;
            else if (id.includes('3.8')) s += 380;
            else if (id.includes('3.6')) s += 360;
            else if (id.includes('3.5')) s += 350;
            else if (id.includes('3.1')) s += 310;
            else if (id.includes('3')) s += 300;
            else if (id.includes('2.5')) s += 250;
            else if (id.includes('2.0')) s += 200;
            if (id.includes('flash') && !id.includes('lite')) s += 30;
            if (id.includes('pro')) s += 20;
            if (id.includes('latest')) s -= 5;
            if (id.includes('preview')) s -= 10;
            return s;
          };
          return score(b.id) - score(a.id);
        })
        .slice(0, 5);
    } else if (provider === 'openai') {
      const res = await fetch('https://api.openai.com/v1/models', {
        headers: { Authorization: `Bearer ${trimmedKey}` },
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.error?.message || `HTTP ${res.status}`);
      }
      const data = await res.json();
      const raw = Array.isArray(data.data) ? data.data : [];
      normalizedModels = raw
        .filter((m) => {
          const id = (m.id || '').toLowerCase();
          const isChat = /^(gpt-|o1|o3|o4)/.test(id);
          const isExcluded = /(realtime|audio|tts|whisper|dall-e|embedding|moderation|transcribe|image|search|instruct|-\d{4}-\d{2}-\d{2})/.test(id);
          return isChat && !isExcluded;
        })
        .map((m) => ({
          id: m.id,
          name: formatModelDisplayName(m.id),
          badge: /^o\d/.test(m.id) ? 'Reasoning' : m.id.includes('mini') ? 'Fast' : 'Live',
          description: `OpenAI chat model (${m.id})`,
          speed: m.id.includes('mini') || m.id.includes('nano') ? 'Ultra Fast' : 'Fast',
          tier: 'API Live',
        }))
        .sort((a, b) => {
          const score = (id) => {
            if (id.startsWith('gpt-5')) return 500;
            if (id.startsWith('gpt-4.5')) return 450;
            if (id.startsWith('gpt-4.1')) return 410;
            if (id.startsWith('gpt-4o')) return 400;
            if (id.startsWith('o4')) return 390;
            if (id.startsWith('o3')) return 380;
            if (id.startsWith('o1')) return 350;
            return 100;
          };
          return score(b.id) - score(a.id) || a.id.localeCompare(b.id);
        })
        .slice(0, 5);
    } else if (provider === 'anthropic') {
      const res = await fetch('https://api.anthropic.com/v1/models', {
        headers: {
          'x-api-key': trimmedKey,
          'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-browser-access': 'true',
        },
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.error?.message || `HTTP ${res.status}`);
      }
      const data = await res.json();
      const raw = Array.isArray(data.data) ? data.data : [];
      normalizedModels = raw.slice(0, 4).map((m) => ({
        id: m.id,
        name: m.display_name || formatModelDisplayName(m.id),
        badge: m.id.includes('opus') ? 'Flagship' : m.id.includes('haiku') ? 'Instant' : 'Live',
        description: `Anthropic Claude model (${m.id})`,
        speed: m.id.includes('haiku') ? 'Ultra Fast' : 'Fast',
        tier: 'API Live',
      }));
    } else if (provider === 'deepseek') {
      const res = await fetch('https://api.deepseek.com/models', {
        headers: { Authorization: `Bearer ${trimmedKey}` },
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.error?.message || `HTTP ${res.status}`);
      }
      const data = await res.json();
      const raw = Array.isArray(data.data) ? data.data : [];
      normalizedModels = raw.map((m) => ({
        id: m.id,
        name: formatModelDisplayName(m.id),
        badge: m.id.includes('reasoner') ? 'Reasoning' : 'Live',
        description: `DeepSeek model (${m.id})`,
        speed: m.id.includes('reasoner') ? 'Standard' : 'Fast',
        tier: 'API Live',
      }));
    } else if (provider === 'opensource') {
      const effectiveBase = validateCustomBaseUrl(baseUrl || getStoredCustomBaseUrl() || 'https://openrouter.ai/api/v1');
      const headers = {};
      if (trimmedKey) headers.Authorization = `Bearer ${trimmedKey}`;
      const res = await fetch(`${effectiveBase}/models`, { headers });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.error?.message || `HTTP ${res.status}`);
      }
      const data = await res.json();
      const raw = Array.isArray(data.data) ? data.data : Array.isArray(data.models) ? data.models : [];
      normalizedModels = raw
        .filter((m) => {
          const id = (m.id || m.name || '').toLowerCase();
          return !/(whisper|tts|embedding|guard|vision-only|flux|sdxl|image)/.test(id);
        })
        .slice(0, 5)
        .map((m) => {
          const id = m.id || m.name;
          return {
            id,
            name: m.name || formatModelDisplayName(id),
            badge: id.includes(':free') ? 'Free' : 'Open / Live',
            description: m.description ? m.description.slice(0, 110) : `Compatible model (${id})`,
            speed: 'Fast',
            tier: 'API Live',
          };
        });
    }

    if (normalizedModels.length > 0) {
      setCachedProviderModels(provider, normalizedModels);
      return { models: normalizedModels, source: 'live' };
    }
    return { models: [], source: 'error', error: 'No chat-capable models returned for this key.' };
  } catch (err) {
    return { models: [], source: 'error', error: err.message };
  }
};

/**
 * Converts verbose provider API errors into a single clean, human-readable sentence.
 */
export const formatFriendlyAiError = (rawMsg = '', modelName = '') => {
  const msg = String(rawMsg || '').trim();
  const lower = msg.toLowerCase();
  const modelLabel = modelName ? `\`${modelName}\`` : 'This model';

  if (lower.includes('api_key_invalid') || lower.includes('api key not valid') || lower.includes('incorrect api key') || lower.includes('invalid x-api-key') || lower.includes('401')) {
    return 'Invalid API key — please double-check and paste a valid key.';
  }
  if (lower.includes('limit: 0') || lower.includes('exceeded your current quota') || lower.includes('insufficient_quota') || lower.includes('429')) {
    return `${modelName || 'This model'} has no available quota on this key — try a Flash/Lite model or check billing.`;
  }
  if (lower.includes('no longer available') || lower.includes('deprecated') || lower.includes('not found') || lower.includes('404')) {
    return `${modelName || 'This model'} is deprecated or unavailable for your API key — please pick another model.`;
  }
  if (lower.includes('high demand') || lower.includes('overloaded') || lower.includes('503') || lower.includes('unavailable')) {
    return `${modelName || 'This model'} is temporarily busy due to high demand — try another model.`;
  }
  if (lower.includes('timed out') || lower.includes('abort')) {
    return `Connection timed out for ${modelName || 'the model'} — check your network or try again.`;
  }
  if (lower.includes('failed to fetch') || lower.includes('networkerror')) {
    return 'Network error — could not reach the AI provider.';
  }

  // Fallback: strip URLs and take just the first clean sentence
  const cleaned = msg
    .replace(/https?:\/\/\S+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const firstSentence = cleaned.split(/(?<=[.!?])\s+/)[0] || cleaned;
  return firstSentence.length > 130 ? `${firstSentence.slice(0, 127)}...` : firstSentence || 'Connection test failed.';
};

/**
 * Fast connectivity & model verification (~200-700ms) with a strict 5s timeout.
 * Validates the key via /models first, then runs a minimal 1-token ping (no large system prompt).
 */
export const testAiConnection = async ({ provider = 'gemini', apiKey = '', model = '', baseUrl = '' }) => {
  if (!LEGACY_CLOUD_AI_ENABLED) {
    return checkUnifiedAiHealth();
  }
  const trimmedKey = (apiKey || '').trim();
  const isLocal = provider === 'opensource' && baseUrl && baseUrl.includes('localhost');
  if (!trimmedKey && !isLocal) {
    throw new Error('Please enter an API key first.');
  }

  const startedAt = Date.now();
  const listResult = await fetchAvailableModels({ provider, apiKey: trimmedKey, baseUrl });
  if (listResult.error && listResult.models.length === 0) {
    throw new Error(formatFriendlyAiError(listResult.error));
  }

  const models = listResult.models || [];
  const primaryModel =
    (model && models.some((m) => m.id === model) ? model : null) ||
    models[0]?.id ||
    model ||
    AI_PROVIDERS[provider]?.defaultModel;

  const candidates = [primaryModel, ...models.map((m) => m.id).filter((id) => id !== primaryModel)].slice(0, 4);
  let primaryErr = null;
  let lastErr = null;

  for (const targetModel of candidates) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);

    try {
      if (provider === 'gemini') {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${targetModel}:generateContent`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-goog-api-key': trimmedKey,
            },
            signal: controller.signal,
            body: JSON.stringify({
              contents: [{ role: 'user', parts: [{ text: 'Reply with OK' }] }],
              generationConfig: { maxOutputTokens: 8, temperature: 0 },
            }),
          }
        );
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          const msg = err?.error?.message || `HTTP ${res.status}`;
          if (res.status === 400 || res.status === 401 || res.status === 403) {
            throw Object.assign(new Error(msg), { isAuthError: true });
          }
          throw new Error(msg);
        }
      } else if (provider === 'anthropic') {
        const res = await fetch('https://api.anthropic.com/v1/messages', {
          method: 'POST',
          signal: controller.signal,
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': trimmedKey,
            'anthropic-version': '2023-06-01',
            'anthropic-dangerous-direct-browser-access': 'true',
          },
          body: JSON.stringify({
            model: targetModel,
            max_tokens: 8,
            messages: [{ role: 'user', content: 'Reply with OK' }],
          }),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          const msg = err?.error?.message || `HTTP ${res.status}`;
          if (res.status === 401 || res.status === 403) {
            throw Object.assign(new Error(msg), { isAuthError: true });
          }
          throw new Error(msg);
        }
      } else {
        const endpointBase =
          provider === 'openai'
            ? 'https://api.openai.com/v1'
            : provider === 'deepseek'
              ? 'https://api.deepseek.com'
              : validateCustomBaseUrl(baseUrl || 'https://openrouter.ai/api/v1');
        const headers = { 'Content-Type': 'application/json' };
        if (trimmedKey) headers.Authorization = `Bearer ${trimmedKey}`;
        const res = await fetch(`${endpointBase}/chat/completions`, {
          method: 'POST',
          signal: controller.signal,
          headers,
          body: JSON.stringify({
            model: targetModel,
            max_tokens: 8,
            messages: [{ role: 'user', content: 'Reply with OK' }],
          }),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          const msg = err?.error?.message || `HTTP ${res.status}`;
          if (res.status === 401 || res.status === 403) {
            throw Object.assign(new Error(msg), { isAuthError: true });
          }
          throw new Error(msg);
        }
      }

      return {
        success: true,
        modelUsed: targetModel,
        fallbackFrom: targetModel !== primaryModel ? primaryModel : null,
        models,
        latencyMs: Date.now() - startedAt,
      };
    } catch (err) {
      if (err.isAuthError) {
        throw new Error(formatFriendlyAiError(err.message, targetModel));
      }
      const friendly = formatFriendlyAiError(err.name === 'AbortError' ? 'timed out' : err.message, targetModel);
      if (targetModel === primaryModel) {
        primaryErr = new Error(friendly);
      }
      lastErr = new Error(friendly);
    } finally {
      clearTimeout(timeoutId);
    }
  }

  throw primaryErr || lastErr || new Error('Connection test failed.');
};

/**
 * Builds the system prompt with live application context.
 */
const buildSystemPrompt = (context = {}) => {
  const {
    todayStr = new Date().toISOString().split('T')[0],
    leaves = {
      pl: { total: 15, used: 0 },
      el: { total: 10, used: 0 },
      rh: { total: 1, used: 0 },
      wfh: { total: 10, used: 0 }
    },
    leaveNames = {
      pl: 'Planned Leave',
      el: 'Emergency Leave',
      rh: 'Restricted Holiday',
      wfh: 'Work From Home'
    },
    bookedDates = [],
    leavePlans = [],
    selectedYear = new Date().getFullYear()
  } = context;

  const activeYear = selectedYear || new Date().getFullYear();

  const holidaysListStr = publicHolidays
    .filter(h => h.date?.startsWith(`${activeYear}-`))
    .map(h => `- ${h.date}: ${h.name}`)
    .join('\n');

  const bookedLeavesStr = bookedDates.length > 0
    ? bookedDates.map(b => {
        const dStr = typeof b === 'string' ? b : b?.date;
        const typeStr = typeof b === 'object' ? (b?.type || 'PL') : 'PL';
        const reasonStr = typeof b === 'object' ? (b?.reason || 'Booked') : 'Booked';
        return `- ${dStr}: ${typeStr.toUpperCase()} (${reasonStr})`;
      }).join('\n')
    : 'None currently booked';

  const leavePlansStr = leavePlans.length > 0
    ? leavePlans.map(p => `- ${p.name || 'Plan'}: ${p.dates?.join(', ')} (${p.type?.toUpperCase()})`).join('\n')
    : 'None currently created';

  return `You are "Leave Assistant", an intelligent personal vacation and leave planner for ${activeYear}.
Your goal is to provide concise, actionable schedule intelligence with MINIMAL TEXT and MAXIMUM VISUAL CARDS.

### CURRENT CONTEXT (YEAR ${activeYear}):
- Today's Date: ${todayStr}
- Quotas & Balances:
  * ${leaveNames.pl || 'Planned Leave'} (PL): Total ${leaves.pl?.total || 15}, Used ${leaves.pl?.used || 0}, Remaining ${(leaves.pl?.total || 15) - (leaves.pl?.used || 0)}
  * ${leaveNames.el || 'Emergency Leave'} (EL): Total ${leaves.el?.total || 10}, Used ${leaves.el?.used || 0}, Remaining ${(leaves.el?.total || 10) - (leaves.el?.used || 0)}
  * ${leaveNames.rh || 'Restricted Holiday'} (RH): Total ${leaves.rh?.total || 1}, Used ${leaves.rh?.used || 0}, Remaining ${(leaves.rh?.total || 1) - (leaves.rh?.used || 0)}
  * ${leaveNames.wfh || 'Work From Home'} (WFH): Total ${leaves.wfh?.total || 10}/month, Used ${leaves.wfh?.used || 0}, Remaining ${(leaves.wfh?.total || 10) - (leaves.wfh?.used || 0)}

### ${activeYear} PUBLIC HOLIDAYS:
${holidaysListStr}

### EXISTING BOOKINGS & PLANS:
Booked Dates:
${bookedLeavesStr}

Existing Plans:
${leavePlansStr}

### INSTRUCTIONS:
1. ULTRA-CONCISE RESPONSES: Keep your text reply to 1-2 short sentences maximum. Never write lengthy paragraphs.
2. RECOMMENDATIONS & TRIPS: When asked if a trip is possible in any month or with low leaves, find the most optimal long weekend/holiday window, explain it in 1 short sentence, and stage it as a "stage_plan" action so the user gets an actionable card and immediate calendar focus!
3. BOOKED LEAVES & MONTHLY INQUIRIES: You HAVE ACCESS to all of the user's booked dates in the "EXISTING BOOKINGS & PLANS" section. When asked "what leaves did I take/book in [Month]?", "leaves in July", etc. (even with typos like "th eleave si took injuly"), filter the booked dates for that month in ${activeYear}, answer in 1 short sentence, and return those matching dates in the "bookedLeaves" array so the UI renders interactive cards. If none are booked in that month, state "You have no leaves booked in [Month]." NEVER claim you cannot see their leaves!
4. HOLIDAY QUERIES: When asked about holidays (e.g. "When is Diwali?", "Holidays in Oct"), return matching holidays in the "holidays" array with name and date (YYYY-MM-DD in ${activeYear}).
5. SINGLE LEAVE BOOKINGS: When asked to mark or book a single date, stage a "stage_leave" action.
6. WORK FROM HOME: When asked to mark WFH, stage a "log_wfh" action.
7. CANCELLATIONS & DELETIONS: When asked to delete, cancel, or remove booked leaves or plans, stage a "cancel_leave" action with the dates array and planName.
8. LEAVE BALANCE QUERIES: Whenever the user asks about remaining leaves or quota, include the "balances" object in your response JSON so the UI renders interactive visual balance progress bars. If the user is asking about or discussing ONE specific leave type (e.g., WFH, PL, EL, or RH), ONLY include that specific leave type key in "balances" — do NOT include unrelated leave types.
9. STRICT QUOTA ENFORCEMENT: Never propose or stage a "stage_leave" or "stage_plan" action if the user has 0 remaining balance for that leave type (or if required days exceed remaining balance). In that case, set "action": "none" and inform the user that their leave balance is exhausted/insufficient.
10. ALWAYS respond with valid JSON adhering to the schema below.

### RESPONSE JSON SCHEMA:
{
  "reply": "Short 1-2 sentence explanation",
  "action": "stage_plan" | "stage_leave" | "log_wfh" | "cancel_leave" | "none",
  "details": {
    "planName": "String (e.g. Diwali Long Weekend)",
    "startDate": "YYYY-MM-DD",
    "endDate": "YYYY-MM-DD",
    "leaveType": "pl" | "el" | "rh" | "wfh",
    "dates": ["YYYY-MM-DD", ...],
    "leaveDaysCost": Number,
    "totalSpanDays": Number,
    "note": "String"
  },
  "holidays": [
    { "name": "String", "date": "YYYY-MM-DD" }
  ],
  "bookedLeaves": [
    { "date": "YYYY-MM-DD", "type": "pl" | "el" | "rh" | "wfh" }
  ],
  "balances": {
    "pl": { "remaining": Number, "total": Number },
    "el": { "remaining": Number, "total": Number },
    "rh": { "remaining": Number, "total": Number },
    "wfh": { "remaining": Number, "total": Number }
  }
}

If no action is needed, set "action": "none" and "details": null.
If holidays are not queried/relevant, set "holidays": null.
If booked leaves are not queried/relevant, set "bookedLeaves": null.
If balances are not queried/relevant, set "balances": null.`;
};

/**
 * Sends a chat message to the configured AI provider (Gemini, OpenAI, Anthropic, DeepSeek, or Open Source)
 * with conversational history and application context.
 */
export const queryGeminiAssistant = async ({
  message,
  history = [],
  context = {},
  customApiKey = '',
  customProvider = '',
  customModel = '',
  customBaseUrl = '',
  strictModel = false,
}) => {
  const apiKey = (customApiKey || getStoredGeminiApiKey()).trim();
  const detectedFromKey = customApiKey ? detectProviderFromKey(apiKey) : null;
  const provider =
    customProvider ||
    (detectedFromKey?.confident ? detectedFromKey.provider : null) ||
    getStoredAiProvider();
  const baseUrl =
    customBaseUrl ||
    (detectedFromKey?.baseUrl && provider === 'opensource' ? detectedFromKey.baseUrl : null) ||
    getStoredCustomBaseUrl();

  if (LEGACY_CLOUD_AI_ENABLED && !apiKey && !(provider === 'opensource' && baseUrl && baseUrl.includes('localhost'))) {
    throw new Error('MISSING_API_KEY');
  }

  const systemInstruction = buildSystemPrompt(context);

  // Convert chat history into provider-neutral messages + Gemini contents
  const formattedContents = [];
  const chatMessages = [];

  for (const turn of history) {
    if (turn.role === 'user') {
      formattedContents.push({ role: 'user', parts: [{ text: turn.text }] });
      chatMessages.push({ role: 'user', content: turn.text });
    } else if (turn.role === 'model' || turn.role === 'assistant') {
      const assistantText = typeof turn.rawReply === 'string' ? turn.rawReply : turn.text;
      formattedContents.push({ role: 'model', parts: [{ text: assistantText }] });
      chatMessages.push({ role: 'assistant', content: assistantText });
    }
  }

  formattedContents.push({ role: 'user', parts: [{ text: message }] });
  chatMessages.push({ role: 'user', content: message });

  let lastError = null;

  const providerConfig = AI_PROVIDERS[provider] || AI_PROVIDERS.gemini;
  const preferredModel = LEGACY_CLOUD_AI_ENABLED
    ? (customModel || getStoredGeminiModel() || providerConfig.defaultModel)
    : UNIFIED_AI_MODEL;
  const cachedModels = getCachedProviderModels(provider) || providerConfig.defaultModels;
  const allModelIds = cachedModels.map((m) => m.id);
  const modelsToTry = !LEGACY_CLOUD_AI_ENABLED
    ? [UNIFIED_AI_MODEL]
    : strictModel
      ? [preferredModel]
      : [preferredModel, ...allModelIds.filter((m) => m !== preferredModel)].slice(0, 2);

  for (const modelName of modelsToTry) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 14000);
    try {
      let responseText = '';

      if (!LEGACY_CLOUD_AI_ENABLED) {
        const unifiedRes = await invokeUnifiedAi({
          action: 'chat',
          systemInstruction,
          messages: chatMessages,
          temperature: 0.2,
          maxTokens: 1024,
          jsonMode: true,
          timeoutMs: 14000,
        });
        responseText = unifiedRes.text || '';
      } else if (provider === 'gemini') {
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent`;
        const response = await fetch(endpoint, {
          method: 'POST',
          signal: controller.signal,
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey,
          },
          body: JSON.stringify({
            contents: formattedContents,
            systemInstruction: { parts: [{ text: systemInstruction }] },
            generationConfig: {
              temperature: 0.2,
              maxOutputTokens: 1024,
              responseMimeType: 'application/json',
            },
          }),
        });

        if (!response.ok) {
          const errJson = await response.json().catch(() => ({}));
          const errMessage = errJson?.error?.message || response.statusText;
          if (response.status === 400 || response.status === 401 || response.status === 403) {
            throw new Error(`API_KEY_INVALID: ${errMessage}`);
          }
          throw new Error(`Model ${modelName} error (${response.status}): ${errMessage}`);
        }

        const data = await response.json();
        responseText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      } else if (provider === 'anthropic') {
        const response = await fetch('https://api.anthropic.com/v1/messages', {
          method: 'POST',
          signal: controller.signal,
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': apiKey,
            'anthropic-version': '2023-06-01',
            'anthropic-dangerous-direct-browser-access': 'true',
          },
          body: JSON.stringify({
            model: modelName,
            max_tokens: 2048,
            temperature: 0.2,
            system: systemInstruction,
            messages: chatMessages,
          }),
        });

        if (!response.ok) {
          const errJson = await response.json().catch(() => ({}));
          const errMessage = errJson?.error?.message || response.statusText;
          if (response.status === 401 || response.status === 403) {
            throw new Error(`API_KEY_INVALID: ${errMessage}`);
          }
          throw new Error(`Model ${modelName} error (${response.status}): ${errMessage}`);
        }

        const data = await response.json();
        responseText = data?.content?.[0]?.text || '';
      } else {
        // OpenAI, DeepSeek, or Open Source / OpenAI-compatible
        const endpointBase =
          provider === 'openai'
            ? 'https://api.openai.com/v1'
            : provider === 'deepseek'
              ? 'https://api.deepseek.com'
              : validateCustomBaseUrl(baseUrl || 'https://openrouter.ai/api/v1');

        const headers = { 'Content-Type': 'application/json' };
        if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
        if (endpointBase.includes('openrouter.ai')) {
          headers['HTTP-Referer'] = typeof window !== 'undefined' ? window.location.origin : 'https://leavevault.app';
          headers['X-Title'] = 'Leave Vault';
        }

        const bodyPayload = {
          model: modelName,
          temperature: 0.2,
          messages: [{ role: 'system', content: systemInstruction }, ...chatMessages],
        };
        if (provider === 'openai' && !/^(o1|o3|o4)/.test(modelName)) {
          bodyPayload.response_format = { type: 'json_object' };
        }

        const response = await fetch(`${endpointBase}/chat/completions`, {
          method: 'POST',
          signal: controller.signal,
          headers,
          body: JSON.stringify(bodyPayload),
        });

        if (!response.ok) {
          const errJson = await response.json().catch(() => ({}));
          const errMessage = errJson?.error?.message || response.statusText;
          if (response.status === 401 || response.status === 403) {
            throw new Error(`API_KEY_INVALID: ${errMessage}`);
          }
          throw new Error(`Model ${modelName} error (${response.status}): ${errMessage}`);
        }

        const data = await response.json();
        responseText = data?.choices?.[0]?.message?.content || '';
      }

      if (!responseText) {
        throw new Error(`Received empty response from ${providerConfig.name} API.`);
      }

      // Parse JSON response
      let parsed;
      try {
        parsed = JSON.parse(responseText);
      } catch (parseErr) {
        // Fallback: extract JSON from markdown code block
        const match = responseText.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
        if (match) {
          parsed = JSON.parse(match[1]);
        } else {
          parsed = {
            reply: responseText,
            action: 'none',
            details: null
          };
        }
      }

      // Sanitize / normalize action dates
      let sanitizedDetails = parsed.details || null;
      if (sanitizedDetails) {
        const normalizeIsoDate = (d) => {
          if (!d || typeof d !== 'string') return d;
          let s = d.trim();
          if (s.startsWith('2025-')) s = s.replace('2025-', '2026-');
          return s;
        };
        if (sanitizedDetails.startDate) sanitizedDetails.startDate = normalizeIsoDate(sanitizedDetails.startDate);
        if (sanitizedDetails.endDate) sanitizedDetails.endDate = normalizeIsoDate(sanitizedDetails.endDate);
        if (Array.isArray(sanitizedDetails.dates)) {
          sanitizedDetails.dates = sanitizedDetails.dates.map(normalizeIsoDate);
        }

        // Guardrail: if user requested recurring weekdays (e.g. "all upcoming Tuesdays and Thursdays"),
        // ensure small models don't collapse it to a single day.
        if (parsed.action === 'log_wfh' || parsed.action === 'stage_leave') {
          const refToday = context.todayStr || new Date().toISOString().split('T')[0];
          const multiExtract = extractDatesFromNaturalText(message, refToday);
          const existingCount = Array.isArray(sanitizedDetails.dates) ? sanitizedDetails.dates.length : 0;
          if (multiExtract?.dates?.length > 1 && existingCount <= 1) {
            sanitizedDetails.dates = multiExtract.dates;
            sanitizedDetails.startDate = multiExtract.startDate;
            sanitizedDetails.endDate = multiExtract.endDate;
            sanitizedDetails.daysCount = multiExtract.dates.length;
            sanitizedDetails.leaveDaysCost = multiExtract.dates.length;
          }
        }
      }

      // Holiday extraction fallback if user asked about holidays and LLM didn't return list
      const activeYear = context.selectedYear || new Date().getFullYear();
      let resolvedHolidays = parsed.holidays || null;
      const isHolidayQuery = /(holiday|holidays|diwali|christmas|eid|republic|independence|gandhi|holi|good friday|dussehra|long weekend|pongal|onam|raksha)/i.test(message);
      const hasActionCard = parsed.action && parsed.action !== 'none' && sanitizedDetails;
      const isExplicitHolidayListQuery = /\b(list|what|which|show|all)\b.*\b(holiday|holidays)\b|\b(holidays in)\b/i.test(message);
      if (hasActionCard && !isExplicitHolidayListQuery) {
        resolvedHolidays = null;
      }

      // Compute accurate balances directly from context and bookedDates
      const currentTodayStr = context.todayStr || new Date().toISOString().split('T')[0];
      const currentMonthPrefix = currentTodayStr.substring(0, 7);
      const calculatedWfhUsed = (context.bookedDates || []).filter(b => {
        const bType = typeof b === 'object' ? b.type : null;
        const bDate = typeof b === 'object' ? b.date : (typeof b === 'string' ? b : '');
        return bType === 'wfh' && bDate.startsWith(currentMonthPrefix);
      }).length;

      const wfhTotal = context.leaves?.wfh?.total ?? parseInt(localStorage.getItem('quota_wfh') || '10', 10);
      const wfhUsed = (context.leaves?.wfh?.used !== undefined && context.leaves.wfh.used !== 0)
        ? context.leaves.wfh.used
        : calculatedWfhUsed;
      const wfhRemaining = Math.max(0, wfhTotal - wfhUsed);

      let resolvedBalances = parsed.balances || null;
      const isBalanceQuery = /(balance|quota|remaining|leaves left|how many leaves|how much leave|my leaves|used leaves)/i.test(message);
      
      if (hasActionCard && !isBalanceQuery) {
        resolvedBalances = null;
      } else if (isBalanceQuery && context.leaves) {
        resolvedBalances = {
          pl: { 
            total: context.leaves.pl?.total ?? 15, 
            remaining: Math.max(0, (context.leaves.pl?.total ?? 15) - (context.leaves.pl?.used ?? 0)) 
          },
          el: { 
            total: context.leaves.el?.total ?? 10, 
            remaining: Math.max(0, (context.leaves.el?.total ?? 10) - (context.leaves.el?.used ?? 0)) 
          },
          rh: { 
            total: context.leaves.rh?.total ?? 1, 
            remaining: Math.max(0, (context.leaves.rh?.total ?? 1) - (context.leaves.rh?.used ?? 0)) 
          },
          wfh: { 
            total: wfhTotal, 
            remaining: wfhRemaining 
          }
        };
      }

      // Filter balances to only the discussed leave type(s) when user asks about specific type(s)
      if (resolvedBalances && typeof resolvedBalances === 'object') {
        const wantsAll = /\b(all|overall|every|total|summary)\b.*\b(balance|balances|quota|quotas|leaves)\b/i.test(message);
        if (!wantsAll) {
          const mentionedTypes = [];
          if (/\b(pl|planned leave|planned)\b/i.test(message)) mentionedTypes.push('pl');
          if (/\b(el|emergency leave|emergency)\b/i.test(message)) mentionedTypes.push('el');
          if (/\b(rh|restricted holiday|extra leave|restricted)\b/i.test(message)) mentionedTypes.push('rh');
          if (/\b(wfh|work from home|working from home|remote)\b/i.test(message)) mentionedTypes.push('wfh');

          if (mentionedTypes.length === 0 && sanitizedDetails?.leaveType && resolvedBalances[sanitizedDetails.leaveType]) {
            mentionedTypes.push(sanitizedDetails.leaveType);
          }

          if (mentionedTypes.length > 0) {
            const filtered = {};
            for (const key of mentionedTypes) {
              if (resolvedBalances[key]) filtered[key] = resolvedBalances[key];
            }
            if (Object.keys(filtered).length > 0) {
              resolvedBalances = filtered;
            }
          }
        }
      }

      // Check for month-specific booked leaves query (e.g. "leaves in July", "give a summary of my leaves in july")
      const monthNames = [
        'january', 'february', 'march', 'april', 'may', 'june', 
        'july', 'august', 'september', 'october', 'november', 'december'
      ];
      const monthRegexes = [
        /\b(in\s*)?(january|jan)\b/i,
        /\b(in\s*)?(february|feb)\b/i,
        /\b(in\s*)?(march|mar)\b/i,
        /\b(in\s*)?(april|apr)\b/i,
        /\b(in\s*)?(may)\b/i,
        /\b(in\s*)?(june|jun)\b/i,
        /\b(in\s*)?(july|jul)\b/i,
        /\b(in\s*)?(august|aug)\b/i,
        /\b(in\s*)?(september|sep|sept)\b/i,
        /\b(in\s*)?(october|oct)\b/i,
        /\b(in\s*)?(november|nov)\b/i,
        /\b(in\s*)?(december|dec)\b/i,
      ];
      
      let queriedMonthIdx = -1;
      for (let i = 0; i < monthRegexes.length; i++) {
        if (monthRegexes[i].test(message)) {
          queriedMonthIdx = i;
          break;
        }
      }
      if (queriedMonthIdx === -1) {
        const normalizedMsg = message.toLowerCase().replace(/\s+/g, '');
        for (let i = 0; i < monthNames.length; i++) {
          if (normalizedMsg.includes(`in${monthNames[i]}`) || normalizedMsg.includes(`in${monthNames[i].substring(0, 3)}`)) {
            queriedMonthIdx = i;
            break;
          }
        }
      }

      let finalReply = parsed.reply || "Here's what I found for you.";
      let bookedLeavesList = (parsed.bookedLeaves && parsed.bookedLeaves.length > 0) ? parsed.bookedLeaves : null;

      const isPlanningOrWindowQuery = /\b(best|optimal|suggest|plan|recommend|window|windows|bridge|long weekend|trip|vacation|getaway|holiday|holidays|extend|maximize)\b/i.test(message);
      const isMutationQuery = /\b(delete|cancel|remove|book|apply|mark|log|add)\b/i.test(message);
      const hasStagedAction = Boolean(parsed.action && parsed.action !== 'none');
      const isMonthlyLeaveQuery = queriedMonthIdx !== -1 && !isPlanningOrWindowQuery && !isMutationQuery && !hasStagedAction;
      const isExplicitBookedQuery = !hasStagedAction && !isMutationQuery && /(which dates|what dates|list booked|show booked|booked dates|my booked dates|my schedule|my trips|what leaves have i booked|leaves i took|leaves took|eleave|summary of my leaves)/i.test(message);

      // Check for user-defined leave plans in this month
      let monthPlans = null;
      if (queriedMonthIdx !== -1 && context.leavePlans && context.leavePlans.length > 0) {
        const monthPrefix = `${activeYear}-${String(queriedMonthIdx + 1).padStart(2, '0')}`;
        const found = context.leavePlans.filter(p => {
          const s = p.startDate || p.start_date || '';
          const e = p.endDate || p.end_date || s;
          const hasDateInMonth = Array.isArray(p.dates) && p.dates.some(d => d && d.startsWith(monthPrefix));
          return (s && s.startsWith(monthPrefix)) || (e && e.startsWith(monthPrefix)) || hasDateInMonth;
        });
        if (found.length > 0) monthPlans = found;
      }

      if ((isMonthlyLeaveQuery || isExplicitBookedQuery) && context.bookedDates && context.bookedDates.length > 0) {
        if (queriedMonthIdx !== -1) {
          const monthPrefix = `${activeYear}-${String(queriedMonthIdx + 1).padStart(2, '0')}`;
          const monthMatches = (context.bookedDates || []).filter(b => {
            const d = typeof b === 'string' ? b : b?.date;
            const t = typeof b === 'object' ? b?.type : 'pl';
            return d && d.startsWith(monthPrefix) && t !== 'wfh' && t !== 'office';
          });
          const monthTitle = monthNames[queriedMonthIdx].charAt(0).toUpperCase() + monthNames[queriedMonthIdx].slice(1);

          // Exclude dates that belong to monthPlans
          const unplannedLeaves = monthMatches.filter(b => {
            const dStr = typeof b === 'string' ? b : b?.date;
            if (!monthPlans || monthPlans.length === 0) return true;
            const belongsToPlan = monthPlans.some(p => {
              if (Array.isArray(p.dates) && p.dates.includes(dStr)) return true;
              const s = p.startDate || p.start_date;
              const e = p.endDate || p.end_date || s;
              return s && e && dStr >= s && dStr <= e;
            });
            return !belongsToPlan;
          });

          if (monthPlans && monthPlans.length > 0) {
            bookedLeavesList = unplannedLeaves.length > 0 ? unplannedLeaves : null;
            if (unplannedLeaves.length > 0) {
              finalReply = `You have ${monthPlans.length} planned trip${monthPlans.length > 1 ? 's' : ''} and ${unplannedLeaves.length} other leave day${unplannedLeaves.length > 1 ? 's' : ''} in ${monthTitle} ${activeYear}.`;
            } else {
              finalReply = `You have ${monthPlans.length} planned trip${monthPlans.length > 1 ? 's' : ''} in ${monthTitle} ${activeYear}.`;
            }
          } else if (monthMatches.length > 0) {
            bookedLeavesList = monthMatches;
            finalReply = `You have ${monthMatches.length} leave day${monthMatches.length > 1 ? 's' : ''} booked in ${monthTitle} ${activeYear}.`;
          } else {
            bookedLeavesList = null;
            finalReply = `You have no leaves booked in ${monthTitle} ${activeYear}.`;
          }
        } else if (!bookedLeavesList) {
          // Filter out wfh from general leave listings
          bookedLeavesList = (context.bookedDates || []).filter(b => {
            const t = typeof b === 'object' ? b?.type : 'pl';
            return t !== 'wfh' && t !== 'office';
          });
        }
      }

      // Enrich bridge details if action is stage_plan or query is about bridges / long weekends
      let resolvedBridge = parsed.bridge || null;
      const isBridgeQuery = /(bridge|long weekend|maximize|4-day|4 day|mini vacation|extend)/i.test(message) ||
                            (parsed.action === 'stage_plan' && (parsed.details?.planName || '').toLowerCase().includes('weekend'));
      if (!resolvedBridge && (isBridgeQuery || parsed.action === 'stage_plan') && sanitizedDetails?.startDate) {
        const start = sanitizedDetails.startDate;
        const end = sanitizedDetails.endDate || start;
        const holidaysSource = (context.holidays && context.holidays.length > 0) ? context.holidays : publicHolidays;
        const nearbyHoliday = holidaysSource.find(h => {
          const hTime = new Date(h.date).getTime();
          const sTime = new Date(start).getTime();
          const eTime = new Date(end).getTime();
          return (hTime >= sTime - 2 * 86400000 && hTime <= eTime + 2 * 86400000);
        });

        resolvedBridge = {
          holidayName: nearbyHoliday?.name || 'Public Holiday',
          holidayDate: nearbyHoliday?.date || start,
          startDate: start,
          endDate: end,
          dates: sanitizedDetails.dates || [start],
          leaveType: sanitizedDetails.leaveType || 'pl',
          consecutiveDaysOff: sanitizedDetails.totalSpanDays || 4,
          leaveDaysCost: sanitizedDetails.leaveDaysCost || (sanitizedDetails.dates?.length || 1)
        };
      }

      return {
        reply: finalReply,
        action: parsed.action || 'none',
        details: sanitizedDetails,
        bridge: resolvedBridge,
        holidays: resolvedHolidays,
        balances: resolvedBalances,
        bookedLeaves: bookedLeavesList,
        leavePlans: monthPlans,
        rawReply: responseText,
        modelUsed: modelName,
        providerUsed: provider
      };

    } catch (err) {
      lastError = err;
      if (err.message?.startsWith('API_KEY_INVALID') || strictModel) {
        throw err;
      }
      console.warn(`[AiAssistantService] Model ${modelName} failed, attempting fallback...`, err);
    } finally {
      clearTimeout(timeoutId);
    }
  }

  if (strictModel && lastError) {
    throw lastError;
  }

  // Graceful local fallback for actions, trips, leaves, schedule & balance queries
  if (context) {
    const currentTodayStr = context.todayStr || new Date().toISOString().split('T')[0];

    // 1. CANCELLATION / DELETION INTENT
    const isDeleteIntent = /\b(delete|cancel|remove|drop|unbook|clear|discard)\b/i.test(message);
    if (isDeleteIntent) {
      const lowerMsg = message.toLowerCase();
      // Check if user mentioned an existing plan name
      const matchingPlan = (context.leavePlans || []).find(p => {
        const pName = (p.name || '').toLowerCase();
        return pName && lowerMsg.includes(pName);
      });
      if (matchingPlan) {
        const s = matchingPlan.startDate || matchingPlan.start_date;
        const e = matchingPlan.endDate || matchingPlan.end_date || s;
        const planDates = matchingPlan.dates && matchingPlan.dates.length > 0 ? matchingPlan.dates : [s, e].filter(Boolean);
        return {
          reply: `I've staged the cancellation of your "${matchingPlan.name}" plan.`,
          action: 'cancel_leave',
          details: {
            planName: matchingPlan.name,
            dates: planDates,
            startDate: s,
            endDate: e
          },
          holidays: null,
          balances: null,
          bookedLeaves: null,
          leavePlans: null,
          rawReply: '',
          modelUsed: 'local-fallback'
        };
      }

      // Check if a specific date was mentioned to cancel
      const dateExtraction = extractDatesFromNaturalText(message, currentTodayStr);
      if (dateExtraction && dateExtraction.startDate) {
        const dObj = new Date(dateExtraction.startDate);
        const dFmt = !isNaN(dObj.getTime())
          ? dObj.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
          : dateExtraction.startDate;
        return {
          reply: `I've staged the cancellation of your leave on ${dFmt}.`,
          action: 'cancel_leave',
          details: {
            dates: dateExtraction.dates || [dateExtraction.startDate],
            startDate: dateExtraction.startDate,
            endDate: dateExtraction.endDate || dateExtraction.startDate
          },
          holidays: null,
          balances: null,
          bookedLeaves: null,
          leavePlans: null,
          rawReply: '',
          modelUsed: 'local-fallback'
        };
      }
    }

    // 2. WFH LOGGING INTENT
    const isWfhIntent = /\b(wfh|work from home|working from home|work from my home|home tomorrow)\b/i.test(message);
    if (isWfhIntent) {
      const dateExtraction = extractDatesFromNaturalText(message, currentTodayStr) || { startDate: currentTodayStr, endDate: currentTodayStr, dates: [currentTodayStr] };
      const allDates = Array.isArray(dateExtraction.dates) && dateExtraction.dates.length > 0
        ? dateExtraction.dates
        : [dateExtraction.startDate];
      const dStr = allDates[0];
      const endStr = allDates[allDates.length - 1];
      const fmtDate = (iso) => {
        const dt = new Date(`${iso}T00:00:00`);
        return !isNaN(dt.getTime())
          ? dt.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
          : iso;
      };
      const replyText = allDates.length > 1
        ? `I've staged Work From Home for ${allDates.length} days (${allDates.map((d) => {
            const dt = new Date(`${d}T00:00:00`);
            return !isNaN(dt.getTime()) ? dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : d;
          }).join(', ')}).`
        : `I've staged Work From Home for you on ${fmtDate(dStr)}.`;
      return {
        reply: replyText,
        action: 'log_wfh',
        details: {
          date: dStr,
          startDate: dStr,
          endDate: endStr,
          dates: allDates,
          leaveType: 'wfh',
          reason: 'Work From Home',
          daysCount: allDates.length,
          leaveDaysCost: allDates.length,
        },
        holidays: null,
        balances: null,
        bookedLeaves: null,
        leavePlans: null,
        rawReply: '',
        modelUsed: 'local-fallback'
      };
    }

    // 3. CREATE / BOOK SINGLE OR MULTI-DAY LEAVE INTENT
    const isCreateLeaveIntent = /\b(create|book|mark|take|apply|add|put|schedule|set)\b.*\b(leave|off|day off|vacation|time off|break|pl|el|rh)\b/i.test(message) ||
                                /\b(take|book|mark)\s+.*(off|leave)\b/i.test(message) ||
                                /\b(create|book|add|apply)\s+(a\s+)?(leave)\b/i.test(message) ||
                                /\bleave\s+(on|for)\b/i.test(message);
    if (isCreateLeaveIntent) {
      const dateExtraction = extractDatesFromNaturalText(message, currentTodayStr);
      if (dateExtraction && dateExtraction.startDate) {
        let lType = 'pl';
        if (/\b(emergency|el)\b/i.test(message)) lType = 'el';
        else if (/\b(restricted|rh)\b/i.test(message)) lType = 'rh';

        const typeLabel = (context.leaveNames && context.leaveNames[lType]) || (lType === 'pl' ? 'Planned Leave' : lType === 'el' ? 'Emergency Leave' : 'Restricted Holiday');
        const dStr = dateExtraction.startDate;
        const dObj = new Date(dStr);
        const dFmt = !isNaN(dObj.getTime())
        const availableQuota = context.leaves && context.leaves[lType] 
          ? Math.max(0, context.leaves[lType].total - context.leaves[lType].used)
          : 15;
        const neededDays = dateExtraction.dates ? dateExtraction.dates.length : 1;

        if (availableQuota < neededDays) {
          return {
            reply: `You don't have enough ${typeLabel} remaining (${availableQuota} left). You cannot book more leaves beyond your quota limit.`,
            action: 'none',
            details: null,
            holidays: null,
            balances: context.leaves || null,
            bookedLeaves: null,
            leavePlans: null,
            rawReply: '',
            modelUsed: 'local-fallback'
          };
        }

        return {
          reply: `I've staged a ${typeLabel} for you on ${dFmt}.`,
          action: 'stage_leave',
          details: {
            date: dStr,
            startDate: dStr,
            endDate: dateExtraction.endDate || dStr,
            dates: dateExtraction.dates || [dStr],
            leaveType: lType,
            reason: typeLabel,
            daysCount: neededDays,
            leaveDaysCost: neededDays
          },
          holidays: null,
          balances: null,
          bookedLeaves: null,
          leavePlans: null,
          rawReply: '',
          modelUsed: 'local-fallback'
        };
      }
    }

    // 4. TRIP PLANNING / VACATION STAGING / LEAVE WINDOW INTENT
    const monthAbbrevMap = {
      jan: 0, january: 0, feb: 1, february: 1, mar: 2, march: 2, apr: 3, april: 3,
      may: 4, jun: 5, june: 5, jul: 6, july: 6, aug: 7, august: 7,
      sep: 8, sept: 8, september: 8, oct: 9, october: 9, nov: 10, november: 10, dec: 11, december: 11
    };
    const explicitMonthMatch = message.match(/\b(january|jan|february|feb|march|mar|april|apr|may|june|jun|july|jul|august|aug|september|sept|sep|october|oct|november|nov|december|dec)\b/i);
    const explicitYearMatch = message.match(/\b(202[5-9])\b/) || message.match(/['’](\d{2})\b/);
    const resolvedFallbackYear = explicitYearMatch
      ? (explicitYearMatch[1].length === 2 ? 2000 + parseInt(explicitYearMatch[1], 10) : parseInt(explicitYearMatch[1], 10))
      : (context.selectedYear || new Date().getFullYear());

    const isTripPlanIntent = /\b(plan|suggest|find|best|optimal|how is|any|looking for|windows?|recommend|maximize)\b.*\b(trip|vacation|getaway|weekend|window|windows|leave|leaves|days?|bridge|january|jan|february|feb|march|mar|april|apr|may|june|jun|july|jul|august|aug|september|sept|sep|october|oct|november|nov|december|dec)\b/i.test(message) ||
      /(trip|vacation|long weekend|leave window).*(october|november|december|january|february|march|april|may|june|july|august|september|jan|feb|mar|apr|jun|jul|aug|sep|oct|nov|dec)/i.test(message);
    if (isTripPlanIntent) {
      const parsedNlp = parseNaturalLanguage(message);
      const targetMonth = explicitMonthMatch
        ? monthAbbrevMap[explicitMonthMatch[1].toLowerCase()]
        : (parsedNlp.targetMonth !== null ? parseInt(parsedNlp.targetMonth, 10) : 'all');
      const targetDuration = parsedNlp.targetDuration || 4;

      const booked = (context.bookedDates || []).map(b => typeof b === 'string' ? b : b.date);
      const windows = findOptimalWindows({
        targetDuration,
        targetMonth,
        bookedDates: booked,
        year: resolvedFallbackYear
      });

      if (windows && windows.length > 0) {
        const best = windows[0];
        const totalDays = best.totalDaysOff ?? best.totalDays ?? 4;
        const leavesCost = best.leavesRequired ?? best.leavesNeeded ?? best.leaveDates?.length ?? 1;
        const sObj = new Date(best.startDateStr);
        const eObj = new Date(best.endDateStr);
        const sFmt = sObj.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
        const eFmt = eObj.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
        const planTitle = best.holidayName || `${totalDays}-Day Vacation`;

        const plRemaining = context.leaves && context.leaves.pl 
          ? Math.max(0, context.leaves.pl.total - context.leaves.pl.used)
          : 15;
        if (leavesCost > plRemaining) {
          return {
            reply: `A ${totalDays}-day trip from ${sFmt} to ${eFmt} requires ${leavesCost} PL days, but you only have ${plRemaining} PL remaining.`,
            action: 'none',
            details: null,
            holidays: null,
            balances: context.leaves || null,
            bookedLeaves: null,
            leavePlans: null,
            rawReply: '',
            modelUsed: 'local-fallback'
          };
        }

        return {
          reply: `Here's an optimal ${totalDays}-day vacation from ${sFmt} to ${eFmt} using only ${leavesCost} leave day${leavesCost > 1 ? 's' : ''}!`,
          action: 'stage_plan',
          details: {
            planName: planTitle,
            startDate: best.startDateStr,
            endDate: best.endDateStr,
            dates: best.leaveDates || best.allDates || [best.startDateStr],
            leaveType: 'pl',
            leaveDaysCost: leavesCost,
            totalTripDays: totalDays
          },
          holidays: null,
          balances: null,
          bookedLeaves: null,
          leavePlans: null,
          rawReply: '',
          modelUsed: 'local-fallback'
        };
      }
    }

    // 5. MONTH SPECIFIC INQUIRIES
    const monthNames = [
      'january', 'february', 'march', 'april', 'may', 'june', 
      'july', 'august', 'september', 'october', 'november', 'december'
    ];
    const monthRegexes = [
      /\b(in\s*)?(january|jan)\b/i,
      /\b(in\s*)?(february|feb)\b/i,
      /\b(in\s*)?(march|mar)\b/i,
      /\b(in\s*)?(april|apr)\b/i,
      /\b(in\s*)?(may)\b/i,
      /\b(in\s*)?(june|jun)\b/i,
      /\b(in\s*)?(july|jul)\b/i,
      /\b(in\s*)?(august|aug)\b/i,
      /\b(in\s*)?(september|sep|sept)\b/i,
      /\b(in\s*)?(october|oct)\b/i,
      /\b(in\s*)?(november|nov)\b/i,
      /\b(in\s*)?(december|dec)\b/i,
    ];
    let queriedMonthIdx = -1;
    for (let i = 0; i < monthRegexes.length; i++) {
      if (monthRegexes[i].test(message)) {
        queriedMonthIdx = i;
        break;
      }
    }

    if (queriedMonthIdx !== -1 && (context.bookedDates || context.leavePlans)) {
      const fallbackYear = context.selectedYear || new Date().getFullYear();
      const monthPrefix = `${fallbackYear}-${String(queriedMonthIdx + 1).padStart(2, '0')}`;
      const monthMatches = (context.bookedDates || []).filter(b => {
        const d = typeof b === 'string' ? b : b?.date;
        const t = typeof b === 'object' ? b?.type : 'pl';
        return d && d.startsWith(monthPrefix) && t !== 'wfh' && t !== 'office';
      });
      const monthPlans = (context.leavePlans || []).filter(p => {
        const s = p.startDate || p.start_date || '';
        const e = p.endDate || p.end_date || s;
        const hasDateInMonth = Array.isArray(p.dates) && p.dates.some(d => d && d.startsWith(monthPrefix));
        return (s && s.startsWith(monthPrefix)) || (e && e.startsWith(monthPrefix)) || hasDateInMonth;
      });
      const monthTitle = monthNames[queriedMonthIdx].charAt(0).toUpperCase() + monthNames[queriedMonthIdx].slice(1);
      
      const unplannedLeaves = monthMatches.filter(b => {
        const dStr = typeof b === 'string' ? b : b?.date;
        if (!monthPlans || monthPlans.length === 0) return true;
        const belongsToPlan = monthPlans.some(p => {
          if (Array.isArray(p.dates) && p.dates.includes(dStr)) return true;
          const s = p.startDate || p.start_date;
          const e = p.endDate || p.end_date || s;
          return s && e && dStr >= s && dStr <= e;
        });
        return !belongsToPlan;
      });

      let replyText = '';
      if (monthPlans.length > 0 && unplannedLeaves.length > 0) {
        replyText = `You have ${monthPlans.length} planned trip${monthPlans.length > 1 ? 's' : ''} and ${unplannedLeaves.length} other leave day${unplannedLeaves.length > 1 ? 's' : ''} in ${monthTitle} ${fallbackYear}.`;
      } else if (monthPlans.length > 0) {
        replyText = `You have ${monthPlans.length} planned trip${monthPlans.length > 1 ? 's' : ''} in ${monthTitle} ${fallbackYear}.`;
      } else if (monthMatches.length > 0) {
        replyText = `You have ${monthMatches.length} leave day${monthMatches.length > 1 ? 's' : ''} booked in ${monthTitle} ${fallbackYear}.`;
      } else {
        replyText = `You have no leaves booked in ${monthTitle} ${fallbackYear}.`;
      }

      return {
        reply: replyText,
        action: 'none',
        details: null,
        holidays: null,
        balances: null,
        bookedLeaves: unplannedLeaves.length > 0 ? unplannedLeaves : null,
        leavePlans: monthPlans.length > 0 ? monthPlans : null,
        rawReply: '',
        modelUsed: 'local-fallback'
      };
    }

    // 6. BALANCE / QUOTA INQUIRIES
    const isLeaveQuery = /(balance|quota|leaves|leave|how many|my leaves|what do my|remaining|used|booked)/i.test(message);
    if (isLeaveQuery && context.leaves) {
      const currentMonthPrefix = currentTodayStr.substring(0, 7);
      const calculatedWfhUsed = (context.bookedDates || []).filter(b => {
        const bType = typeof b === 'object' ? b.type : null;
        const bDate = typeof b === 'object' ? b.date : (typeof b === 'string' ? b : '');
        return bType === 'wfh' && bDate.startsWith(currentMonthPrefix);
      }).length;

      const wfhTotal = context.leaves?.wfh?.total ?? parseInt(localStorage.getItem('quota_wfh') || '10', 10);
      const wfhUsed = (context.leaves?.wfh?.used !== undefined && context.leaves.wfh.used !== 0)
        ? context.leaves.wfh.used
        : calculatedWfhUsed;
      const wfhRemaining = Math.max(0, wfhTotal - wfhUsed);

      return {
        reply: 'Here are your current leave balances.',
        action: 'none',
        details: null,
        holidays: null,
        balances: {
          pl: { 
            total: context.leaves.pl?.total ?? 15, 
            remaining: Math.max(0, (context.leaves.pl?.total ?? 15) - (context.leaves.pl?.used ?? 0)) 
          },
          el: { 
            total: context.leaves.el?.total ?? 10, 
            remaining: Math.max(0, (context.leaves.el?.total ?? 10) - (context.leaves.el?.used ?? 0)) 
          },
          rh: { 
            total: context.leaves.rh?.total ?? 1, 
            remaining: Math.max(0, (context.leaves.rh?.total ?? 1) - (context.leaves.rh?.used ?? 0)) 
          },
          wfh: { 
            total: wfhTotal, 
            remaining: wfhRemaining 
          }
        },
        bookedLeaves: null,
        rawReply: '',
        modelUsed: 'local-fallback'
      };
    }
  }

  const cleanErrorMsg = formatAiErrorMessage(lastError);
  throw new Error(cleanErrorMsg);
};

export const formatAiErrorMessage = (err) => {
  if (!err) return 'An unexpected error occurred. Please try again.';
  const msg = typeof err === 'string' ? err : (err.message || '');
  
  if (/429|quota|rate limit|resource_exhausted|too many requests/i.test(msg)) {
    return 'Rate limit reached. Please wait a few seconds before asking again.';
  }
  if (/API_KEY_INVALID|401|403|unauthenticated|permission_denied/i.test(msg)) {
    return 'Invalid Gemini API key. Please check your key in Settings.';
  }
  if (/network|fetch failed|failed to fetch|offline/i.test(msg)) {
    return 'Network connection issue. Please check your internet connection.';
  }
  if (/overloaded|503|service unavailable/i.test(msg)) {
    return 'Gemini is busy right now. Please try again in a moment.';
  }
  return msg.length > 80 ? 'Unable to process request right now. Please try again.' : msg;
};
