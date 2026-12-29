<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { dismiss, enqueue, readBoard } from '../services/boardDb.js';
import { isStatusConflict } from '../services/statusConflict.js';
import { syncBoard } from '../services/syncBoard.js';
import { session } from '../services/secureApi.js';

const props = defineProps({ owner: { type: String, required: true } });

const columns = [
  { status: 'todo', title: 'Нові' },
  { status: 'in_progress', title: 'У роботі' },
  { status: 'done', title: 'Виконано' },
];
const statusLabel = status => columns.find(c => c.status === status)?.title ?? status;

// Токен цього власника: синхронізація не піде від імені іншого акаунта.
const token = session.get();
const cards = ref([]);
const pending = ref([]);
const online = ref(navigator.onLine);
const syncing = ref(0);
const loaded = ref(false);
const error = ref('');

const issues = computed(() => pending.value.filter(edit => edit.issue));
// Черга містить усі незавершені зміни, конфлікти — лише ті, на які сервер відповів 409.
const conflictCount = computed(() => pending.value.filter(isStatusConflict).length);

// Намір користувача накладається на останній підтверджений знімок.
const board = computed(() => cards.value.map(card => {
  const edit = pending.value.find(item => item.taskId === card.id);
  return {
    ...card,
    server: card,
    status: edit && !edit.issue ? edit.status : card.status,
    waiting: Boolean(edit && !edit.issue),
    locked: Boolean(edit),
  };
}));

async function reload() {
  const state = await readBoard(props.owner);
  cards.value = state.cards;
  pending.value = state.pending;
}

async function sync() {
  error.value = '';
  syncing.value += 1;
  try {
    await syncBoard(props.owner, token);
    loaded.value = true;
  } catch (e) {
    if (navigator.onLine) error.value = e.message;
  } finally {
    syncing.value -= 1;
    await reload();
  }
}

async function move(card, event) {
  const status = event.target.value;
  if (status === card.status) return;
  try {
    await enqueue(props.owner, card.server, status);
  } catch (e) {
    event.target.value = card.status;
    await reload();
    error.value = e.name === 'ConstraintError'
      ? 'Попередня зміна цієї картки ще не узгоджена.'
      : 'Не вдалося зберегти зміну в браузері.';
    return;
  }
  await reload();
  if (navigator.onLine) await sync();
}

async function acceptServer(edit) {
  await dismiss(edit);
  await reload();
  if (navigator.onLine) await sync();
}

function connectionChanged() {
  online.value = navigator.onLine;
  if (online.value) sync();
}

function tabVisible() {
  if (document.visibilityState === 'visible' && navigator.onLine) sync();
}

onMounted(async () => {
  window.addEventListener('online', connectionChanged);
  window.addEventListener('offline', connectionChanged);
  document.addEventListener('visibilitychange', tabVisible);
  await reload();
  await sync();
});
onUnmounted(() => {
  window.removeEventListener('online', connectionChanged);
  window.removeEventListener('offline', connectionChanged);
  document.removeEventListener('visibilitychange', tabVisible);
});
</script>

<template>
  <div class="kanban">
    <div class="kanban-status" role="status">
      <span :class="online ? 'is-online' : 'is-offline'">{{ online ? 'Онлайн' : 'Офлайн' }}</span>
      <span>У черзі: {{ pending.length }}</span>
      <span :class="{ 'has-conflicts': conflictCount }">Конфліктів: {{ conflictCount }}</span>
      <span v-if="syncing">Синхронізація...</span>
      <button type="button" class="kanban-button" :disabled="syncing > 0" @click="sync">
        Синхронізувати
      </button>
    </div>
    <p v-if="error" role="alert" class="kanban-error">{{ error }}</p>

    <div v-for="edit in issues" :key="edit.key" class="kanban-issue" role="alert">
      <strong>{{ edit.title }}</strong>
      <span>{{ edit.issue }} Ваш вибір: «{{ statusLabel(edit.status) }}».</span>
      <button type="button" class="kanban-button" @click="acceptServer(edit)">
        {{ cards.some(card => card.id === edit.taskId) ? 'Прийняти стан сервера' : 'Прибрати' }}
      </button>
    </div>

    <p v-if="loaded && !board.length">Завдань ще немає. Створіть їх у розділі «Завдання і проєкти».</p>
    <div class="kanban-columns">
      <section v-for="column in columns" :key="column.status" :data-status="column.status">
        <h2>{{ column.title }} ({{ board.filter(card => card.status === column.status).length }})</h2>
        <article v-for="card in board.filter(item => item.status === column.status)" :key="card.id">
          <strong>{{ card.title }}</strong>
          <span v-if="card.waiting" class="kanban-waiting">Очікує</span>
          <label>Статус
            <select :value="card.status" :disabled="card.locked" @change="move(card, $event)">
              <option v-for="option in columns" :key="option.status" :value="option.status">
                {{ option.title }}
              </option>
            </select>
          </label>
        </article>
      </section>
    </div>
  </div>
</template>

<style scoped>
.kanban { max-width: 1100px; margin: 0 auto; padding: 0 16px 24px; }
.kanban-status { display: flex; flex-wrap: wrap; gap: 16px; align-items: center; margin: 12px 0; }
.kanban-button {
  width: auto; padding: 8px 14px; border: 1px solid #888; border-radius: 6px;
  color: inherit; background: transparent; cursor: pointer; font: inherit;
}
.kanban-button:disabled { opacity: .5; cursor: default; }
.is-online { color: #15803d; font-weight: 600; }
.is-offline { color: #b45309; font-weight: 600; }
.has-conflicts { color: #dc2626; font-weight: 600; }
.kanban-error { color: #dc2626; }
.kanban-issue {
  display: flex; flex-wrap: wrap; gap: 8px 16px; align-items: center;
  padding: 12px; margin: 12px 0; border: 1px solid #d97706; border-radius: 8px;
}
.kanban-columns { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 12px; }
section { padding: 12px; border-radius: 8px; background: rgba(128, 128, 128, .12); min-height: 120px; }
h2 { font-size: 16px; margin: 0 0 8px; }
article {
  display: grid; gap: 8px; padding: 12px; margin-bottom: 8px; border-radius: 8px;
  border: 1px solid rgba(128, 128, 128, .5); overflow-wrap: anywhere;
}
.kanban-waiting {
  justify-self: start; padding: 2px 8px; border-radius: 10px; font-size: 12px;
  color: #fff; background: #b45309;
}
select {
  display: block; width: 100%; padding: 8px; border: 1px solid #999; border-radius: 6px;
  color: inherit; background: transparent; box-sizing: border-box;
}
select:disabled { opacity: .6; }
</style>
