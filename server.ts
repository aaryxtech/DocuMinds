import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { extractText } from 'unpdf';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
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
const OPENROUTER_AUDIO_MODEL = 'google/gemini-2.5-flash-lite';

function getOpenRouterApiKey(): string {
  const apiKey = process.env.OPENROUTER_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('OPENROUTER_API_KEY is not configured in server environment.');
  }
  return apiKey;
}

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

async function transcribeAudioBufferWithOpenRouter(
  buffer: Buffer,
  fileName: string,
  mimeType: string,
  openRouterApiKey: string
): Promise<string> {
  const base64Audio = buffer.toString('base64');
  const format = getAudioFormatFromMime(mimeType, fileName);

  const res = await fetch(OPENROUTER_API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${openRouterApiKey}`,
      'HTTP-Referer': process.env.APP_URL || 'http://localhost:3000',
      'X-Title': 'DocuMind',
    },
    body: JSON.stringify({
      model: OPENROUTER_AUDIO_MODEL,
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

  for (let pass = 0; pass < 2; pass++) {
    let sawRateLimit = false;

    for (const model of models) {
      const orRes = await fetch(OPENROUTER_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${openRouterApiKey}`,
          'HTTP-Referer': process.env.APP_URL || 'http://localhost:3000',
          'X-Title': 'DocuMind',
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

      // Retry with next model (e.g., fall back to openrouter/free on 402/429/404/413/5xx)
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

async function startServer() {
  const app = express();
  app.use('/api/transcribe', express.raw({ type: '*/*', limit: '25mb' }));
  app.use(express.json({ limit: '25mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      provider: 'openrouter',
      configured: Boolean(process.env.OPENROUTER_API_KEY?.trim()),
    });
  });

  app.post('/api/transcribe', async (req, res) => {
    try {
      const openRouterApiKey = getOpenRouterApiKey();
      const bodyBuffer = Buffer.isBuffer(req.body) ? req.body : Buffer.from('');

      if (bodyBuffer.length === 0) {
        res.status(400).json({ error: 'Audio payload was empty.' });
        return;
      }

      const rawFileNameHeader = req.header('x-file-name') || 'audio.mp3';
      let fileName = 'audio.mp3';
      try {
        fileName = decodeURIComponent(rawFileNameHeader);
      } catch {
        fileName = rawFileNameHeader;
      }
      const mimeType = req.header('x-file-mime') || 'audio/mpeg';

      const text = await transcribeAudioBufferWithOpenRouter(
        bodyBuffer,
        fileName,
        mimeType,
        openRouterApiKey
      );
      res.json({ text });
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Failed to transcribe audio file.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/analyze', async (req, res) => {
    try {
      const body = (req.body ?? {}) as AnalyzeRequestBody;
      const prompt = (body.prompt || '').trim();
      const mode = body.mode || 'chat';
      const depth = body.depth || 'detailed';
      const doc = body.document || null;

      if (!prompt && !doc) {
        res.status(400).json({ error: 'Please provide a question or upload a document.' });
        return;
      }

      const openRouterApiKey = getOpenRouterApiKey();

      const systemInstruction = [
        'You are DocuMind, a precise and helpful AI Document Assistant.',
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
          res.status(result.status).json({ error: result.error });
          return;
        }
        res.json({ answer: result.answer });
        return;
      }

      let rawDocumentText = '';

      if (doc) {
        if (doc.textContent && doc.textContent.trim()) {
          rawDocumentText = doc.textContent.trim();
        } else if (doc.base64Data && doc.mimeType === 'application/pdf') {
          const extracted = await extractPdfTextFromBase64(doc.base64Data);
          if (!extracted) {
            res.status(400).json({
              error:
                'Could not extract selectable text from this PDF. Please upload a text-based PDF, DOCX, TXT, CSV, or Markdown file.',
            });
            return;
          }
          rawDocumentText = extracted;
        } else if (doc.base64Data && doc.mimeType.startsWith('audio/')) {
          const buffer = Buffer.from(doc.base64Data, 'base64');
          const transcript = await transcribeAudioBufferWithOpenRouter(
            buffer,
            doc.name,
            doc.mimeType,
            openRouterApiKey
          );
          if (!transcript) {
            res.status(400).json({ error: 'Could not transcribe audio from this file.' });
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
        res.status(result.status).json({ error: result.error });
        return;
      }

      res.json({ answer: result.answer });
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'An unexpected error occurred while analyzing.';
      res.status(500).json({ error: message });
    }
  });

  // Ensure any unknown /api/* route always returns JSON, never SPA HTML
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Global error handler returning JSON for /api/* instead of Express HTML error pages
  app.use(
    (
      err: unknown,
      req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      if (res.headersSent) {
        next(err);
        return;
      }
      const errObj = err as { status?: number; type?: string; message?: string };
      const status =
        errObj.type === 'entity.too.large'
          ? 413
          : typeof errObj.status === 'number'
            ? errObj.status
            : 500;
      const message =
        errObj.type === 'entity.too.large'
          ? 'Request payload exceeded the server limit.'
          : errObj.message || 'Internal server error.';

      if (req.path.startsWith('/api')) {
        res.status(status).json({ error: message });
        return;
      }
      res.status(status).send(message);
    }
  );

  const distDir = fs.existsSync(path.resolve(__dirname, 'dist'))
    ? path.resolve(__dirname, 'dist')
    : path.resolve(process.cwd(), 'dist');
  const isProd =
    process.env.NODE_ENV === 'production' ||
    (process.env.NODE_ENV !== 'development' &&
      fs.existsSync(path.join(distDir, 'index.html')));

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`DocuMind server running at http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
