import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
};

const DEFAULT_BASE_URL = "https://api.groq.com/openai/v1";
const DEFAULT_UNIFIED_MODEL = "qwen/qwen3.8-27b";

function jsonResponse(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const baseUrl = (Deno.env.get("AI_PROVIDER_BASE_URL") || DEFAULT_BASE_URL).replace(/\/+$/, "");
  const model = (Deno.env.get("AI_UNIFIED_MODEL") || DEFAULT_UNIFIED_MODEL).trim();
  const apiKey = (
    Deno.env.get("AI_PROVIDER_API_KEY") ||
    Deno.env.get("GROQ_API_KEY") ||
    Deno.env.get("OPENROUTER_API_KEY") ||
    ""
  ).trim();

  if (req.method === "GET") {
    return jsonResponse({
      ok: true,
      model,
      configured: Boolean(apiKey) || baseUrl.includes("localhost") || baseUrl.includes("127.0.0.1"),
    });
  }

  try {
    const body = await req.json().catch(() => ({}));
    const action = body.action || "chat";

    if (action === "health") {
      return jsonResponse({
        ok: true,
        model,
        configured: Boolean(apiKey) || baseUrl.includes("localhost") || baseUrl.includes("127.0.0.1"),
      });
    }

    if (action === "models") {
      const mRes = await fetch(`${baseUrl}/models`, {
        headers: apiKey ? { Authorization: `Bearer ${apiKey}` } : {},
      });
      const mData = await mRes.json().catch(() => ({}));
      const ids = Array.isArray(mData?.data) ? mData.data.map((m: { id: string }) => m.id) : [];
      return jsonResponse({ ok: mRes.ok, models: ids }, mRes.ok ? 200 : mRes.status);
    }

    const isLocalEndpoint = baseUrl.includes("localhost") || baseUrl.includes("127.0.0.1");
    if (!apiKey && !isLocalEndpoint) {
      return jsonResponse(
        {
          error: "UNIFIED_AI_NOT_CONFIGURED: Set AI_PROVIDER_API_KEY in Supabase Edge Function secrets.",
        },
        503
      );
    }

    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (apiKey) {
      headers["Authorization"] = `Bearer ${apiKey}`;
    }
    if (baseUrl.includes("openrouter.ai")) {
      headers["HTTP-Referer"] = "https://leavevault.app";
      headers["X-Title"] = "Leave Vault";
    }

    let messagesPayload: Array<Record<string, unknown>> = [];

    if (action === "extract_holidays") {
      const prompt = String(body.prompt || "");
      const mimeType = String(body.mimeType || "image/png");
      const base64Data = String(body.base64Data || "");
      const extractedText = String(body.extractedText || "").trim();

      if (!extractedText && !base64Data) {
        return jsonResponse({ error: "Missing document data for holiday extraction." }, 400);
      }

      if (extractedText) {
        messagesPayload = [
          {
            role: "user",
            content: `${prompt}\n\nExtracted document text:\n${extractedText}`,
          },
        ];
      } else if (mimeType.startsWith("image/")) {
        messagesPayload = [
          {
            role: "user",
            content: [
              { type: "text", text: prompt },
              {
                type: "image_url",
                image_url: { url: `data:${mimeType};base64,${base64Data}` },
              },
            ],
          },
        ];
      } else {
        messagesPayload = [
          {
            role: "user",
            content: `${prompt}\n\n[Uploaded ${mimeType} document]`,
          },
        ];
      }
    } else {
      const systemInstruction = typeof body.systemInstruction === "string" ? body.systemInstruction : "";
      const incomingMessages = Array.isArray(body.messages) ? body.messages : [];
      messagesPayload = systemInstruction
        ? [{ role: "system", content: systemInstruction }, ...incomingMessages]
        : incomingMessages;
    }

    const upstreamPayload: Record<string, unknown> = {
      model,
      messages: messagesPayload,
      temperature: typeof body.temperature === "number" ? body.temperature : 0.2,
      max_tokens: typeof body.maxTokens === "number" ? body.maxTokens : 1024,
    };

    if (body.jsonMode !== false) {
      upstreamPayload.response_format = { type: "json_object" };
    }

    const upstreamRes = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers,
      body: JSON.stringify(upstreamPayload),
    });

    if (!upstreamRes.ok) {
      const errText = await upstreamRes.text().catch(() => "");
      return jsonResponse(
        {
          error: `Upstream model error (${upstreamRes.status}): ${errText || upstreamRes.statusText}`,
          model,
        },
        upstreamRes.status
      );
    }

    const data = await upstreamRes.json();
    const text = data?.choices?.[0]?.message?.content || "";

    return jsonResponse({
      text,
      model: data?.model || model,
      usage: data?.usage || null,
    });
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : "Unexpected AI proxy error" },
      500
    );
  }
});
