<script setup>
import { ref } from 'vue';
import { useAuthStore } from '../store/auth.js';

const auth = useAuthStore();
const mode = ref('login');
const email = ref('');
const password = ref('');
const error = ref('');
const busy = ref(false);

async function submit() {
  error.value = '';
  busy.value = true;
  try {
    await auth.authenticate(mode.value, email.value, password.value);
  } catch (e) { error.value = e.message; }
  finally { busy.value = false; password.value = ''; }
}

function toggle() {
  mode.value = mode.value === 'login' ? 'register' : 'login';
  error.value = '';
}
</script>

<template>
  <div class="auth-page">
    <f7-block-title>{{ mode === 'login' ? 'Вхід' : 'Реєстрація' }}</f7-block-title>
    <f7-block strong>
      <p v-if="auth.notice" role="status" class="auth-notice">{{ auth.notice }}</p>
      <form @submit.prevent="submit">
        <p><label>Email <input v-model="email" type="email"
          autocomplete="email" required maxlength="254"></label></p>
        <p><label>Пароль <input v-model="password" type="password"
          :autocomplete="mode === 'login' ? 'current-password' : 'new-password'"
          required minlength="12" maxlength="128"></label></p>
        <p v-if="mode === 'register'" class="auth-hint">Щонайменше 12 символів.</p>
        <p v-if="error" role="alert" class="auth-error">{{ error }}</p>
        <button class="button button-fill" :disabled="busy" type="submit">
          {{ busy ? 'Зачекайте...' : mode === 'login' ? 'Увійти' : 'Створити акаунт' }}
        </button>
      </form>
      <f7-button :disabled="busy" @click="toggle">
        {{ mode === 'login' ? 'Реєстрація' : 'Вже маю акаунт' }}
      </f7-button>
    </f7-block>
  </div>
</template>

<style scoped>
.auth-page { max-width: 480px; margin: 0 auto; }
input {
  display: block; width: 100%; border: 1px solid #999;
  padding: 8px; border-radius: 6px; box-sizing: border-box;
}
.auth-hint { font-size: 13px; opacity: .7; }
.auth-error { color: #dc2626; }
.auth-notice { padding: 8px 12px; border: 1px solid #d97706; border-radius: 6px; }
form + .button { margin-top: 8px; }
</style>
