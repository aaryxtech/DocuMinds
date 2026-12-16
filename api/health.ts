import type { IncomingMessage, ServerResponse } from 'node:http';

type ApiResponse = ServerResponse & {
  status?: (code: number) => ApiResponse;
  json?: (body: unknown) => void;
};

export default function handler(_req: IncomingMessage, res: ApiResponse): void {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  const payload = {
    ok: true,
    provider: 'openrouter',
    configured: Boolean(process.env.OPENROUTER_API_KEY?.trim()),
  };
  if (typeof res.status === 'function') {
    const statusRes = res.status(200);
    if (typeof statusRes.json === 'function') {
      statusRes.json(payload);
      return;
    }
  }
  res.statusCode = 200;
  res.end(JSON.stringify(payload));
}
