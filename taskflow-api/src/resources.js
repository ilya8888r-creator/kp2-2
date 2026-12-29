// taskflow-api/src/resources.js — CRUD проєктів і завдань з перевіркою власника.
// owner завжди береться із сесії; поле owner_id з JSON клієнта ігнорується.
import { HttpError, json, body, text } from './http.js';

const statuses = ['todo', 'in_progress', 'done'];
const priorities = ['low', 'medium', 'high'];
const columns = {
  projects: ['name', 'description'],
  tasks: ['title', 'description', 'status', 'priority', 'projectId', 'dueDate'],
};
export const UUID = '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}';
const route = new RegExp(`^/api/(tasks|projects)(?:/(${UUID}))?$`);

function choice(value, values) {
  if (!values.includes(value)) throw new HttpError(400, 'Invalid value');
  return value;
}

// Дедлайн з роботи № 10: реальна дата YYYY-MM-DD або null.
function date(value) {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const parsed = new Date(`${value}T00:00:00Z`);
    if (!Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value)) {
      return value;
    }
  }
  throw new HttpError(400, 'Invalid date');
}

async function values(db, table, data, owner) {
  const description = text(data.description ?? '', 2000, false);
  if (table === 'projects') return [text(data.name, 100), description];
  const project = data.projectId ?? null;
  if (project !== null) {
    if (typeof project !== 'string') throw new HttpError(400, 'Invalid project');
    const row = await db.prepare(`SELECT id FROM projects
        WHERE id = ? AND owner_id = ?`).bind(project, owner).first();
    if (!row) throw new HttpError(404, 'Project not found');
  }
  return [text(data.title, 150), description,
    choice(data.status ?? 'todo', statuses),
    choice(data.priority ?? 'medium', priorities), project, date(data.dueDate)];
}

function integer(value, min, max) {
  const number = Number(value);
  if (!/^\d+$/.test(value) || number < min || number > max) {
    throw new HttpError(400, 'Invalid pagination');
  }
  return number;
}

// Параметри status, q, limit та offset з роботи № 10, тепер у межах власника.
async function list(db, table, params, owner) {
  const where = ['owner_id = ?'];
  const args = [owner];
  if (table === 'tasks' && params.has('status')) {
    where.push('status = ?');
    args.push(choice(params.get('status'), statuses));
  }
  if (table === 'tasks' && params.get('q')?.trim()) {
    // D1 обмежує довжину шаблону LIKE 50 байтами.
    const pattern = `%${params.get('q').trim().replace(/[\\%_]/g, '\\$&')}%`;
    if (new TextEncoder().encode(pattern).length > 50) {
      throw new HttpError(400, 'Search is too long');
    }
    where.push("title LIKE ? ESCAPE '\\'");
    args.push(pattern);
  }
  let page = '';
  if (params.has('limit') || params.has('offset')) {
    page = 'LIMIT ? OFFSET ?';
    args.push(integer(params.get('limit') ?? '100', 1, 100),
      integer(params.get('offset') ?? '0', 0, Number.MAX_SAFE_INTEGER));
  }
  const { results } = await db.prepare(`SELECT * FROM ${table}
      WHERE ${where.join(' AND ')} ORDER BY createdAt DESC, id DESC ${page}`)
    .bind(...args).all();
  return results;
}

export async function statistics(db, owner) {
  const { results } = await db.prepare(`SELECT status, COUNT(*) AS count
      FROM tasks WHERE owner_id = ? GROUP BY status`).bind(owner).all();
  const byStatus = Object.fromEntries(statuses.map(status => [status, 0]));
  for (const row of results) byStatus[row.status] = row.count;
  const total = results.reduce((sum, row) => sum + row.count, 0);
  return json({ total, byStatus });
}

export async function resourceRoute(request, db, path, owner) {
  const match = path.match(route);
  if (!match) throw new HttpError(404, 'Not found');
  const [, table, id = null] = match;
  const method = request.method;
  const fields = columns[table];

  if (method === 'GET' && id === null) {
    const { searchParams } = new URL(request.url);
    return json(await list(db, table, searchParams, owner));
  }

  if (method === 'GET' && id !== null) {
    const row = await db.prepare(`SELECT * FROM ${table}
        WHERE id = ? AND owner_id = ?`).bind(id, owner).first();
    if (!row) throw new HttpError(404, 'Not found');
    return json(row);
  }

  if (method === 'POST' && id === null) {
    const v = await values(db, table, await body(request), owner);
    const time = new Date().toISOString();
    const placeholders = fields.map(() => '?').join(', ');
    const row = await db.prepare(`INSERT INTO ${table}
        (id, ${fields.join(', ')}, createdAt, updatedAt, owner_id)
        VALUES (?, ${placeholders}, ?, ?, ?) RETURNING *`)
      .bind(crypto.randomUUID(), ...v, time, time, owner).first();
    return json(row, 201);
  }

  if (method === 'PUT' && id !== null) {
    const v = await values(db, table, await body(request), owner);
    const assignments = fields.map(f => `${f} = ?`).join(', ');
    const row = await db.prepare(`UPDATE ${table}
        SET ${assignments}, updatedAt = ?
        WHERE id = ? AND owner_id = ? RETURNING *`)
      .bind(...v, new Date().toISOString(), id, owner).first();
    if (!row) throw new HttpError(404, 'Not found');
    return json(row);
  }

  if (method === 'DELETE' && id !== null) {
    if (table === 'projects') {
      const task = await db.prepare(`SELECT id FROM tasks
          WHERE projectId = ? AND owner_id = ? LIMIT 1`)
        .bind(id, owner).first();
      if (task) throw new HttpError(409, 'Project is not empty');
    }
    const result = await db.prepare(`DELETE FROM ${table}
        WHERE id = ? AND owner_id = ?`).bind(id, owner).run();
    if (!result.meta.changes) throw new HttpError(404, 'Not found');
    return json({ ok: true });
  }

  throw new HttpError(405, 'Method not allowed');
}
