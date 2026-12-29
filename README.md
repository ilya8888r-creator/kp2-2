# TaskFlow

Навчальний PWA-застосунок для керування завданнями та проєктами на Vue 3,
Framework7, Pinia і Vite.

## Запуск

```sh
npm install
npm run dev
```

## Збірка

```sh
npm run build
npm run preview
```

Застосунок містить головну сторінку, перелік завдань і сторінку з інформацією
про проєкт. Pinia централізує завдання, фільтри, проєкти та статистику, тож
зміни синхронізуються між сторінками без перезавантаження. На сторінці завдань
можна створювати проєкти, додавати й редагувати завдання, а також фільтрувати,
сортувати та групово змінювати їхній статус.

Завдання та проєкти зберігаються локально в IndexedDB (база `taskflow-db`,
сховища `tasks`, `projects`, `metadata`) через модулі `src/services/database.js`
і `src/services/persistence.js`. Після перезавантаження сторінки стан Pinia
відновлюється з бази; демонстраційні дані записуються лише під час першого запуску. Нижня панель переходить між сторінками
за маршрутами Framework7.

## Серверні дані: REST API і Cloudflare D1

Серверна частина розміщена в окремому проєкті `taskflow-api/` (Cloudflare
Worker). З практичної № 10 проєкти та завдання API зберігаються в базі D1.
Сторінка `/server-data/` (посилання «Серверні дані» на головній) працює з ними
через `src/services/d1-client.js`. Локальні завдання в Pinia та IndexedDB
з D1 поки не синхронізуються.

```sh
# термінал 1
cd taskflow-api
npm install
npx wrangler d1 migrations apply taskflow-db --local
npx wrangler dev --port 8787

# термінал 2
npm run dev -- --port 5173 --strictPort
```

Адресу API можна змінити в `.env.local` (приклад у `.env.example`).
Модуль `src/services/taskflowApi.js` залишено з практичної № 9.
Документація маршрутів: `taskflow-api/README.md`.
