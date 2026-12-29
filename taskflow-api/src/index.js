// taskflow-api/src/index.js — точка входу Worker.
// Практична робота № 10 (завдання 2/13): дані зберігаються в Cloudflare D1.
import { handleApi } from './d1-api.js';
import { handleDemoApi } from './demo-api.js';

// Додаткові маршрути з роботи № 9, які не звертаються до бази даних.
const demoRoutes = new Set(['/api/stats', '/api/tasks/validate']);

export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname.replace(/\/+$/, '');
    if (demoRoutes.has(path)) return handleDemoApi(request);
    return handleApi(request, env);
  },
};
