<script setup>
import { computed, ref } from 'vue';
import { storeToRefs } from 'pinia';
import AppTabbar from '../components/AppTabbar.vue';
import TaskCard from '../components/TaskCard.vue';
import TaskForm from '../components/TaskForm.vue';
import TaskListControls from '../components/TaskListControls.vue';
import { useProjectsStore } from '../store/projects.js';
import { useTasksStore } from '../store/tasks.js';
import { persistenceState, retrySave } from '../services/persistence.js';
import '../css/task-components.css';
import '../css/task-list.css';
import '../css/persistence.css';

const taskStore = useTasksStore();
const projectStore = useProjectsStore();
const {
  tasks,
  searchText,
  selectedStatus,
  selectedPriority,
  selectedProject,
  sortOrder,
  onlyWithoutDueDate,
  totalTasks,
  completedTasks,
  visibleTasks,
} = storeToRefs(taskStore);
const { projects, projectStats } = storeToRefs(projectStore);

const showForm = ref(false);
const editingId = ref(null);
const newProjectTitle = ref('');
const projectError = ref('');

const completedPercent = computed(() => (
  totalTasks.value ? Math.round((completedTasks.value / totalTasks.value) * 100) : 0
));
const editingTask = computed(
  () => tasks.value.find((task) => task.id === editingId.value) ?? null,
);
const selectedProjectTitle = computed(
  () => projectStore.projectTitle(selectedProject.value),
);

const saveMessage = computed(() => {
  if (persistenceState.status === 'loading') return 'Завантаження локальних даних…';
  if (persistenceState.status === 'saving') return 'Збереження змін у IndexedDB…';
  if (persistenceState.status === 'saved') return 'Усі зміни збережено в цьому браузері.';
  return persistenceState.error || 'Помилка локального збереження.';
});

// Додаткове завдання 4: дата й час останнього успішного запису.
const lastSavedText = computed(() => (
  persistenceState.lastSavedAt
    ? new Intl.DateTimeFormat('uk-UA', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).format(persistenceState.lastSavedAt)
    : ''
));

// Додаткове завдання 1: експорт завдань і проєктів у JSON-файл.
function exportJson() {
  const data = {
    exportedAt: new Date().toISOString(),
    tasks: JSON.parse(JSON.stringify(tasks.value)),
    projects: JSON.parse(JSON.stringify(projects.value)),
  };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `taskflow-export-${data.exportedAt.slice(0, 10)}.json`;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function resetFilters() {
  taskStore.resetFilters();
}

function startCreate() {
  editingId.value = null;
  showForm.value = true;
}

function startEdit(id) {
  editingId.value = id;
  showForm.value = true;
}

function cancelForm() {
  editingId.value = null;
  showForm.value = false;
}

function saveTask(values) {
  const saved = values.id === null
    ? taskStore.addTask(values)
    : taskStore.updateTask(values);
  if (saved) cancelForm();
}

function handleDelete(id) {
  const task = tasks.value.find((item) => item.id === id);
  if (!task) return;

  const confirmed = window.confirm(`Видалити завдання «${task.title}»?`);
  if (!confirmed) return;

  if (taskStore.deleteTask(id) && editingId.value === id) {
    cancelForm();
  }
}

function createProject() {
  const result = projectStore.addProject(newProjectTitle.value);
  if (result.error) {
    projectError.value = result.error;
    return;
  }

  newProjectTitle.value = '';
  projectError.value = '';
  taskStore.setProjectFilter(result.project.id);
}

function moveSelectedProjectToProgress() {
  const count = tasks.value.filter(
    (task) => task.projectId === selectedProject.value && task.status !== 'progress',
  ).length;
  if (!count) {
    window.alert('Усі завдання цього проєкту вже мають статус «У роботі».');
    return;
  }

  const confirmed = window.confirm(
    `Перевести ${count} завдань проєкту «${selectedProjectTitle.value}» у статус «У роботі»?`,
  );
  if (confirmed) {
    taskStore.moveProjectTasksToProgress(selectedProject.value);
  }
}
</script>

<template>
  <f7-page name="tasks" class="tf3-page">
    <f7-navbar title="Мої завдання" />

    <div class="tf3-container">
      <section class="tf3-hero">
        <div class="tf3-eyebrow">TASKFLOW / TASK MANAGER</div>
        <h1>Керування завданнями</h1>
        <p>Pinia керує станом, IndexedDB зберігає завдання та проєкти локально.</p>

        <div class="tf3-stat-grid">
          <div class="tf3-stat">
            <span class="tf3-stat-label">Усього</span>
            <strong>{{ totalTasks }}</strong>
          </div>
          <div class="tf3-stat">
            <span class="tf3-stat-label">Виконано</span>
            <strong>{{ completedTasks }}</strong>
          </div>
          <div class="tf3-stat">
            <span class="tf3-stat-label">Виконано</span>
            <strong>{{ completedPercent }}%</strong>
          </div>
        </div>

        <button type="button" class="tf5-btn tf5-btn--primary tf5-new" @click="startCreate">
          + Додати завдання
        </button>
      </section>

      <section
        class="tf7-persistence"
        :class="`tf7-persistence--${persistenceState.status}`"
        role="status"
        aria-live="polite"
      >
        <strong>Локальне збереження</strong>
        <span>{{ saveMessage }}</span>
        <button
          v-if="persistenceState.canRetry"
          type="button"
          class="tf5-btn"
          @click="retrySave"
        >
          Повторити збереження
        </button>
        <button type="button" class="tf5-btn" @click="exportJson">Експорт JSON</button>
        <small v-if="lastSavedText">Останнє збереження: {{ lastSavedText }}</small>
      </section>

      <TaskForm
        v-if="showForm"
        :key="editingId ?? 'new'"
        :task="editingTask"
        :projects="projects"
        @save="saveTask"
        @cancel="cancelForm"
      />

      <section class="tf5-panel tf6-project-panel" aria-label="Проєкти">
        <h2>Мої проєкти</h2>
        <div class="tf6-project-list">
          <div v-for="project in projectStats" :key="project.id" class="tf6-project-pill">
            <span>{{ project.title }}</span>
            <strong>{{ project.taskCount }}</strong>
            <span class="tf6-project-progress">
              {{ project.completionPercent }}% виконано
            </span>
          </div>
        </div>

        <form class="tf6-project-form" @submit.prevent="createProject">
          <label>
            Назва нового проєкту
            <input
              v-model="newProjectTitle"
              type="text"
              maxlength="40"
              placeholder="Наприклад: Лабораторні"
            />
          </label>
          <button type="submit" class="tf5-btn tf5-btn--primary">Створити проєкт</button>
        </form>
        <p v-if="projectError" class="tf5-error" role="alert">{{ projectError }}</p>
      </section>

      <TaskListControls
        v-model:search="searchText"
        v-model:status="selectedStatus"
        v-model:priority="selectedPriority"
        v-model:sort="sortOrder"
        v-model:project="selectedProject"
        v-model:only-without-due-date="onlyWithoutDueDate"
        :projects="projects"
        @reset="resetFilters"
      />

      <div v-if="selectedProject !== 'all'" class="tf6-bulk-action">
        <span>Проєкт: <strong>{{ selectedProjectTitle }}</strong></span>
        <button type="button" class="tf5-btn" @click="moveSelectedProjectToProgress">
          Усі завдання проєкту — «У роботі»
        </button>
      </div>

      <section class="tf3-section">
        <div class="tf3-section-heading">
          <div>
            <div class="tf3-eyebrow">TASK LIST</div>
            <h2>Список завдань</h2>
          </div>
          <div class="tf3-counter">
            Показано: {{ visibleTasks.length }} із {{ totalTasks }}
          </div>
        </div>

        <div v-if="visibleTasks.length" class="tf3-task-grid">
          <TaskCard
            v-for="task in visibleTasks"
            :key="task.id"
            :task="task"
            :project-title="projectStore.projectTitle(task.projectId)"
            @status-change="taskStore.setTaskStatus"
            @priority-change="taskStore.setTaskPriority"
            @edit="startEdit"
            @delete="handleDelete"
          />
        </div>

        <div v-else class="tf5-empty">
          <p>За поточними умовами завдань не знайдено.</p>
          <button type="button" class="tf5-btn" @click="resetFilters">
            Показати всі завдання
          </button>
        </div>
      </section>
    </div>

    <AppTabbar active="tasks" />
  </f7-page>
</template>
