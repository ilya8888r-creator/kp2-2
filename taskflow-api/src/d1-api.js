// taskflow-api/src/d1-api.js — REST API поверх Cloudflare D1 (binding DB).
const origins = new Set([
  'http://localhost:5173', 'http://127.0.0.1:5173',
]);

const resources = {
  projects: ['name', 'description'],
  tasks: ['title', 'description', 'status', 'priority', 'projectId', 'dueDate'],
};

const statuses = ['todo', 'in_progress', 'done'];
const priorities = ['low', 'medium', 'high'];
const MAX_LIMIT = 100;

class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function textField(value, name, max, required = false) {
  if (typeof value !== 'string') {
    throw new ApiError(400, `${name}: expected string`);
  }
  const s = value.trim();
  if ((required && !s) || s.length > max) {
    throw new ApiError(400, `${name}: invalid length`);
  }
  return s;
}

// Додаткове завдання: дедлайн у форматі YYYY-MM-DD або null.
function dateField(value) {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const date = new Date(`${value}T00:00:00Z`);
    // Відсікаємо неіснуючі дати на зразок 2026-02-31.
    if (!Number.isNaN(date.getTime()) && date.toISOString().startsWith(value)) {
      return value;
    }
  }
  throw new ApiError(400, 'Invalid dueDate');
}

async function readBody(request) {
  if (!request.headers.get('Content-Type')?.includes('application/json')) {
    throw new ApiError(415, 'Expected application/json');
  }
  let body;
  try { body = await request.json(); }
  catch { throw new ApiError(400, 'Invalid JSON'); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new ApiError(400, 'Expected JSON object');
  }
  return body;
}

async function validate(db, resource, input) {
  const description = textField(input.description ?? '', 'description', 2000);
  if (resource === 'projects') {
    return { name: textField(input.name, 'name', 100, true), description };
  }
  const title = textField(input.title, 'title', 150, true);
  const status = input.status ?? 'todo';
  const priority = input.priority ?? 'medium';
  if (!statuses.includes(status)) throw new ApiError(400, 'Invalid status');
  if (!priorities.includes(priority)) throw new ApiError(400, 'Invalid priority');
  const dueDate = dateField(input.dueDate);
  const projectId = input.projectId ?? null;
  if (projectId !== null) {
    if (typeof projectId !== 'string' || !projectId) {
      throw new ApiError(400, 'Invalid projectId');
    }
    const project = await db.prepare('SELECT id FROM projects WHERE id = ?')
      .bind(projectId).first();
    if (!project) throw new ApiError(400, 'Project not found');
  }
  return { title, description, status, priority, projectId, dueDate };
}

function intParam(params, name, fallback, min, max) {
  const value = params.get(name);
  if (value === null) return fallback;
  const number = Number(value);
  if (!/^\d+$/.test(value) || number < min || number > max) {
    throw new ApiError(400, `Invalid ${name}`);
  }
  return number;
}

// Додаткові завдання: фільтр за статусом, пошук LIKE, пагінація.
async function listTasks(db, params, json) {
  const where = [];
  const values = [];

  const status = params.get('status');
  if (status !== null) {
    if (!statuses.includes(status)) throw new ApiError(400, 'Invalid status');
    where.push('status = ?');
    values.push(status);
  }

  const search = params.get('q')?.trim();
  if (search) {
    // D1 обмежує довжину шаблону LIKE 50 байтами.
    const pattern = `%${search.replace(/[\\%_]/g, '\\$&')}%`;
    if (new TextEncoder().encode(pattern).length > 50) {
      throw new ApiError(400, 'q: too long');
    }
    where.push("title LIKE ? ESCAPE '\\'");
    values.push(pattern);
  }

  const condition = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const query = `SELECT * FROM tasks ${condition} ORDER BY createdAt DESC, id DESC`;

  if (!params.has('limit') && !params.has('offset')) {
    const result = await db.prepare(query).bind(...values).all();
    return json({ data: result.results });
  }

  const limit = intParam(params, 'limit', MAX_LIMIT, 1, MAX_LIMIT);
  const offset = intParam(params, 'offset', 0, 0, Number.MAX_SAFE_INTEGER);
  const [page, count] = await db.batch([
    db.prepare(`${query} LIMIT ? OFFSET ?`).bind(...values, limit, offset),
    db.prepare(`SELECT COUNT(*) AS total FROM tasks ${condition}`).bind(...values),
  ]);
  return json({ data: page.results, total: count.results[0].total, limit, offset });
}

// Додаткове завдання: кількість завдань за статусами.
async function statistics(db, json) {
  const result = await db.prepare(
    'SELECT status, COUNT(*) AS count FROM tasks GROUP BY status'
  ).all();
  const byStatus = Object.fromEntries(statuses.map(status => [status, 0]));
  for (const row of result.results) byStatus[row.status] = row.count;
  const total = Object.values(byStatus).reduce((sum, count) => sum + count, 0);
  return json({ data: { total, byStatus } });
}

async function crud(request, db, resource, id, json) {
  // Table and column names come only from the fixed allowlist.
  const fields = resources[resource];
  const method = request.method;

  if (method === 'GET' && !id) {
    if (resource === 'tasks') {
      return listTasks(db, new URL(request.url).searchParams, json);
    }
    const result = await db.prepare(
      `SELECT * FROM ${resource} ORDER BY createdAt DESC, id DESC`
    ).all();
    return json({ data: result.results });
  }

  if (method === 'GET' && id) {
    const row = await db.prepare(`SELECT * FROM ${resource} WHERE id = ?`)
      .bind(id).first();
    if (!row) throw new ApiError(404, 'Not found');
    return json({ data: row });
  }

  if (method === 'POST' && !id) {
    const body = await validate(db, resource, await readBody(request));
    const now = new Date().toISOString();
    const values = fields.map(key => body[key]);
    const columns = ['id', ...fields, 'createdAt', 'updatedAt'];
    const marks = columns.map(() => '?').join(', ');
    const row = await db.prepare(
      `INSERT INTO ${resource} (${columns.join(', ')})
       VALUES (${marks}) RETURNING *`
    ).bind(crypto.randomUUID(), ...values, now, now).first();
    return json({ data: row }, 201);
  }

  if (method === 'PUT' && id) {
    const body = await validate(db, resource, await readBody(request));
    const assignments = fields.map(key => `${key} = ?`).join(', ');
    const row = await db.prepare(
      `UPDATE ${resource} SET ${assignments}, updatedAt = ?
       WHERE id = ? RETURNING *`
    ).bind(...fields.map(key => body[key]), new Date().toISOString(), id)
      .first();
    if (!row) throw new ApiError(404, 'Not found');
    return json({ data: row });
  }

  if (method === 'DELETE' && id) {
    const result = await db.prepare(`DELETE FROM ${resource} WHERE id = ?`)
      .bind(id).run();
    if (!result.meta.changes) throw new ApiError(404, 'Not found');
    return new Response(null, { status: 204, headers: json.headers });
  }

  throw new ApiError(405, 'Method not allowed');
}

export async function handleApi(request, env) {
  const origin = request.headers.get('Origin');
  const headers = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Vary': 'Origin',
  });
  if (origins.has(origin)) {
    headers.set('Access-Control-Allow-Origin', origin);
    headers.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    headers.set('Access-Control-Allow-Headers', 'Content-Type');
  }
  const json = (body, status = 200) =>
    new Response(JSON.stringify(body), { status, headers });
  json.headers = headers;

  try {
    if (origin && !origins.has(origin)) {
      throw new ApiError(403, 'Origin not allowed');
    }
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers });
    }
    const path = new URL(request.url).pathname;
    if (path === '/api/health' && request.method === 'GET') {
      await env.DB.prepare('SELECT 1 AS ok').first();
      return json({ status: 'ok', database: 'connected' });
    }
    if (path === '/api/statistics' && request.method === 'GET') {
      return await statistics(env.DB, json);
    }
    const match = /^\/api\/(projects|tasks)(?:\/([^/]+))?\/?$/.exec(path);
    if (!match) throw new ApiError(404, 'Route not found');
    return await crud(request, env.DB, match[1], match[2], json);
  } catch (error) {
    if (error instanceof ApiError) {
      return json({ error: error.message }, error.status);
    }
    console.error(error);
    return json({ error: 'Internal server error' }, 500);
  }
}
