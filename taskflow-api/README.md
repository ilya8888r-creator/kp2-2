# taskflow-api

Навчальний REST API для PWA-застосунку TaskFlow: Cloudflare Workers, Cloudflare
D1, облікові записи та сесії (практичні роботи № 11–12, завдання 2/14 і 2/15).

## Запуск

```sh
npm install
npx wrangler d1 migrations apply taskflow-db --local   # створити або оновити таблиці
npm run local                                          # http://127.0.0.1:8787
npm test                                               # 41 перевірка (сервер має бути запущений)
```

Worker також віддає клієнт із `../dist`, тому спершу виконайте `npm run build` у
корені репозиторію. Публікацію описано в кореневому `README.md`.

Хмарна база: `npx wrangler login`, потім `npx wrangler d1 create taskflow-db`.
Отриманий `database_id` вставте у `wrangler.jsonc` замість нульового UUID і ще
раз застосуйте міграції з `--local`, бо локальна база прив’язана до цього ID.

## Маршрути

| Метод | Шлях | Доступ | Успіх |
|---|---|---|---|
| GET | `/api/health` | усі | 200 `{ ok }` |
| POST | `/api/auth/register` | усі | 201 `{ token, user }` |
| POST | `/api/auth/login` | усі | 200 `{ token, user }` |
| GET | `/api/auth/me` | сесія | 200 `{ id, email }` |
| POST | `/api/auth/logout` | сесія | 200 `{ ok }` |
| GET | `/api/tasks`, `/api/projects` | сесія | 200, масив власних записів |
| POST | `/api/tasks`, `/api/projects` | сесія | 201, новий запис |
| GET, PUT | `/api/tasks/:id`, `/api/projects/:id` | власник | 200, запис |
| DELETE | `/api/tasks/:id`, `/api/projects/:id` | власник | 200 `{ ok }` |
| PATCH | `/api/tasks/:id/status` | власник | 200 `{ ok }` |
| GET | `/api/statistics` | сесія | 200 `{ total, byStatus }` |

Приватні запити передають `Authorization: Bearer <token>`.

`GET /api/tasks` приймає `status`, `q`, `limit` (1–100) та `offset`.

Поля завдання: `title` (1–150), `description` (до 2000), `status`
(`todo`, `in_progress`, `done`), `priority` (`low`, `medium`, `high`),
`projectId` (власний проєкт або `null`), `dueDate` (`YYYY-MM-DD` або `null`).
Поля проєкту: `name` (1–100), `description` (до 2000).

## Зміна статусу з версією

`PATCH /api/tasks/:id/status`, тіло `{ "status": "in_progress", "version": 0 }`.
`version` — це `status_version`, який клієнт бачив востаннє. Лічильник збільшує
тригер D1 за кожної зміни статусу.

| Стан картки | Відповідь |
|---|---|
| версія збігається | 200, статус змінено |
| версія інша, але потрібний статус уже встановлено (повтор) | 200, без змін |
| версія інша і статус інший | 409 |
| чужа або видалена картка | 404 |

## Безпека

- Пароль: scrypt (N=16384, r=8, p=5) з випадковою сіллю 16 байтів.
- Токен: 32 випадкові байти, у D1 зберігається лише SHA-256, строк дії 8 годин.
- Власник береться із сесії. `owner_id` у JSON клієнта ігнорується.
- Чужий запис повертає 404, як і неіснуючий.
- Вхід: 5 невдалих спроб на пару email + IP за 15 хвилин, далі 429 з `Retry-After`.

Записи, створені до міграції 0003, мають `owner_id = NULL` і нікому не видимі.

## Помилки

Формат `{ "error": "..." }`: 400 — некоректні дані, 401 — немає чинної сесії або
неправильні облікові дані, 404 — немає запису чи маршруту, 405 — метод не
підтримується, 409 — email зайнятий,
проєкт не порожній або статус змінено на іншому пристрої, 415 — тіло не JSON,
429 — забагато спроб входу, 500 — внутрішня помилка.
