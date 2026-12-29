-- Додаткове завдання: обмеження частоти спроб входу.
-- key — SHA-256 від пари email + IP, reset_at — кінець 15-хвилинного вікна.
CREATE TABLE login_attempts (
  key TEXT PRIMARY KEY,
  attempts INTEGER NOT NULL,
  reset_at INTEGER NOT NULL
);
