<script setup>
import { onMounted, ref } from 'vue';
import { api } from '../services/secureApi.js';
import { useAuthStore } from '../store/auth.js';

const statusLabels = { todo: 'Нове', in_progress: 'У процесі', done: 'Виконано' };
const priorityLabels = { low: 'Низький', medium: 'Середній', high: 'Високий' };

const auth = useAuthStore();
const kind = ref('tasks');
const rows = ref([]);
const projects = ref([]);
const editing = ref(null);
const title = ref('');
const description = ref('');
const status = ref('todo');
const priority = ref('medium');
const projectId = ref(null);
const dueDate = ref('');
const error = ref('');
const busy = ref(false);
const loaded = ref(false);

function reset() {
  editing.value = null; title.value = ''; description.value = '';
  status.value = 'todo'; priority.value = 'medium';
  projectId.value = null; dueDate.value = '';
}

async function load() {
  projects.value = await api('/projects');
  rows.value = kind.value === 'projects' ? projects.value : await api('/tasks');
  loaded.value = true;
}

async function run(action) {
  if (busy.value) return;
  busy.value = true; error.value = '';
  try { await action(); }
  catch (e) { error.value = e.message; }
  finally { busy.value = false; }
}

function changeKind() {
  reset();
  rows.value = [];
  loaded.value = false;
  run(load);
}

function edit(row) {
  editing.value = row.id; title.value = row.title ?? row.name;
  description.value = row.description ?? ''; status.value = row.status ?? 'todo';
  priority.value = row.priority ?? 'medium';
  projectId.value = row.projectId ?? null; dueDate.value = row.dueDate ?? '';
}

function save() {
  return run(async () => {
    const data = kind.value === 'projects'
      ? { name: title.value, description: description.value }
      : { title: title.value, description: description.value, status: status.value,
        priority: priority.value, projectId: projectId.value, dueDate: dueDate.value };
    const base = `/${kind.value}`;
    await api(editing.value === null ? base : `${base}/${editing.value}`,
      editing.value === null ? 'POST' : 'PUT', data);
    reset();
    await load();
  });
}

function remove(row) {
  if (!window.confirm(`Видалити «${row.title ?? row.name}»?`)) return;
  return run(async () => {
    await api(`/${kind.value}/${row.id}`, 'DELETE');
    reset();
    await load();
  });
}

function details(row) {
  if (kind.value === 'projects') return row.description;
  const project = projects.value.find(p => p.id === row.projectId)?.name ?? 'Без проєкту';
  return [statusLabels[row.status], priorityLabels[row.priority], project,
    row.dueDate && `до ${row.dueDate}`].filter(Boolean).join(' / ');
}

onMounted(() => run(load));
</script>

<template>
  <div class="workspace">
    <f7-block strong>
      <div class="account">
        <span>{{ auth.user.email }}</span>
        <f7-button :disabled="busy" @click="run(() => auth.logout())">Вийти</f7-button>
      </div>
      <label>Розділ
        <select v-model="kind" :disabled="busy" @change="changeKind">
          <option value="tasks">Завдання</option>
          <option value="projects">Проєкти</option>
        </select>
      </label>
      <form @submit.prevent="save">
        <fieldset :disabled="busy">
          <label>Назва
            <input v-model="title" required :maxlength="kind === 'projects' ? 100 : 150">
          </label>
          <label>Опис <textarea v-model="description" maxlength="2000" /></label>
          <template v-if="kind === 'tasks'">
            <label>Статус
              <select v-model="status">
                <option v-for="(label, value) in statusLabels" :key="value" :value="value">{{ label }}</option>
              </select>
            </label>
            <label>Пріоритет
              <select v-model="priority">
                <option v-for="(label, value) in priorityLabels" :key="value" :value="value">{{ label }}</option>
              </select>
            </label>
            <label>Проєкт
              <select v-model="projectId">
                <option :value="null">Без проєкту</option>
                <option v-for="p in projects" :key="p.id" :value="p.id">{{ p.name }}</option>
              </select>
            </label>
            <label>Дедлайн <input v-model="dueDate" type="date"></label>
          </template>
          <button class="button button-fill" type="submit">
            {{ editing === null ? 'Створити' : 'Зберегти' }}
          </button>
          <button class="button" type="button" @click="reset">Скасувати</button>
        </fieldset>
      </form>
      <p v-if="error" role="alert" class="workspace-error">{{ error }}</p>
      <p v-if="loaded && !rows.length">Немає записів</p>
    </f7-block>
    <f7-list v-if="rows.length" strong dividers>
      <f7-list-item v-for="row in rows" :key="row.id"
        :title="row.title ?? row.name" :footer="details(row)">
        <template #after>
          <f7-button :disabled="busy" @click="edit(row)">Ред.</f7-button>
          <f7-button :disabled="busy" @click="remove(row)">Вид.</f7-button>
        </template>
      </f7-list-item>
    </f7-list>
  </div>
</template>

<style scoped>
.workspace { max-width: 720px; margin: 0 auto; }
.account { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; }
fieldset { border: 0; padding: 0; margin: 12px 0 0; display: grid; gap: 10px; }
input, textarea, select {
  display: block; width: 100%; border: 1px solid #999; padding: 8px;
  border-radius: 6px; box-sizing: border-box; color: inherit; background: transparent;
}
.workspace-error { color: #dc2626; }
</style>
