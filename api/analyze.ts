import type { IncomingMessage, ServerResponse } from 'node:http';
import { extractText } from 'unpdf';

const OPENROUTER_API_URL = 'https://openrouter.ai/api/v1/chat/completions';
const OPENROUTER_CHAT_MODELS = [
  'google/gemini-2.5-flash-lite',
  'openai/gpt-4.1-mini',
  'openai/gpt-4o-mini',
  'openrouter/free',
] as const;
const OPENROUTER_VISION_MODELS = [
  'google/gemini-2.5-flash-lite',
  'openai/gpt-4.1-mini',
  'openai/gpt-4o-mini',
  'openrouter/free',
] as const;

type ApiRequest = IncomingMessage & {
  body?: unknown;
};

type ApiResponse = ServerResponse & {
  status?: (code: number) => ApiResponse;
  json?: (body: unknown) => void;
};

interface AnalyzeRequestBody {
  prompt?: string;
  mode?: 'summarize' | 'questions' | 'extract' | 'insights' | 'chat';
  depth?: 'concise' | 'detailed';
  document?: {
    name: string;
    mimeType: string;
    textContent?: string;
    base64Data?: string;
  } | null;
}

type OpenRouterMessageContent =
  | string
  | Array<
      | { type: 'text'; text: string }
      | { type: 'image_url'; image_url: { url: string } }
      | { type: 'input_audio'; input_audio: { data: string; format: string } }
    >;

const MODE_INSTRUCTIONS: Record<string, string> = {
  summarize:
    'Provide a clear, executive-level summary of the document with key takeaways and main sections.',
  questions:
    'Generate insightful, thought-provoking questions about the document along with concise answers grounded in the text.',
  extract:
    'Extract structured key facts, entities, dates, metrics, action items, and definitions from the document.',
  insights:
    'Identify deeper analytical insights, patterns, implications, risks, and opportunities based on the document.',
  chat: 'Answer the user question accurately and concisely based on the provided document context.',
};

function setCorsHeaders(res: ApiResponse): void {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
}

function sendJson(res: ApiResponse, statusCode: number, payload: unknown): void {
  setCorsHeaders(res);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (typeof res.status === 'function') {
    const statusRes = res.status(statusCode);
    if (typeof statusRes.json === 'function') {
      statusRes.json(payload);
      return;
    }
  }
  res.statusCode = statusCode;
  res.end(JSON.stringify(payload));
}

async function readJsonBody(req: ApiRequest): Promise<AnalyzeRequestBody> {
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'string') {
      return req.body.trim() ? (JSON.parse(req.body) as AnalyzeRequestBody) : {};
    }
    if (Buffer.isBuffer(req.body)) {
      const text = req.body.toString('utf8').trim();
      return text ? (JSON.parse(text) as AnalyzeRequestBody) : {};
    }
    if (typeof req.body === 'object') {
      return req.body as AnalyzeRequestBody;
    }
  }

  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  return JSON.parse(raw) as AnalyzeRequestBody;
}

function getOpenRouterApiKey(): string {
  const apiKey = process.env.OPENROUTER_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('OPENROUTER_API_KEY is not configured in server environment.');
  }
  return apiKey;
}

async function readOpenRouterResponseSafe<T>(
  res: Response
): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
  const raw = await res.text();
  const trimmed = raw.trim();
  if (!trimmed) {
    return {
      ok: false,
      error: `Empty response from OpenRouter API (HTTP ${res.status}).`,
    };
  }
  try {
    return { ok: true, data: JSON.parse(trimmed) as T };
  } catch {
    if (trimmed.startsWith('<')) {
      return {
        ok: false,
        error: `OpenRouter upstream returned an HTML gateway error (HTTP ${res.status}).`,
      };
    }
    return {
      ok: false,
      error: `OpenRouter upstream returned non-JSON response (HTTP ${res.status}): ${trimmed.slice(0, 120)}`,
    };
  }
}

async function extractPdfTextFromBase64(base64Data: string): Promise<string> {
  const buffer = Buffer.from(base64Data, 'base64');
  const uint8 = new Uint8Array(buffer);
  const { text } = await extractText(uint8, { mergePages: true });
  return typeof text === 'string' ? text.trim() : '';
}

function getAudioFormatFromMime(mimeType: string, fileName: string): string {
  const lower = `${mimeType} ${fileName}`.toLowerCase();
  if (lower.includes('wav')) return 'wav';
  if (lower.includes('ogg')) return 'ogg';
  if (lower.includes('flac')) return 'flac';
  if (lower.includes('m4a') || lower.includes('aac')) return 'm4a';
  if (lower.includes('webm')) return 'webm';
  return 'mp3';
}

async function transcribeAudioBase64WithOpenRouter(
  base64Audio: string,
  fileName: string,
  mimeType: string,
  openRouterApiKey: string
): Promise<string> {
  const format = getAudioFormatFromMime(mimeType, fileName);
  const referer =
    process.env.APP_URL ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'http://localhost:3000');

  const res = await fetch(OPENROUTER_API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${openRouterApiKey}`,
      'HTTP-Referer': referer,
      'X-Title': 'DocuMinds',
    },
    body: JSON.stringify({
      model: 'google/gemini-2.5-flash-lite',
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'text',
              text: 'Transcribe the spoken content of this audio accurately in plain text.',
            },
            {
              type: 'input_audio',
              input_audio: {
                data: base64Audio,
                format,
              },
            },
          ],
        },
      ],
      max_tokens: 1800,
    }),
  });

  const parsed = await readOpenRouterResponseSafe<{
    choices?: Array<{ message?: { content?: string } }>;
    error?: { message?: string };
  }>(res);

  if (!parsed.ok) {
    throw new Error(parsed.error);
  }
  if (!res.ok) {
    throw new Error(
      parsed.data.error?.message ||
        `OpenRouter audio transcription error (HTTP ${res.status}).`
    );
  }
  return (parsed.data.choices?.[0]?.message?.content || '').trim();
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function callOpenRouterWithFallback(
  openRouterApiKey: string,
  systemInstruction: string,
  userMessageContent: OpenRouterMessageContent,
  maxTokens: number,
  models: readonly string[] = OPENROUTER_CHAT_MODELS
): Promise<{ ok: true; answer: string } | { ok: false; status: number; error: string }> {
  let lastStatus = 500;
  let lastError = 'OpenRouter API request failed.';
  const referer =
    process.env.APP_URL ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'http://localhost:3000');

  for (let pass = 0; pass < 2; pass++) {
    let sawRateLimit = false;

    for (const model of models) {
      const orRes = await fetch(OPENROUTER_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${openRouterApiKey}`,
          'HTTP-Referer': referer,
          'X-Title': 'DocuMinds',
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: systemInstruction },
            { role: 'user', content: userMessageContent },
          ],
          temperature: 0.3,
          max_tokens: maxTokens,
        }),
      });

      const parsed = await readOpenRouterResponseSafe<{
        choices?: Array<{ message?: { content?: string } }>;
        error?: { message?: string };
      }>(orRes);

      if (!parsed.ok) {
        lastStatus = orRes.status >= 400 ? orRes.status : 502;
        lastError = parsed.error;
        continue;
      }

      if (orRes.ok) {
        const answer = parsed.data.choices?.[0]?.message?.content?.trim();
        if (answer) {
          return { ok: true, answer };
        }
        lastStatus = 502;
        lastError = 'No response generated from OpenRouter.';
        continue;
      }

      lastStatus = orRes.status === 401 || orRes.status === 403 ? 403 : orRes.status;
      lastError =
        parsed.data.error?.message || `OpenRouter API error (HTTP ${orRes.status}).`;

      if (orRes.status === 429) {
        sawRateLimit = true;
      }

      const retryable =
        orRes.status === 402 ||
        orRes.status === 429 ||
        orRes.status === 413 ||
        orRes.status === 404 ||
        orRes.status >= 500;

      if (!retryable) {
        return { ok: false, status: lastStatus, error: lastError };
      }
    }

    if (sawRateLimit && pass === 0) {
      await sleep(2200);
    } else {
      break;
    }
  }

  return { ok: false, status: lastStatus, error: lastError };
}

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  setCorsHeaders(res);

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed. Use POST.' });
    return;
  }

  let body: AnalyzeRequestBody;
  try {
    body = await readJsonBody(req);
  } catch {
    sendJson(res, 400, { error: 'Invalid JSON request payload.' });
    return;
  }

  try {
    const prompt = (body.prompt || '').trim();
    const mode = body.mode || 'chat';
    const depth = body.depth || 'detailed';
    const doc = body.document || null;

    if (!prompt && !doc) {
      sendJson(res, 400, { error: 'Please provide a question or upload a document.' });
      return;
    }

    const openRouterApiKey = getOpenRouterApiKey();

    const systemInstruction = [
      'You are DocuMinds, a precise and helpful AI Document Assistant.',
      MODE_INSTRUCTIONS[mode] || MODE_INSTRUCTIONS.chat,
      depth === 'concise'
        ? 'Keep your response crisp and scannable using short sections and clean bullet points.'
        : 'Provide a thorough, well-structured response using clear section titles and bullet points.',
      'Formatting rules: NEVER use markdown heading hashes (#, ##, ###, ####) or horizontal rule dashes (---). Instead, format section titles cleanly with one relevant emoji at the start (keep emojis tasteful at roughly 20% density—only on section headings and major takeaways, not on every bullet), and present points using clean bullet points (• ). You may use **bold** for key labels.',
      'Ground every claim in the document when a document is provided. Never invent quotes or numbers.',
    ].join(' ');

    const userPrompt =
      prompt ||
      (mode === 'summarize'
        ? 'Summarize this document.'
        : mode === 'questions'
          ? 'What are the most important questions and answers from this document?'
          : mode === 'extract'
            ? 'Extract all key structured information, entities, dates, and numbers from this document.'
            : 'Provide key insights and analytical takeaways from this document.');

    const maxTokens = depth === 'concise' ? 850 : 1800;

    if (doc && doc.base64Data && doc.mimeType.startsWith('image/')) {
      const imageContent: OpenRouterMessageContent = [
        {
          type: 'text',
          text: `Image Document: ${doc.name}\n\nUser Request: ${userPrompt}`,
        },
        {
          type: 'image_url',
          image_url: {
            url: `data:${doc.mimeType};base64,${doc.base64Data}`,
          },
        },
      ];

      const result = await callOpenRouterWithFallback(
        openRouterApiKey,
        systemInstruction,
        imageContent,
        maxTokens,
        OPENROUTER_VISION_MODELS
      );

      if (!result.ok) {
        sendJson(res, result.status, { error: result.error });
        return;
      }
      sendJson(res, 200, { answer: result.answer });
      return;
    }

    let rawDocumentText = '';

    if (doc) {
      if (doc.textContent && doc.textContent.trim()) {
        rawDocumentText = doc.textContent.trim();
      } else if (doc.base64Data && doc.mimeType === 'application/pdf') {
        const extracted = await extractPdfTextFromBase64(doc.base64Data);
        if (!extracted) {
          sendJson(res, 400, {
            error:
              'Could not extract selectable text from this PDF. Please upload a text-based PDF, DOCX, TXT, CSV, or Markdown file.',
          });
          return;
        }
        rawDocumentText = extracted;
      } else if (doc.base64Data && doc.mimeType.startsWith('audio/')) {
        const transcript = await transcribeAudioBase64WithOpenRouter(
          doc.base64Data,
          doc.name,
          doc.mimeType,
          openRouterApiKey
        );
        if (!transcript) {
          sendJson(res, 400, { error: 'Could not transcribe audio from this file.' });
          return;
        }
        rawDocumentText = transcript;
      }
    }

    const userMessageContent = rawDocumentText
      ? `Document Name: ${doc?.name || 'Document'}\n\nDocument Content:\n${rawDocumentText.slice(0, 96000)}\n\nUser Request: ${userPrompt}`
      : userPrompt;

    const result = await callOpenRouterWithFallback(
      openRouterApiKey,
      systemInstruction,
      userMessageContent,
      maxTokens,
      OPENROUTER_CHAT_MODELS
    );

    if (!result.ok) {
      sendJson(res, result.status, { error: result.error });
      return;
    }

    sendJson(res, 200, { answer: result.answer });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : 'An unexpected error occurred while analyzing.';
    sendJson(res, 500, { error: message });
  }
}
