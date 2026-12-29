import { defineStore } from 'pinia';
import { api, session } from '../services/secureApi.js';

export const useAuthStore = defineStore('auth', {
  // У сховищі лише публічні дані користувача: ні пароля, ні токена тут немає.
  state: () => ({ user: null, ready: false, notice: '' }),

  getters: {
    authenticated: state => Boolean(state.user),
  },

  actions: {
    reset() {
      session.clear();
      this.user = null;
    },

    // Сервер відповів 401: сесія закінчилася або її закрито.
    expire() {
      this.reset();
      this.notice = 'Сесія завершилася. Увійдіть ще раз.';
    },

    async restore() {
      try {
        if (session.get()) this.user = await api('/auth/me');
      } catch (error) {
        if (error.status !== 401) throw error;
      } finally {
        this.ready = true;
      }
    },

    async authenticate(mode, email, password) {
      this.notice = '';
      const { token, user } = await api(`/auth/${mode}`, 'POST', { email, password });
      session.set(token);
      this.user = user;
    },

    async logout() {
      try {
        await api('/auth/logout', 'POST');
      } catch (error) {
        // Без відповіді сервера не можна казати, що сесію завершено.
        if (error.status !== 401) throw error;
      }
      this.reset();
      this.notice = '';
    },
  },
});
