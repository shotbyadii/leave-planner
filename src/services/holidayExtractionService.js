/**
 * Service to extract public holiday lists (Date and Event Name) from PDF or Image files
 * using the unified backend AI model (with legacy Gemini API kept separate and disabled).
 */

import { getStoredGeminiApiKey } from './aiAssistantService';
import { LEGACY_CLOUD_AI_ENABLED, invokeUnifiedAi } from './unifiedAiClient';

// Helper to convert File object to Base64
const fileToBase64 = (file) => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => {
      const base64String = reader.result.split(',')[1];
      resolve(base64String);
    };
    reader.onerror = (error) => reject(error);
  });
};

const normalizeExtractedHolidays = (parsedHolidays) => {
  if (!Array.isArray(parsedHolidays)) return [];
  const rawExtracted = parsedHolidays
    .filter(h => h && h.date && h.name)
    .map((h, index) => {
      let formattedDate = String(h.date).trim();
      if (formattedDate.includes('.')) {
        const parts = formattedDate.split('.');
        if (parts.length === 3) {
          if (parts[0].length === 4) {
            formattedDate = `${parts[0]}-${parts[1].padStart(2, '0')}-${parts[2].padStart(2, '0')}`;
          } else if (parts[2].length === 4) {
            formattedDate = `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
          }
        }
      } else if (formattedDate.includes('/')) {
        const parts = formattedDate.split('/');
        if (parts.length === 3) {
          if (parts[0].length === 4) {
            formattedDate = `${parts[0]}-${parts[1].padStart(2, '0')}-${parts[2].padStart(2, '0')}`;
          } else if (parts[2].length === 4) {
            formattedDate = `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
          }
        }
      }

      return {
        id: `ext-${Date.now()}-${index}`,
        date: formattedDate,
        name: String(h.name).trim(),
        type: 'public'
      };
    });

  const dateMap = new Map();
  rawExtracted.forEach(item => {
    if (!dateMap.has(item.date)) {
      dateMap.set(item.date, item);
    } else {
      const existing = dateMap.get(item.date);
      if (item.name.length > existing.name.length) {
        dateMap.set(item.date, item);
      }
    }
  });

  return Array.from(dateMap.values()).sort((a, b) => a.date.localeCompare(b.date));
};

/**
 * Legacy Gemini API holiday extractor (disabled internally when LEGACY_CLOUD_AI_ENABLED === false).
 */
async function extractHolidaysWithLegacyGemini({ base64Data, mimeType, systemPrompt, effectiveApiKey }) {
  if (!effectiveApiKey || !effectiveApiKey.trim()) {
    throw new Error('Please configure a valid Gemini API Key starting with AIzaSy...');
  }

  const modelsToTry = [
    'gemini-2.5-flash-lite',
    'gemini-1.5-flash',
    'gemini-2.0-flash'
  ];

  let lastError = null;

  for (const modelName of modelsToTry) {
    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent`;

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': effectiveApiKey.trim()
        },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: systemPrompt },
                {
                  inline_data: {
                    mime_type: mimeType,
                    data: base64Data
                  }
                }
              ]
            }
          ],
          generationConfig: {
            temperature: 0.1,
            response_mime_type: "application/json"
          }
        })
      });

      if (!response.ok) {
        const errText = await response.text();
        console.warn(`Gemini API model ${modelName} status ${response.status}:`, errText);

        if (response.status === 400 || response.status === 403) {
          throw new Error(`API Key Authentication error (${response.status}). Please check your Gemini API key from Google AI Studio.`);
        }

        lastError = new Error(`Model ${modelName} returned HTTP ${response.status}`);
        continue;
      }

      const result = await response.json();
      const candidateText = result.candidates?.[0]?.content?.parts?.[0]?.text;

      if (!candidateText) continue;

      const cleanJson = candidateText.replace(/```json/g, '').replace(/```/g, '').trim();
      const parsedHolidays = JSON.parse(cleanJson);
      if (Array.isArray(parsedHolidays)) {
        return normalizeExtractedHolidays(parsedHolidays);
      }
    } catch (err) {
      console.warn(`Model ${modelName} extraction error:`, err);
      lastError = err;
      if (err.message.includes('API Key Authentication error')) {
        throw err;
      }
    }
  }

  throw lastError || new Error('Invalid Gemini API Key or endpoint unreachable. Please verify your Google AI Studio API key (starts with AIzaSy...).');
}

/**
 * Downscales large phone photos to <=1600px max dimension so browser OCR finishes in ~2-4s.
 */
async function prepareImageForOcr(file) {
  if (typeof document === 'undefined' || typeof createImageBitmap === 'undefined') {
    return file;
  }
  try {
    const bitmap = await Promise.race([
      createImageBitmap(file),
      new Promise((_, reject) => setTimeout(() => reject(new Error('bitmap timeout')), 3000)),
    ]);
    const maxDim = 1600;
    const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
    if (scale >= 1) {
      bitmap.close();
      return file;
    }
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext('2d');
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9));
    return blob || file;
  } catch (_) {
    return file;
  }
}

/**
 * Extracts raw text from an uploaded image using lazy-loaded client-side Tesseract OCR
 * with a strict 30s timeout and non-blocking cleanup so the UI never hangs.
 */
async function extractTextFromImageFile(file) {
  let worker = null;

  const ocrPromise = (async () => {
    console.info('[HolidayOCR] Preparing image...');
    const preparedInput = await prepareImageForOcr(file);
    console.info('[HolidayOCR] Loading Tesseract worker...');
    const { createWorker } = await import('tesseract.js');
    worker = await createWorker('eng');
    console.info('[HolidayOCR] Recognizing text...');
    const { data } = await worker.recognize(preparedInput);
    console.info('[HolidayOCR] Recognition complete.');
    return (data?.text || '').trim();
  })();

  const timeoutPromise = new Promise((_, reject) =>
    setTimeout(() => reject(new Error('Image OCR timed out. Please try a clearer or cropped screenshot.')), 30000)
  );

  try {
    return await Promise.race([ocrPromise, timeoutPromise]);
  } finally {
    if (worker) {
      // Do not await terminate() so a stalled WASM worker cannot block timeout recovery
      worker.terminate().catch(() => {});
    }
  }
}

/**
 * Extracts readable text from a text-based PDF in pure JS (no heavy worker bundle).
 */
async function extractTextFromPdfFile(file) {
  const buffer = await file.arrayBuffer();
  const raw = new TextDecoder('latin1').decode(buffer);
  const chunks = [];
  const parenRegex = /\(([^()\\]{2,})\)/g;
  let match;
  while ((match = parenRegex.exec(raw)) !== null) {
    const cleaned = match[1].replace(/[^\x20-\x7E]/g, ' ').replace(/\s+/g, ' ').trim();
    if (cleaned.length >= 2 && /[a-zA-Z0-9]/.test(cleaned)) {
      chunks.push(cleaned);
    }
  }
  return chunks.join(' ').trim();
}

/**
 * Parses an uploaded holiday sheet (PDF or Image file) using free client-side OCR
 * + the unified AI backend model (`qwen/qwen3.8-27b`).
 * Returns only the holidays actually parsed from the user's file.
 * @param {File} file - PDF, PNG, JPG, or WEBP file
 * @param {string} apiKey - Optional legacy Gemini API key (unused when legacy cloud AI is disabled)
 * @returns {Promise<Array<{date: string, name: string}>>} Array of extracted holidays
 */
export async function extractHolidaysFromFile(file, apiKey = null) {
  let mimeType = file.type || 'image/png';
  
  if (file.name.endsWith('.pdf')) mimeType = 'application/pdf';
  else if (file.name.endsWith('.png')) mimeType = 'image/png';
  else if (file.name.endsWith('.jpg') || file.name.endsWith('.jpeg')) mimeType = 'image/jpeg';
  else if (file.name.endsWith('.webp')) mimeType = 'image/webp';

  const systemPrompt = `You are an expert document parser. Your job is to extract ALL official public holidays / company holidays listed in the provided holiday sheet text.

Instructions:
1. Extract EVERY single row / holiday item present in the text. Do not omit any items.
2. For each holiday, extract:
   - "date": formatted as "YYYY-MM-DD" (ISO format). Convert DD.MM.YYYY (e.g., "26.01.2026" -> "2026-01-26"), DD/MM/YYYY, or "26 Jan 2026" to YYYY-MM-DD. Fix obvious OCR punctuation slips in dates (like "03.092027" -> "2027-09-03").
   - "name": the exact clean holiday name (fix minor OCR spacing/letter typos like "RepublicDay" -> "Republic Day" or "Deepavall" -> "Deepavali").
3. Output MUST be ONLY a raw valid JSON array of objects with keys "date" and "name". No markdown codeblocks.

Example:
[
  {"date": "2026-01-26", "name": "REPUBLIC DAY"},
  {"date": "2026-03-25", "name": "HOLI"}
]`;

  if (LEGACY_CLOUD_AI_ENABLED) {
    const base64Data = await fileToBase64(file);
    const effectiveApiKey = apiKey || getStoredGeminiApiKey();
    return extractHolidaysWithLegacyGemini({ base64Data, mimeType, systemPrompt, effectiveApiKey });
  }

  let extractedText = '';
  if (mimeType === 'application/pdf') {
    extractedText = await extractTextFromPdfFile(file);
    if (!extractedText || extractedText.length < 15) {
      throw new Error('This PDF appears to be a scanned image. Please upload a PNG or JPG screenshot of the holiday list for instant OCR.');
    }
  } else {
    extractedText = await extractTextFromImageFile(file);
    if (!extractedText || extractedText.length < 10) {
      throw new Error('Could not read any text from this image. Please try a clearer screenshot.');
    }
  }

  const { text } = await invokeUnifiedAi({
    action: 'extract_holidays',
    prompt: systemPrompt,
    mimeType,
    extractedText,
    temperature: 0.1,
    maxTokens: 2048,
    jsonMode: false,
    timeoutMs: 25000,
  });

  if (!text) {
    throw new Error('The unified AI model returned an empty response while reading your holiday sheet.');
  }

  const cleanJson = text.replace(/```json/g, '').replace(/```/g, '').trim();
  const arrayMatch = cleanJson.match(/\[[\s\S]*\]/);
  const parsedHolidays = JSON.parse(arrayMatch ? arrayMatch[0] : cleanJson);
  return normalizeExtractedHolidays(parsedHolidays);
}
