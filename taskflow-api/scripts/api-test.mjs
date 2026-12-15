// taskflow-api/scripts/api-test.mjs
// Перевірка контракту навчального API. Перед запуском: npx wrangler dev
// Запуск: npm test   (адресу можна змінити: API_URL=http://localhost:8788 npm test)

const API = process.env.API_URL || 'http://localhost:8787'
const ORIGIN = 'http://localhost:5173'

const json = (body) => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: typeof body === 'string' ? body : JSON.stringify(body),
})

const cases = [
  // Обов’язкові сценарії (розділ 6 методички)
  ['01', 'GET /api/health', '/api/health', {}, 200, (d) => d.status === 'ok'],
  ['02', 'GET /api/tasks', '/api/tasks', {}, 200, (d) => d.total === 3],
  ['03', 'GET /api/tasks?status=done', '/api/tasks?status=done', {}, 200, (d) => d.total === 1],
  ['04', 'GET /api/tasks?q=kanban', '/api/tasks?q=kanban', {}, 200, (d) => d.total === 1],
  ['05', 'GET /api/tasks/1', '/api/tasks/1', {}, 200, (d) => d.data?.id === 1],
  ['06', 'GET /api/tasks/999', '/api/tasks/999', {}, 404, (d) => d.error === 'Not Found'],
  ['07', 'GET /api/tasks?status=invalid', '/api/tasks?status=invalid', {}, 422, (d) => !!d.fields?.status],
  ['08', 'POST validate: коректні дані', '/api/tasks/validate',
    json({ title: 'Підготувати практичну роботу', description: 'Перевірити маршрути API', status: 'todo', priority: 'high' }),
    200, (d) => d.valid === true],
  ['09', 'POST validate: порожня назва', '/api/tasks/validate', json({ title: ' ' }), 422, (d) => !!d.fields?.title],
  ['10', 'POST validate: некоректний JSON', '/api/tasks/validate', json('{title:'), 400, (d) => d.error === 'Bad Request'],
  ['11', 'DELETE /api/tasks', '/api/tasks', { method: 'DELETE' }, 405, (d) => d.error === 'Method Not Allowed'],
  ['12', 'OPTIONS з дозволеним Origin', '/api/tasks/validate',
    { method: 'OPTIONS', headers: { Origin: ORIGIN, 'Access-Control-Request-Method': 'POST' } },
    204, (_, r) => r.headers.get('access-control-allow-origin') === ORIGIN],
  // Граничні випадки (крок 11)
  ['13', 'POST validate: назва 121 символ', '/api/tasks/validate', json({ title: 'a'.repeat(121) }), 422, (d) => !!d.fields?.title],
  ['14', 'POST validate: назва 120 символів', '/api/tasks/validate', json({ title: 'a'.repeat(120) }), 200, (d) => d.valid === true],
  ['15', 'POST validate: опис 501 символ', '/api/tasks/validate', json({ title: 'Опис', description: 'b'.repeat(501) }), 422, (d) => !!d.fields?.description],
  ['16', 'POST validate: невідомий статус', '/api/tasks/validate', json({ title: 'Статус', status: 'archived' }), 422, (d) => !!d.fields?.status],
  ['17', 'POST validate: невідомий пріоритет', '/api/tasks/validate', json({ title: 'Пріоритет', priority: 'urgent' }), 422, (d) => !!d.fields?.priority],
  ['18', 'POST validate: JSON-масив', '/api/tasks/validate', json([1, 2]), 400, (d) => d.error === 'Bad Request'],
  ['19', 'GET /api/unknown', '/api/unknown', {}, 404, (d) => d.message === 'Маршрут не знайдено.'],
  ['20', 'GET /api/tasks/validate', '/api/tasks/validate', {}, 405, (_, r) => r.headers.get('allow') === 'POST, OPTIONS'],
  ['21', 'OPTIONS з чужим Origin', '/api/tasks', { method: 'OPTIONS', headers: { Origin: 'http://evil.example' } }, 403, (_, r) => !r.headers.get('access-control-allow-origin')],
  // Додаткові завдання
  ['22', 'GET /api/tasks?priority=high', '/api/tasks?priority=high', {}, 200, (d) => d.total === 1 && d.data[0].id === 2],
  ['23', 'GET /api/tasks?priority=urgent', '/api/tasks?priority=urgent', {}, 422, (d) => !!d.fields?.priority],
  ['24', 'GET /api/tasks?limit=2&offset=1', '/api/tasks?limit=2&offset=1', {}, 200, (d) => d.data.length === 2 && d.data[0].id === 2 && d.total === 3],
  ['25', 'GET /api/tasks?offset=-1', '/api/tasks?offset=-1', {}, 422, (d) => !!d.fields?.offset],
  ['26', 'GET /api/tasks?limit=0', '/api/tasks?limit=0', {}, 422, (d) => !!d.fields?.limit],
  ['27', 'GET /api/stats', '/api/stats', {}, 200, (d) => d.data.total === 3 && d.data.byStatus.done === 1],
]

let passed = 0
const rows = []
for (const [no, name, path, init, expected, check] of cases) {
  const response = await fetch(`${API}${path}`, init)
  const text = await response.text()
  const data = text ? JSON.parse(text) : null
  const ok = response.status === expected && check(data ?? {}, response)
  if (ok) passed += 1
  rows.push({ '№': no, 'Перевірка': name, 'Очікувано': expected, 'Отримано': response.status, 'Результат': ok ? 'OK' : 'FAIL' })
}

console.table(rows)
console.log(`Пройдено ${passed} із ${cases.length}`)
process.exit(passed === cases.length ? 0 : 1)
