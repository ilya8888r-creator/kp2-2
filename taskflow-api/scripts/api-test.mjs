// taskflow-api/scripts/api-test.mjs
// Перевірка автентифікації та ізоляції даних. Перед запуском:
//   npx wrangler d1 migrations apply taskflow-db --local
//   npx wrangler dev --port 8787
// Запуск: npm test   (інша адреса: API_URL=http://localhost:8788 npm test)
// Акаунти й паролі генеруються випадково, токени не виводяться.
import { randomBytes } from 'node:crypto';

const API = `${process.env.API_URL || 'http://localhost:8787'}/api`;
const run = randomBytes(4).toString('hex');
const secret = () => randomBytes(12).toString('hex');
const a = { email: `test-a-${run}@example.test`, password: secret() };
const b = { email: `test-b-${run}@example.test`, password: secret() };

const rows = [];
let failed = 0;

async function call(method, path, { token, data } = {}) {
  const response = await fetch(`${API}${path}`, {
    method,
    headers: {
      ...(data !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(data !== undefined ? { body: JSON.stringify(data) } : {}),
  });
  return { status: response.status, headers: response.headers, json: await response.json() };
}

function check(no, name, expected, result, condition = true) {
  const ok = result.status === expected && Boolean(condition);
  if (!ok) failed += 1;
  rows.push({ '№': no, 'Сценарій': name, 'Очікувано': expected,
    'Отримано': result.status, 'Результат': ok ? 'OK' : 'FAIL' });
}

let r = await call('POST', '/auth/register', { data: a });
let tokenA = r.json.token;
const userA = r.json.user;
check('1', 'POST /auth/register, новий email', 201, r, /^[a-f0-9]{64}$/.test(tokenA));

r = await call('POST', '/auth/register', { data: a });
check('2', 'Повторна реєстрація email', 409, r);

r = await call('POST', '/auth/login', { data: { ...a, password: secret() } });
check('3', 'POST /auth/login, неправильний пароль', 401, r, r.json.error === 'Invalid credentials');

r = await call('POST', '/auth/login', { data: a });
check('4', 'POST /auth/login, правильний пароль', 200, r, r.json.token && r.json.token !== tokenA);
tokenA = r.json.token;

r = await call('GET', '/tasks');
check('5', 'GET /tasks без токена', 401, r);

r = await call('GET', '/auth/me', { token: tokenA });
check('6', 'GET /auth/me з tokenA', 200, r, r.json.email === a.email && !('password_hash' in r.json));

r = await call('POST', '/projects', { token: tokenA, data: { name: 'Project A' } });
const projectA = r.json;
check('7a', 'POST /projects з tokenA', 201, r, projectA.owner_id === userA.id);

const taskData = { title: 'Task A', description: 'Lab', status: 'todo',
  priority: 'medium', projectId: projectA.id };
r = await call('POST', '/tasks', { token: tokenA, data: taskData });
const taskA = r.json;
check('7b', 'POST /tasks з tokenA', 201, r, taskA.owner_id === userA.id);

r = await call('POST', '/auth/register', { data: b });
const tokenB = r.json.token;
const userB = r.json.user;

r = await call('GET', '/tasks', { token: tokenB });
check('8', 'GET /tasks з tokenB: немає записів A', 200, r, r.json.length === 0);

r = await call('GET', `/tasks/${taskA.id}`, { token: tokenB });
check('9', 'GET /tasks/{idA} з tokenB', 404, r);

r = await call('PUT', `/tasks/${taskA.id}`, { token: tokenB, data: { ...taskData, projectId: null } });
check('10', 'PUT /tasks/{idA} з tokenB', 404, r);

r = await call('DELETE', `/tasks/${taskA.id}`, { token: tokenB });
check('11', 'DELETE /tasks/{idA} з tokenB', 404, r);

r = await call('POST', '/tasks', { token: tokenB, data: taskData });
check('12', 'POST /tasks з чужим projectId', 404, r, r.json.error === 'Project not found');

r = await call('PUT', `/tasks/${taskA.id}`, { token: tokenA, data: { ...taskData, status: 'done', priority: 'high' } });
check('13', 'PUT /tasks/{idA} з tokenA', 200, r, r.json.status === 'done' && r.json.priority === 'high');

r = await call('DELETE', `/projects/${projectA.id}`, { token: tokenA });
check('14', 'DELETE /projects/{idA} із завданням', 409, r);

// Додатково: підміна власника через JSON.
r = await call('POST', '/tasks', { token: tokenA, data: { title: 'Owner test', owner_id: userB.id } });
const spoofed = r.json;
check('18', 'POST /tasks з owner_id користувача B', 201, r, spoofed.owner_id === userA.id);

r = await call('PUT', `/tasks/${spoofed.id}`, { token: tokenA, data: { title: 'Owner test', owner_id: userB.id } });
check('19', 'PUT /tasks/{id} з owner_id користувача B', 200, r, r.json.owner_id === userA.id);

r = await call('GET', '/tasks', { token: tokenB });
check('20', 'GET /tasks з tokenB після підміни', 200, r, r.json.length === 0);

r = await call('GET', '/statistics', { token: tokenA });
check('21', 'GET /statistics з tokenA', 200, r, r.json.total === 2 && r.json.byStatus.done === 1);

r = await call('GET', '/statistics');
check('22', 'GET /statistics без токена', 401, r);

r = await call('GET', '/tasks?status=done', { token: tokenA });
check('23', 'GET /tasks?status=done з tokenA', 200, r, r.json.length === 1 && r.json[0].id === taskA.id);

r = await call('GET', '/tasks?limit=1&offset=1', { token: tokenA });
check('24', 'GET /tasks?limit=1&offset=1', 200, r, r.json.length === 1 && r.json[0].id === taskA.id);

r = await call('GET', '/tasks', { token: tokenA });
check('25', 'Cache-Control приватної відповіді', 200, r, r.headers.get('cache-control') === 'no-store');

r = await call('DELETE', `/tasks/${taskA.id}`, { token: tokenA });
check('26', 'DELETE власного завдання', 200, r);

r = await call('DELETE', `/projects/${projectA.id}`, { token: tokenA });
check('27', 'DELETE порожнього проєкту', 200, r);

await call('DELETE', `/tasks/${spoofed.id}`, { token: tokenA });

r = await call('POST', '/auth/logout', { token: tokenA });
check('15', 'POST /auth/logout з tokenA', 200, r);

r = await call('GET', '/auth/me', { token: tokenA });
check('16', 'GET /auth/me зі старим tokenA', 401, r);

r = await call('GET', '/tasks', { token: 'f'.repeat(64) });
check('17', 'GET /tasks з вигаданим токеном', 401, r);

// Додатково: 5 невдалих спроб входу, шоста блокується навіть із правильним паролем.
const wrong = [];
for (let i = 0; i < 5; i += 1) {
  wrong.push((await call('POST', '/auth/login', { data: { ...b, password: secret() } })).status);
}
r = await call('POST', '/auth/login', { data: b });
check('28', 'Шоста спроба входу за 15 хвилин', 429, r,
  wrong.every(status => status === 401) && Number(r.headers.get('retry-after')) > 0);

r = await call('POST', '/auth/login', { data: a });
check('29', 'Вхід іншого користувача не блокується', 200, r);

r = await call('POST', '/auth/register', { data: { email: `short-${run}@example.test`, password: 'short' } });
check('30', 'Реєстрація з коротким паролем', 400, r);

// Версія статусу та PATCH (практична № 12).
r = await call('POST', '/auth/login', { data: a });
tokenA = r.json.token;
r = await call('POST', '/tasks', { token: tokenA, data: { title: 'Картка дошки' } });
const card = r.json;
const statusPath = `/tasks/${card.id}/status`;
const readCard = async () => (await call('GET', `/tasks/${card.id}`, { token: tokenA })).json;
check('31', 'Нова картка: status_version = 0', 201, r, card.status_version === 0);

r = await call('PATCH', statusPath, { token: tokenA, data: { status: 'in_progress', version: 0 } });
let current = await readCard();
check('32', 'PATCH статусу з версією 0', 200, r, current.status === 'in_progress' && current.status_version === 1);

r = await call('PATCH', statusPath, { token: tokenA, data: { status: 'in_progress', version: 0 } });
current = await readCard();
check('33', 'Повтор того самого PATCH', 200, r, current.status_version === 1);

r = await call('PATCH', statusPath, { token: tokenA, data: { status: 'done', version: 0 } });
current = await readCard();
check('34', 'PATCH зі старою версією, інший статус', 409, r, current.status === 'in_progress' && current.status_version === 1);

r = await call('PATCH', statusPath, { token: tokenB, data: { status: 'done', version: 1 } });
check('35', 'PATCH чужої картки', 404, r);

r = await call('PATCH', statusPath, { data: { status: 'done', version: 1 } });
check('36', 'PATCH без токена', 401, r);

r = await call('PATCH', statusPath, { token: tokenA, data: { status: 'done', version: '1' } });
check('37', 'PATCH з некоректною версією', 400, r);

r = await call('PUT', `/tasks/${card.id}`, { token: tokenA, data: { title: 'Картка дошки', description: 'Новий опис', status: 'in_progress' } });
current = await readCard();
check('38', 'PUT без зміни статусу: версія та сама', 200, r, current.status_version === 1);

r = await call('PUT', `/tasks/${card.id}`, { token: tokenA, data: { title: 'Картка дошки', status: 'done' } });
current = await readCard();
check('39', 'PUT зі зміною статусу: версія + 1', 200, r, current.status_version === 2);

await call('DELETE', `/tasks/${card.id}`, { token: tokenA });
r = await call('PATCH', statusPath, { token: tokenA, data: { status: 'todo', version: 2 } });
check('40', 'PATCH видаленої картки', 404, r);

rows.sort((x, y) => x['№'].localeCompare(y['№'], 'en', { numeric: true }));
console.table(rows);
console.log(`Пройдено ${rows.length - failed} з ${rows.length}`);
process.exitCode = failed ? 1 : 0;
