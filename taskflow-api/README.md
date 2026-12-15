# taskflow-api

Навчальний REST API для PWA-застосунку TaskFlow на Cloudflare Workers
(практична робота № 9). Дані демонстраційні: масив із трьох завдань, без бази
даних. `POST /api/tasks/validate` лише перевіряє дані й нічого не зберігає.

## Запуск

```sh
npm install
npx wrangler dev        # http://localhost:8787
npm test                # 27 перевірок контракту (сервер має бути запущений)
```

Усі відповіді мають заголовки `Content-Type: application/json; charset=utf-8`
і `Cache-Control: no-store`. CORS дозволено для `http://localhost:5173` та
`http://127.0.0.1:5173`.

Допустимі значення: `status` — `todo`, `progress`, `done`;
`priority` — `low`, `medium`, `high`.

## Маршрути

| Метод | Шлях | Призначення | Успіх |
|---|---|---|---|
| GET | `/api/health` | Перевірка доступності | 200 |
| GET | `/api/tasks` | Перелік завдань, фільтри та сторінки | 200 |
| GET | `/api/tasks/{id}` | Одне завдання за числовим ID | 200 |
| GET | `/api/stats` | Кількість завдань за статусами й пріоритетами | 200 |
| POST | `/api/tasks/validate` | Перевірка даних нового завдання | 200 |
| OPTIONS | `/api/...` | CORS preflight | 204 |

### GET /api/health

```json
{ "status": "ok", "service": "taskflow-api" }
```

### GET /api/tasks

Параметри query string (усі необов’язкові):

| Параметр | Опис | Помилка |
|---|---|---|
| `status` | фільтр за статусом | 422, якщо значення невідоме |
| `priority` | фільтр за пріоритетом | 422, якщо значення невідоме |
| `q` | пошук у назві та описі (без урахування регістру) | — |
| `limit` | кількість записів на сторінці, 1–100 | 422 для 0, від’ємних і нечислових значень |
| `offset` | зсув від початку, ціле ≥ 0 | 422 для від’ємних і нечислових значень |

Приклад: `GET /api/tasks?status=done`

```json
{
  "data": [
    {
      "id": 1,
      "title": "Підготувати макет інтерфейсу",
      "description": "Перевірити компоненти Framework7",
      "status": "done",
      "priority": "medium"
    }
  ],
  "total": 1
}
```

Якщо передано `limit` або `offset`, у відповідь додаються ці поля, а `total`
показує кількість записів після фільтрів, але до поділу на сторінки.
Приклад: `GET /api/tasks?limit=1&offset=1`

```json
{ "data": [{ "id": 2, "title": "Реалізувати Kanban-дошку", "...": "..." }], "total": 3, "limit": 1, "offset": 1 }
```

Помилка: `GET /api/tasks?priority=urgent` → 422

```json
{ "error": "Validation Error", "fields": { "priority": "Невідомий пріоритет фільтра." } }
```

### GET /api/tasks/{id}

`GET /api/tasks/1` → 200, `{ "data": { "id": 1, ... } }`

`GET /api/tasks/999` → 404

```json
{ "error": "Not Found", "message": "Завдання не знайдено." }
```

### GET /api/stats

```json
{
  "data": {
    "total": 3,
    "byStatus": { "todo": 1, "progress": 1, "done": 1 },
    "byPriority": { "low": 1, "medium": 1, "high": 1 }
  }
}
```

### POST /api/tasks/validate

Правила: `title` — 1–120 символів після обрізання пробілів; `description` —
до 500 символів; `status` за замовчуванням `todo`; `priority` за
замовчуванням `medium`.

Запит:

```json
{ "title": "Перевірити HTTP API", "status": "todo", "priority": "high" }
```

Відповідь 200:

```json
{
  "valid": true,
  "normalized": { "title": "Перевірити HTTP API", "description": "", "status": "todo", "priority": "high" },
  "message": "Дані перевірено. Збереження до D1 буде в роботі № 10."
}
```

Помилки:

| Код | Коли | Тіло |
|---|---|---|
| 400 | тіло не є JSON або є масивом | `{ "error": "Bad Request", "message": "Некоректний JSON." }` |
| 422 | дані не проходять перевірку | `{ "error": "Validation Error", "fields": { "title": "...", "priority": "..." } }` |

### Загальні помилки

| Код | Коли |
|---|---|
| 404 | невідомий маршрут: `{ "error": "Not Found", "message": "Маршрут не знайдено." }` |
| 405 | метод не підтримується маршрутом; заголовок `Allow` містить дозволені методи |
| 403 | preflight `OPTIONS` з Origin, якого немає в `ALLOWED_ORIGINS` |
