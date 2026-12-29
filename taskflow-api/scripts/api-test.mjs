// taskflow-api/scripts/api-test.mjs
// Перевірка REST API з D1. Перед запуском:
//   npx wrangler d1 migrations apply taskflow-db --local
//   npx wrangler dev --port 8787
// Запуск: npm test   (інша адреса: API_URL=http://localhost:8788 npm test)
// Сценарії 6 (перезапуск Worker) і 15 (зупинений Worker) перевіряються вручну.

const API = `${process.env.API_URL || 'http://localhost:8787'}/api`;
const ORIGIN = 'http://localhost:5173';
const MISSING = '00000000-0000-4000-8000-000000000000';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

const rows = [];
let failed = 0;

async function call(method, path, body, headers = {}) {
  const init = { method, headers };
  if (body !== undefined) {
    init.headers = { 'Content-Type': 'application/json', ...headers };
    init.body = typeof body === 'string' ? body : JSON.stringify(body);
  }
  const response = await fetch(`${API}${path}`, init);
  const text = await response.text();
  return { status: response.status, headers: response.headers, text, json: text ? JSON.parse(text) : null };
}

function check(no, name, expected, result, condition = true) {
  const ok = result.status === expected && Boolean(condition);
  if (!ok) {
    failed += 1;
    console.error(`FAIL ${no}: ${result.status} ${result.text}`);
  }
  rows.push({ '№': no, 'Перевірка': name, 'Очікувано': expected, 'Отримано': result.status, 'Результат': ok ? 'OK' : 'FAIL' });
}

let r = await call('GET', '/health');
check('1', 'GET /health', 200, r, r.json.database === 'connected');

r = await call('POST', '/projects', { name: 'Тестовий проєкт', description: 'api-test' });
const project = r.json.data;
check('2', 'POST /projects', 201, r, UUID.test(project?.id));

r = await call('GET', `/projects/${project.id}`);
check('3', 'GET /projects/:id', 200, r, r.json.data.name === 'Тестовий проєкт');

const base = { title: 'Тестове завдання', description: 'api-test', status: 'todo', priority: 'high', projectId: project.id };
r = await call('POST', '/tasks', base);
const task = r.json.data;
check('4', 'POST /tasks з projectId', 201, r, task?.projectId === project.id);

r = await call('PUT', `/tasks/${task.id}`, { ...base, status: 'done' });
check('5', 'PUT /tasks/:id, status: done', 200, r, r.json.data.status === 'done');

r = await call('POST', '/tasks', { title: ' ' });
check('7', 'POST /tasks, порожня назва', 400, r, r.json.error === 'title: invalid length');

r = await call('POST', '/tasks', { title: 'Тест', status: 'invalid' });
check('8', 'POST /tasks, status: invalid', 400, r, r.json.error === 'Invalid status');

r = await call('POST', '/tasks', { title: 'Тест', projectId: MISSING });
check('9', 'POST /tasks, немає проєкту', 400, r, r.json.error === 'Project not found');

r = await call('GET', '/tasks/nonexistent');
check('10', 'GET /tasks/nonexistent', 404, r);

// Додаткові завдання перевіряємо, доки тестове завдання існує.
r = await call('GET', '/tasks?status=done');
check('16', 'GET /tasks?status=done', 200, r, r.json.data.some(t => t.id === task.id) && r.json.data.every(t => t.status === 'done'));

r = await call('GET', '/tasks?status=progress');
check('17', 'GET /tasks?status=progress', 400, r);

r = await call('GET', `/tasks?q=${encodeURIComponent('стове зав')}`);
check('18', 'GET /tasks?q= (частина назви)', 200, r, r.json.data.some(t => t.id === task.id));

r = await call('GET', `/tasks?q=${encodeURIComponent("%' OR 1=1 --")}`);
check('19', 'GET /tasks?q= (SQL-ін’єкція)', 200, r, r.json.data.length === 0);

r = await call('PUT', `/tasks/${task.id}`, { ...base, status: 'done', dueDate: '2027-01-15' });
check('20', 'PUT /tasks/:id з dueDate', 200, r, r.json.data.dueDate === '2027-01-15');

r = await call('POST', '/tasks', { title: 'Тест', dueDate: '2027-02-31' });
check('21', 'POST /tasks, дата 2027-02-31', 400, r, r.json.error === 'Invalid dueDate');

const all = await call('GET', '/tasks');
r = await call('GET', '/statistics');
check('22', 'GET /statistics', 200, r, r.json.data.total === all.json.data.length
  && r.json.data.byStatus.done === all.json.data.filter(t => t.status === 'done').length);

r = await call('GET', '/tasks?limit=1&offset=0');
check('23', 'GET /tasks?limit=1&offset=0', 200, r, r.json.data.length === 1 && r.json.total === all.json.data.length);

r = await call('GET', '/tasks?limit=101');
check('24', 'GET /tasks?limit=101', 400, r);

r = await call('GET', '/tasks?offset=-1');
check('25', 'GET /tasks?offset=-1', 400, r);

r = await call('DELETE', `/projects/${project.id}`);
check('11', 'DELETE /projects/:id', 204, r, r.text === '');

r = await call('GET', `/tasks/${task.id}`);
check('12', 'GET /tasks/:id після видалення', 200, r, r.json.data.projectId === null);

r = await call('DELETE', `/tasks/${task.id}`);
check('13a', 'DELETE /tasks/:id', 204, r, r.text === '');

r = await call('GET', `/tasks/${task.id}`);
check('13b', 'GET після видалення', 404, r);

r = await call('OPTIONS', '/tasks', undefined, { Origin: ORIGIN, 'Access-Control-Request-Method': 'PUT' });
check('14', 'OPTIONS з Origin localhost:5173', 204, r, r.headers.get('access-control-allow-origin') === ORIGIN
  && r.headers.get('access-control-allow-methods').includes('PUT'));

r = await call('DELETE', `/tasks/${MISSING}`);
check('26', 'DELETE неіснуючого завдання', 404, r);

r = await call('POST', '/tasks', '{title:');
check('27', 'POST з помилковим JSON', 400, r, r.json.error === 'Invalid JSON');

r = await call('POST', '/tasks', 'title=1', { 'Content-Type': 'text/plain' });
check('28', 'POST без application/json', 415, r);

r = await call('DELETE', '/tasks');
check('29', 'DELETE /tasks без ID', 405, r);

r = await call('GET', '/tasks', undefined, { Origin: 'http://evil.example' });
check('30', 'GET з чужим Origin', 403, r, !r.headers.get('access-control-allow-origin'));

// Маршрути роботи № 9, які збережено.
r = await call('POST', '/tasks/validate', { title: 'Перевірка', status: 'progress' });
check('31', 'POST /tasks/validate (№ 9)', 200, r, r.json.valid === true);

r = await call('GET', '/stats');
check('32', 'GET /stats (№ 9)', 200, r, r.json.data.total === 3);

rows.sort((a, b) => a['№'].localeCompare(b['№'], 'en', { numeric: true }));
console.table(rows);
console.log(`Пройдено ${rows.length - failed} з ${rows.length}`);
process.exitCode = failed ? 1 : 0;
