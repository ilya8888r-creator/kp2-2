// taskflow-api/src/index.js — точка входу Worker.
// Практична робота № 11 (завдання 2/14): усі дані доступні лише після входу.
import { HttpError, json } from './http.js';
import { authRoute, currentUser } from './auth.js';
import { resourceRoute, statistics } from './resources.js';

export default {
  async fetch(request, env) {
    try {
      const path = new URL(request.url).pathname;

      if (path === '/api/health' && request.method === 'GET') {
        return json({ ok: true });
      }
      if (path.startsWith('/api/auth/')) {
        return await authRoute(request, env.DB, path);
      }
      if (path === '/api/statistics' && request.method === 'GET') {
        const user = await currentUser(request, env.DB);
        return await statistics(env.DB, user.id);
      }
      if (/^\/api\/(tasks|projects)(?:\/|$)/.test(path)) {
        const user = await currentUser(request, env.DB);
        return await resourceRoute(request, env.DB, path, user.id);
      }
      return json({ error: 'Not found' }, 404);
    } catch (error) {
      if (error instanceof HttpError) {
        return json({ error: error.message }, error.status, error.headers);
      }
      console.error('Request failed', error.name);
      return json({ error: 'Internal server error' }, 500);
    }
  },
};
