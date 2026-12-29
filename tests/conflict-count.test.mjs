// Запуск: node --test tests/conflict-count.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { isStatusConflict, statusChanged } from '../src/services/statusConflict.js';

const gone = 'Завдання більше недоступне.';
const countConflicts = pending => pending.filter(isStatusConflict).length;

test('зміна, яка ще чекає на мережу, не є конфліктом', () => {
  assert.equal(countConflicts([
    { taskId: 'a', issue: '' },
    { taskId: 'b', issue: '' },
  ]), 0);
});

test('нові записи: конфліктом є лише код 409', () => {
  assert.equal(isStatusConflict({ issue: statusChanged, issueStatus: 409 }), true);
  assert.equal(isStatusConflict({ issue: gone, issueStatus: 404 }), false);
  // За наявності коду текст повідомлення не має значення.
  assert.equal(isStatusConflict({ issue: 'Інший текст', issueStatus: 409 }), true);
  assert.equal(isStatusConflict({ issue: statusChanged, issueStatus: 404 }), false);
});

test('записи практичної № 12 без коду розпізнаються за текстом', () => {
  assert.equal(isStatusConflict({ issue: statusChanged }), true);
  assert.equal(isStatusConflict({ issue: gone }), false);
});

test('лічильник зменшується після кожного прийнятого рішення', () => {
  let pending = [
    { taskId: 'a', issue: statusChanged, issueStatus: 409 },
    { taskId: 'b', issue: statusChanged, issueStatus: 409 },
    { taskId: 'c', issue: gone, issueStatus: 404 },
  ];
  assert.equal(countConflicts(pending), 2);
  pending = pending.filter(edit => edit.taskId !== 'a');
  assert.equal(countConflicts(pending), 1);
  pending = pending.filter(edit => edit.taskId !== 'b');
  assert.equal(countConflicts(pending), 0);
  assert.equal(pending.length, 1);
});
