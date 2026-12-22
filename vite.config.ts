import { defineConfig, loadEnv, type Plugin } from 'vite';
import path from 'node:path';

/** Runs the same api/*.ts handlers locally that Vercel runs when deployed. */
function api(): Plugin {
  return {
    name: 'handask-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const m = /^\/api\/([a-z-]+)(?:\?|$)/.exec(req.url ?? ''); if (!m) return next();
        try {
          const mod = (await server.ssrLoadModule(path.resolve('api', `${m[1]}.ts`))) as Record<string, ((r: Request) => Promise<Response>) | undefined>;
          const h = mod[req.method ?? 'GET']; if (!h) { res.statusCode = 405; return res.end(); }
          const chunks: Buffer[] = []; for await (const c of req) chunks.push(c as Buffer);
          const headers = new Headers(); for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v);
          const r = await h(new Request(`http://${req.headers.host}${req.url}`, { method: req.method, headers, ...(chunks.length ? { body: Buffer.concat(chunks) } : {}) }));
          res.statusCode = r.status; r.headers.forEach((v, k) => res.setHeader(k, v)); res.end(Buffer.from(await r.arrayBuffer()));
        } catch (e) { console.error(e); res.statusCode = 500; res.end('{"error":"server"}'); }
      });
    },
  };
}
export default defineConfig(({ mode }) => {
  Object.assign(process.env, loadEnv(mode, process.cwd(), ''));
  return { plugins: [api()], build: { target: 'es2022' }, server: { port: 5199, strictPort: true, watch: { ignored: ['**/tmp/**', '**/research_notes/**', '**/reports/**', '**/.design/**'] } } };
});
