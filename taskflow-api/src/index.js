// taskflow-api/src/index.js
// Навчальний REST API для TaskFlow. Дані демонстраційні (без БД).
// Практична робота № 9 (завдання 2/12): маршрути, валідація, HTTP-коди, CORS.
// Додаткові завдання: 1 — фільтр priority, 2 — limit/offset, 3 — GET /api/stats.

const DEMO_TASKS = [
  {
    id: 1,
    title: 'Підготувати макет інтерфейсу',
    description: 'Перевірити компоненти Framework7',
    status: 'done',
    priority: 'medium',
  },
  {
    id: 2,
    title: 'Реалізувати Kanban-дошку',
    description: 'Налаштувати колонки за статусами',
    status: 'progress',
    priority: 'high',
  },
  {
    id: 3,
    title: 'Перевірити роботу офлайн',
    description: 'Протестувати дані в IndexedDB',
    status: 'todo',
    priority: 'low',
  },
]

const STATUSES = ['todo', 'progress', 'done']
const PRIORITIES = ['low', 'medium', 'high']

// Межі посторінкового виведення (додаткове завдання 2).
const MAX_LIMIT = 100

const ALLOWED_ORIGINS = new Set([
  'http://localhost:5173',
  'http://127.0.0.1:5173',
])

function corsHeaders(origin) {
  const headers = {
    Vary: 'Origin',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '600',
  }

  if (origin && ALLOWED_ORIGINS.has(origin)) {
    headers['Access-Control-Allow-Origin'] = origin
  }

  return headers
}

function jsonResponse(data, status, cors, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...cors,
      ...extraHeaders,
    },
  })
}

function methodNotAllowed(cors, allowed) {
  return jsonResponse(
    { error: 'Method Not Allowed', message: 'HTTP-метод не підтримується.' },
    405,
    cors,
    { Allow: allowed },
  )
}

function validationError(cors, fields) {
  return jsonResponse({ error: 'Validation Error', fields }, 422, cors)
}

// Додаткове завдання 2: перевірка limit та offset.
// Повертає число або null, якщо параметр не передано; undefined — якщо значення некоректне.
function parseNonNegativeInt(value) {
  if (value === null) return null
  if (!/^\d+$/.test(value)) return undefined
  return Number(value)
}

function validateTask(payload) {
  const errors = {}
  const title = typeof payload.title === 'string' ? payload.title.trim() : ''
  const description =
    typeof payload.description === 'string' ? payload.description.trim() : ''
  const status = payload.status ?? 'todo'
  const priority = payload.priority ?? 'medium'

  if (title.length === 0 || title.length > 120) {
    errors.title = 'Назва повинна містити від 1 до 120 символів.'
  }

  if (description.length > 500) {
    errors.description = 'Опис не може перевищувати 500 символів.'
  }

  if (!STATUSES.includes(status)) {
    errors.status = 'Недопустимий статус завдання.'
  }

  if (!PRIORITIES.includes(priority)) {
    errors.priority = 'Недопустимий пріоритет завдання.'
  }

  return {
    errors,
    normalized: { title, description, status, priority },
  }
}

// Додаткове завдання 3: статистика за демонстраційним масивом.
function buildStats() {
  const byStatus = Object.fromEntries(STATUSES.map((status) => [status, 0]))
  const byPriority = Object.fromEntries(PRIORITIES.map((priority) => [priority, 0]))

  for (const task of DEMO_TASKS) {
    byStatus[task.status] += 1
    byPriority[task.priority] += 1
  }

  return { total: DEMO_TASKS.length, byStatus, byPriority }
}

export default {
  async fetch(request) {
    const url = new URL(request.url)
    const path = url.pathname.replace(/\/+$/, '') || '/'
    const method = request.method.toUpperCase()
    const origin = request.headers.get('Origin')
    const cors = corsHeaders(origin)

    if (method === 'OPTIONS') {
      if (origin && !ALLOWED_ORIGINS.has(origin)) {
        return new Response(null, { status: 403, headers: cors })
      }
      return new Response(null, { status: 204, headers: cors })
    }

    if (path === '/api/health') {
      if (method !== 'GET') return methodNotAllowed(cors, 'GET, OPTIONS')
      return jsonResponse({ status: 'ok', service: 'taskflow-api' }, 200, cors)
    }

    if (path === '/api/stats') {
      if (method !== 'GET') return methodNotAllowed(cors, 'GET, OPTIONS')
      return jsonResponse({ data: buildStats() }, 200, cors)
    }

    if (path === '/api/tasks') {
      if (method !== 'GET') return methodNotAllowed(cors, 'GET, OPTIONS')

      const status = url.searchParams.get('status')
      const priority = url.searchParams.get('priority')
      const search = (url.searchParams.get('q') ?? '').trim().toLowerCase()
      const limit = parseNonNegativeInt(url.searchParams.get('limit'))
      const offset = parseNonNegativeInt(url.searchParams.get('offset'))

      const fields = {}
      if (status && !STATUSES.includes(status)) {
        fields.status = 'Невідомий статус фільтра.'
      }
      if (priority && !PRIORITIES.includes(priority)) {
        fields.priority = 'Невідомий пріоритет фільтра.'
      }
      if (limit === undefined || (limit !== null && (limit < 1 || limit > MAX_LIMIT))) {
        fields.limit = `limit має бути цілим числом від 1 до ${MAX_LIMIT}.`
      }
      if (offset === undefined) {
        fields.offset = 'offset має бути цілим невід’ємним числом.'
      }
      if (Object.keys(fields).length > 0) {
        return validationError(cors, fields)
      }

      const items = DEMO_TASKS.filter((task) =>
        (!status || task.status === status) &&
        (!priority || task.priority === priority) &&
        (!search || `${task.title} ${task.description}`.toLowerCase().includes(search)),
      )

      // Без limit/offset відповідь повністю відповідає базовому контракту { data, total }.
      if (limit === null && offset === null) {
        return jsonResponse({ data: items, total: items.length }, 200, cors)
      }

      const start = offset ?? 0
      const size = limit ?? MAX_LIMIT
      const page = items.slice(start, start + size)
      return jsonResponse(
        { data: page, total: items.length, limit: size, offset: start },
        200,
        cors,
      )
    }

    const taskRoute = path.match(/^\/api\/tasks\/(\d+)$/)
    if (taskRoute) {
      if (method !== 'GET') return methodNotAllowed(cors, 'GET, OPTIONS')
      const task = DEMO_TASKS.find((item) => item.id === Number(taskRoute[1]))
      if (!task) {
        return jsonResponse({ error: 'Not Found', message: 'Завдання не знайдено.' }, 404, cors)
      }
      return jsonResponse({ data: task }, 200, cors)
    }

    if (path === '/api/tasks/validate') {
      if (method !== 'POST') return methodNotAllowed(cors, 'POST, OPTIONS')

      let payload
      try {
        payload = await request.json()
      } catch {
        return jsonResponse({ error: 'Bad Request', message: 'Некоректний JSON.' }, 400, cors)
      }

      if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
        return jsonResponse({ error: 'Bad Request', message: 'Очікується JSON-об’єкт.' }, 400, cors)
      }

      const result = validateTask(payload)
      if (Object.keys(result.errors).length > 0) {
        return validationError(cors, result.errors)
      }

      return jsonResponse({ valid: true, normalized: result.normalized,
        message: 'Дані перевірено. Збереження до D1 буде в роботі № 10.' }, 200, cors)
    }

    return jsonResponse({ error: 'Not Found', message: 'Маршрут не знайдено.' }, 404, cors)
  },
}
