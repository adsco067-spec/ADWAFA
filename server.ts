import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { createAdwafaApp, syncLocalUsersAndHydrateFromSupabase } from './server/app.ts';

async function startServer() {
  const app = createAdwafaApp();

  // =========================================================================
  // VITE / STATIC SERVING (Standalone Node / AI Studio Preview / Render)
  // =========================================================================
  const isProd = process.env.NODE_ENV === 'production';
  const publicDir = path.resolve(process.cwd(), isProd ? 'dist' : 'public');
  app.get('/robots.txt', (_req, res) => {
    const file = path.join(publicDir, 'robots.txt');
    if (fs.existsSync(file)) {
      res.type('text/plain').sendFile(file);
    } else {
      res
        .type('text/plain')
        .send('User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /adwafa.html\nDisallow: /dashboard\nDisallow: /api/\n');
    }
  });
  app.get('/sitemap.xml', (_req, res) => {
    const file = path.join(publicDir, 'sitemap.xml');
    if (fs.existsSync(file)) {
      res.type('application/xml').sendFile(file);
    } else {
      res.status(404).type('text/plain').send('Sitemap not found.');
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(async (req, res, next) => {
      if (req.method === 'GET' && req.path.toLowerCase() === '/adwafa.html') {
        try {
          const indexPath = path.resolve(process.cwd(), 'index.html');
          const rawHtml = fs.readFileSync(indexPath, 'utf-8');
          const html = await vite.transformIndexHtml(req.originalUrl, rawHtml);
          res.status(200).set({ 'Content-Type': 'text/html' }).end(html);
          return;
        } catch (err) {
          next(err);
          return;
        }
      }
      next();
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(
      express.static(distDir, {
        maxAge: '7d',
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('index.html')) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      })
    );
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API route not found.' });
        return;
      }
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  const port = Number(process.env.PORT || 3000);
  const server = app.listen(port, '0.0.0.0', () => {
    console.log(`ADWAFA platform listening on http://0.0.0.0:${port}`);
    void syncLocalUsersAndHydrateFromSupabase().catch((err) => {
      console.error('Supabase initial hydration warning:', err instanceof Error ? err.message : err);
    });
  });

  const gracefulShutdown = (signal: string) => {
    console.log(`Received ${signal}; closing ADWAFA HTTP server gracefully.`);
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 10_000).unref();
  };
  process.once('SIGTERM', () => gracefulShutdown('SIGTERM'));
  process.once('SIGINT', () => gracefulShutdown('SIGINT'));
}

startServer().catch((err) => {
  console.error('Failed to start ADWAFA server:', err);
  process.exit(1);
});
