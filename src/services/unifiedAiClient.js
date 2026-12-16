/**
 * Unified AI Client (Edge-Proxied Open-Source Model)
 * Routes all app AI features (Assistant Chat, Optimizer AI, Holiday Extraction)
 * through the shared Supabase Edge Function `ai-proxy` so every user gets the
 * same model with zero client-side API key setup.
 */
import { supabase } from '../lib/supabase';

/**
 * Internal feature flag controlling the legacy client-side BYOK API system
 * (Gemini, OpenAI, Anthropic, DeepSeek, custom user keys).
 * Kept separate and disabled internally for now.
 */
export const LEGACY_CLOUD_AI_ENABLED = false;

export const UNIFIED_AI_MODEL =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_UNIFIED_AI_MODEL) ||
  'qwen/qwen3.8-27b';

export const UNIFIED_AI_MODEL_LABEL = 'Qwen 3.8 27B (Shared Open Source)';

const resolveProxyEndpoint = () => {
  const customOverride =
    typeof import.meta !== 'undefined' ? import.meta.env?.VITE_UNIFIED_AI_URL : '';
  if (customOverride && customOverride.trim()) {
    return customOverride.trim();
  }
  const supabaseUrl =
    (typeof import.meta !== 'undefined' && import.meta.env?.VITE_SUPABASE_URL) || '';
  if (!supabaseUrl || supabaseUrl.includes('placeholder.supabase.co')) {
    return '';
  }
  return `${supabaseUrl.replace(/\/+$/, '')}/functions/v1/ai-proxy`;
};

const getAuthHeaders = async () => {
  const anonKey =
    (typeof import.meta !== 'undefined' && import.meta.env?.VITE_SUPABASE_ANON_KEY) || '';
  let bearer = anonKey;
  try {
    const { data } = await supabase.auth.getSession();
    if (data?.session?.access_token) {
      bearer = data.session.access_token;
    }
  } catch (_) {
    // Fallback to anon key in demo/unauthenticated sessions
  }

  const headers = { 'Content-Type': 'application/json' };
  if (anonKey) headers.apikey = anonKey;
  if (bearer) headers.Authorization = `Bearer ${bearer}`;
  return headers;
};

/**
 * Invokes the unified backend AI proxy Edge Function.
 */
export const invokeUnifiedAi = async ({
  action = 'chat',
  systemInstruction = '',
  messages = [],
  prompt = '',
  mimeType = '',
  base64Data = '',
  extractedText = '',
  temperature = 0.2,
  maxTokens = 1024,
  jsonMode = true,
  timeoutMs = 14000,
}) => {
  const endpoint = resolveProxyEndpoint();
  if (!endpoint) {
    throw new Error('UNIFIED_AI_UNAVAILABLE: Supabase URL is not configured.');
  }

  const headers = await getAuthHeaders();
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      signal: controller.signal,
      headers,
      body: JSON.stringify({
        action,
        systemInstruction,
        messages,
        prompt,
        mimeType,
        base64Data,
        extractedText,
        temperature,
        maxTokens,
        jsonMode,
      }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error || `Unified AI HTTP ${res.status}`);
    }

    return {
      text: data?.text || '',
      model: data?.model || UNIFIED_AI_MODEL,
      usage: data?.usage || null,
    };
  } finally {
    clearTimeout(timeoutId);
  }
};

/**
 * Checks connectivity & configuration status of the unified AI backend.
 */
export const checkUnifiedAiHealth = async (timeoutMs = 6000) => {
  const endpoint = resolveProxyEndpoint();
  if (!endpoint) {
    return {
      success: false,
      modelUsed: UNIFIED_AI_MODEL,
      configured: false,
      message: 'Supabase URL not configured; using local schedule fallback.',
    };
  }

  const startedAt = Date.now();
  const headers = await getAuthHeaders();
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      signal: controller.signal,
      headers,
      body: JSON.stringify({ action: 'health' }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error || `HTTP ${res.status}`);
    }
    return {
      success: Boolean(data?.ok),
      configured: Boolean(data?.configured),
      modelUsed: data?.model || UNIFIED_AI_MODEL,
      models: [
        {
          id: data?.model || UNIFIED_AI_MODEL,
          name: UNIFIED_AI_MODEL_LABEL,
          badge: 'Unified',
        },
      ],
      latencyMs: Date.now() - startedAt,
    };
  } finally {
    clearTimeout(timeoutId);
  }
};
