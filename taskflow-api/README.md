# taskflow-api

Навчальний REST API для PWA-застосунку TaskFlow на Cloudflare Workers з базою
даних Cloudflare D1 (практична робота № 10, завдання 2/13).

> API не має авторизації, тому запускайте його лише локально. `wrangler deploy`
> не виконувати до реалізації контролю доступу.

## Запуск

```sh
npm install
npx wrangler d1 migrations apply taskflow-db --local   # створити таблиці
npx wrangler dev --port 8787                           # http://localhost:8787
npm test                                               # 31 перевірка (сервер має бути запущений)
```

Локальна база лежить у `.wrangler/state` і зберігається між запусками Worker.

### Хмарна база

```sh
npx wrangler login
npx wrangler d1 create taskflow-db
```

Отриманий `database_id` вставте у `wrangler.jsonc` замість нульового UUID.
Локальна база прив’язана до `database_id`, тому після його заміни ще раз
виконайте `migrations apply taskflow-db --local`.

## Маршрути

| Метод | Шлях | Призначення | Успіх |
|---|---|---|---|
| GET | `/api/health` | Стан підключення до БД | 200 |
| GET | `/api/projects`, `/api/tasks` | Список `{ "data": [...] }` | 200 |
| GET | `/api/projects/:id`, `/api/tasks/:id` | Один запис `{ "data": {...} }` | 200 |
| POST | `/api/projects`, `/api/tasks` | Створення, UUID генерує сервер | 201 |
| PUT | `/api/projects/:id`, `/api/tasks/:id` | Повне оновлення запису | 200 |
| DELETE | `/api/projects/:id`, `/api/tasks/:id` | Видалення, відповідь без тіла | 204 |
| GET | `/api/statistics` | Кількість завдань за статусами (`GROUP BY`) | 200 |
| GET | `/api/stats` | Статистика демонстраційного масиву (робота № 9) | 200 |
| POST | `/api/tasks/validate` | Перевірка даних без збереження (робота № 9) | 200 |

Після видалення проєкту його завдання залишаються, а `projectId` стає `null`.

### Поля

| Ресурс | Поле | Правила |
|---|---|---|
| project | `name` | обов’язкове, 1–100 символів |
| project | `description` | до 2000 символів |
| task | `title` | обов’язкове, 1–150 символів |
| task | `description` | до 2000 символів |
| task | `status` | `todo` (типово), `in_progress`, `done` |
| task | `priority` | `low`, `medium` (типово), `high` |
| task | `projectId` | ID наявного проєкту або `null` |
| task | `dueDate` | `YYYY-MM-DD` або `null` |

### Параметри GET /api/tasks

| Параметр | Опис |
|---|---|
| `status` | фільтр за статусом |
| `q` | пошук за частиною назви (`LIKE`; для кирилиці регістр має значення) |
| `limit` | 1–100 |
| `offset` | ціле число від 0 |

Якщо передано `limit` або `offset`, відповідь додатково містить `total`,
`limit` і `offset`.

## Помилки

Формат: `{ "error": "..." }`.

| Код | Коли |
|---|---|
| 400 | некоректний JSON, поле або параметр |
| 403 | Origin не з переліку локальних адрес Vite |
| 404 | немає запису або маршруту |
| 405 | метод не підтримується |
| 415 | тіло не `application/json` |
| 500 | внутрішня помилка сервера |

Маршрути роботи № 9 зберегли власний формат помилок (`message`, `fields`, код 422).
