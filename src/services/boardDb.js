// Локальні дані дошки (практична № 12).
// snapshots — останній підтверджений сервером список карток власника.
// outbox    — зміни статусу, які ще не підтверджено; одна на картку власника.
import { openDB } from 'idb';

const database = openDB('taskflow-board-v12', 1, {
  upgrade(db) {
    db.createObjectStore('snapshots', { keyPath: 'owner' });
    const outbox = db.createObjectStore('outbox', { keyPath: ['owner', 'taskId'] });
    outbox.createIndex('owner', 'owner');
  },
});

export async function readBoard(owner) {
  const tx = (await database).transaction(['snapshots', 'outbox']);
  const [snapshot, pending] = await Promise.all([
    tx.objectStore('snapshots').get(owner),
    tx.objectStore('outbox').index('owner').getAll(owner),
    tx.done,
  ]);
  return { cards: snapshot?.cards ?? [], pending };
}

// add() відхилить другу зміну тієї самої картки, доки перша не узгоджена.
export async function enqueue(owner, card, status) {
  await (await database).add('outbox', {
    owner,
    taskId: card.id,
    title: card.title,
    status,
    version: card.status_version,
    key: crypto.randomUUID(),
    issue: '',
  });
}

// Знімок і рішення щодо черги записуються однією транзакцією.
// key гарантує, що рішення стосується саме тієї зміни, яку надсилали.
export async function settle(owner, decisions, cards) {
  const tx = (await database).transaction(['snapshots', 'outbox'], 'readwrite');
  const outbox = tx.objectStore('outbox');
  for (const { edit, issue, issueStatus } of decisions) {
    const current = await outbox.get([owner, edit.taskId]);
    if (current?.key !== edit.key) continue;
    if (issue) await outbox.put({ ...current, issue, issueStatus });
    else await outbox.delete([owner, edit.taskId]);
  }
  await tx.objectStore('snapshots').put({ owner, cards });
  await tx.done;
}

// Користувач відмовляється від свого вибору після конфлікту.
export async function dismiss(edit) {
  const tx = (await database).transaction('outbox', 'readwrite');
  const current = await tx.store.get([edit.owner, edit.taskId]);
  if (current?.key === edit.key) await tx.store.delete([edit.owner, edit.taskId]);
  await tx.done;
}
