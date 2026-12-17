import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import analyzeHandler from './api/analyze.ts';
import transcribeHandler from './api/transcribe.ts';
import healthHandler from './api/health.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);

async function startServer() {
  const app = express();
  app.use('/api/transcribe', express.raw({ type: '*/*', limit: '25mb' }));
  app.use(express.json({ limit: '25mb' }));

  app.all('/api/health', (req, res) => {
    healthHandler(req, res);
  });

  app.all('/api/transcribe', async (req, res) => {
    await transcribeHandler(req, res);
  });

  app.all('/api/analyze', async (req, res) => {
    await analyzeHandler(req, res);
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
    console.log(`DocuMinds dev server running at http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
