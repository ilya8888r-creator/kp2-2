// Клієнт серверних даних (Cloudflare D1 через REST API, практична № 10).
const base = (import.meta.env.VITE_API_URL ||
  'http://localhost:8787').replace(/\/$/, '');

async function request(path, method = 'GET', data) {
  const options = { method };
  if (data !== undefined) {
    options.headers = { 'Content-Type': 'application/json' };
    options.body = JSON.stringify(data);
  }
  let response;
  try {
    response = await fetch(`${base}/api${path}`, options);
  } catch (cause) {
    throw new Error('Сервер недоступний. Перевірте, чи запущено Worker.', { cause });
  }
  if (response.status === 204) return null;
  const payload = await response.json();
  if (!response.ok) {
    throw new Error(payload.error || `HTTP ${response.status}`);
  }
  return payload.data;
}

function resource(name) {
  const path = `/${name}`;
  const item = id => `${path}/${encodeURIComponent(id)}`;
  return {
    // query — необов'язкові параметри, наприклад { status: 'done', q: 'звіт' }.
    list: (query = {}) => {
      const params = new URLSearchParams(
        Object.entries(query).filter(([, value]) => value !== ''),
      ).toString();
      return request(params ? `${path}?${params}` : path);
    },
    get: id => request(item(id)),
    create: data => request(path, 'POST', data),
    update: (id, data) => request(item(id), 'PUT', data),
    remove: id => request(item(id), 'DELETE'),
  };
}

export const projectsApi = resource('projects');
export const tasksApi = resource('tasks');
export const getStatistics = () => request('/statistics');
