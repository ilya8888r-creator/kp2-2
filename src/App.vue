<script setup>
// Оболонка TaskFlow: перевірка сесії, дошка та форма CRUD.
// Інтерфейс до практичної № 11 збережено в AppBeforeAuth.vue.
import { onMounted, onUnmounted, ref } from 'vue';
import { useAuthStore } from './store/auth.js';
import AuthPage from './pages/AuthPage.vue';
import KanbanPage from './pages/KanbanPage.vue';
import SecureWorkspace from './pages/SecureWorkspace.vue';
import PWABadge from './components/PWABadge.vue';

const auth = useAuthStore();
const view = ref('board');
const error = ref('');
const checking = ref(false);
const logoutError = ref('');
const unauthorized = () => auth.expire();

async function restore() {
  checking.value = true;
  error.value = '';
  try { await auth.restore(); }
  catch (e) { error.value = e.message; }
  finally { checking.value = false; }
}

async function logout() {
  logoutError.value = '';
  try {
    await auth.logout();
    view.value = 'board';
  } catch (e) { logoutError.value = `Вийти не вдалося. ${e.message}`; }
}

onMounted(() => {
  window.addEventListener('taskflow:unauthorized', unauthorized);
  restore();
});
onUnmounted(() => window.removeEventListener('taskflow:unauthorized', unauthorized));
</script>

<template>
  <f7-app name="TaskFlow" theme="auto">
    <f7-view main>
      <f7-page>
        <f7-navbar title="TaskFlow" />
        <f7-block v-if="error || !auth.ready">
          <p v-if="checking">Перевірка сесії...</p>
          <template v-else>
            <p role="alert">{{ error }} Приватні дані відкриються після перевірки сесії.</p>
            <f7-button outline @click="restore">Повторити</f7-button>
          </template>
        </f7-block>
        <template v-else-if="auth.authenticated">
          <div class="app-bar">
            <nav aria-label="Розділи">
              <f7-button :fill="view === 'board'" @click="view = 'board'">Дошка</f7-button>
              <f7-button :fill="view === 'crud'" @click="view = 'crud'">Завдання і проєкти</f7-button>
            </nav>
            <span>{{ auth.user.email }}</span>
            <f7-button @click="logout">Вийти</f7-button>
          </div>
          <p v-if="logoutError" role="alert" class="app-error">{{ logoutError }}</p>
          <KanbanPage v-if="view === 'board'" :key="auth.user.id" :owner="auth.user.id" />
          <SecureWorkspace v-else :key="auth.user.id" />
        </template>
        <AuthPage v-else />
      </f7-page>
    </f7-view>
    <PWABadge />
  </f7-app>
</template>

<style scoped>
.app-bar {
  display: flex; flex-wrap: wrap; gap: 8px 16px; align-items: center;
  justify-content: flex-end; max-width: 1100px; margin: 0 auto; padding: 12px 16px 0;
}
.app-bar nav { display: flex; gap: 8px; margin-right: auto; }
.app-error { max-width: 1100px; margin: 8px auto; padding: 0 16px; color: #dc2626; }
</style>
