-- Додаткове завдання: дедлайн завдання у форматі YYYY-MM-DD (NULL — без дедлайну).
ALTER TABLE tasks ADD COLUMN dueDate TEXT
  CHECK(dueDate IS NULL OR dueDate GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]');
