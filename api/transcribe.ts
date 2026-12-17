import type { IncomingMessage, ServerResponse } from 'node:http';

const OPENROUTER_API_URL = 'https://openrouter.ai/api/v1/chat/completions';
const OPENROUTER_AUDIO_MODEL = 'google/gemini-2.5-flash-lite';

type ApiRequest = IncomingMessage & {
  body?: unknown;
};

type ApiResponse = ServerResponse & {
  status?: (code: number) => ApiResponse;
  json?: (body: unknown) => void;
};

function setCorsHeaders(res: ApiResponse): void {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'Content-Type, Authorization, x-file-name, x-file-mime'
  );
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

async function readBinaryBody(req: ApiRequest): Promise<Buffer> {
  if (Buffer.isBuffer(req.body)) {
    return req.body;
  }
  if (req.body instanceof Uint8Array) {
    return Buffer.from(req.body);
  }
  if (typeof req.body === 'string') {
    return Buffer.from(req.body, 'binary');
  }

  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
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

  try {
    const apiKey = process.env.OPENROUTER_API_KEY?.trim();
    if (!apiKey) {
      sendJson(res, 500, {
        error: 'OPENROUTER_API_KEY is not configured in server environment.',
      });
      return;
    }

    const bodyBuffer = await readBinaryBody(req);
    if (bodyBuffer.length === 0) {
      sendJson(res, 400, { error: 'Audio payload was empty.' });
      return;
    }

    const rawFileNameHeader = String(req.headers['x-file-name'] || 'audio.mp3');
    let fileName = 'audio.mp3';
    try {
      fileName = decodeURIComponent(rawFileNameHeader);
    } catch {
      fileName = rawFileNameHeader;
    }
    const mimeType = String(req.headers['x-file-mime'] || 'audio/mpeg');
    const format = getAudioFormatFromMime(mimeType, fileName);

    const referer =
      process.env.APP_URL ||
      (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'http://localhost:3000');

    const orRes = await fetch(OPENROUTER_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
        'HTTP-Referer': referer,
        'X-Title': 'DocuMinds',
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
                  data: bodyBuffer.toString('base64'),
                  format,
                },
              },
            ],
          },
        ],
        max_tokens: 1800,
      }),
    });

    const rawText = await orRes.text();
    let parsed: {
      choices?: Array<{ message?: { content?: string } }>;
      error?: { message?: string };
    } = {};

    try {
      parsed = JSON.parse(rawText);
    } catch {
      sendJson(res, orRes.status >= 400 ? orRes.status : 502, {
        error: `OpenRouter upstream returned non-JSON response (HTTP ${orRes.status}).`,
      });
      return;
    }

    if (!orRes.ok) {
      sendJson(res, orRes.status, {
        error:
          parsed.error?.message ||
          `OpenRouter audio transcription error (HTTP ${orRes.status}).`,
      });
      return;
    }

    const text = (parsed.choices?.[0]?.message?.content || '').trim();
    sendJson(res, 200, { text });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : 'Failed to transcribe audio file.';
    sendJson(res, 500, { error: message });
  }
}
