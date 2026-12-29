// Клієнт захищеного API (практична № 11). Токен сесії живе в sessionStorage вкладки.
const key = 'taskflow.session';

export const session = {
  get: () => sessionStorage.getItem(key),
  set: token => sessionStorage.setItem(key, token),
  clear: () => sessionStorage.removeItem(key),
};

// Повідомлення сервера, які бачить користувач.
const messages = {
  'Invalid email or password': 'Перевірте email. Пароль має містити від 12 до 128 символів.',
  'Invalid credentials': 'Неправильний email або пароль.',
  'Email already registered': 'Акаунт із таким email уже існує.',
  'Too many login attempts': 'Забагато спроб входу. Спробуйте пізніше.',
  'Project is not empty': 'У проєкті є завдання. Спочатку видаліть їх або перенесіть.',
  'Project not found': 'Проєкт не знайдено.',
  'Not found': 'Запис не знайдено.',
  Unauthorized: 'Потрібно увійти.',
};

// token можна передати явно, щоб фонова синхронізація не змінила акаунт.
export async function api(path, method = 'GET', data, token = session.get()) {
  let response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      cache: 'no-store',
      headers: {
        Accept: 'application/json',
        ...(data !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      ...(data !== undefined ? { body: JSON.stringify(data) } : {}),
    });
  } catch (cause) {
    throw new Error('Немає зв’язку із сервером.', { cause });
  }

  // Якщо Worker зупинено, проксі Vite повертає 500 без JSON.
  const result = await response.json().catch(() => null);
  if (!response.ok || result === null) {
    const text = result?.error;
    const error = new Error(messages[text] ?? text ?? 'Сервер недоступний.');
    error.status = response.status;
    if (response.status === 401 && !path.startsWith('/auth/login')
        && token === session.get()) {
      session.clear();
      window.dispatchEvent(new Event('taskflow:unauthorized'));
    }
    throw error;
  }
  return result;
}
