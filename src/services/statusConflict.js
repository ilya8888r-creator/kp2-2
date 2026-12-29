// Записи, збережені до практичної № 13, містять лише текст причини без коду.
export const statusChanged = 'Статус змінився на іншому пристрої.';

// Конфлікт статусу — це лише відповідь 409; 404 означає, що картки вже немає.
export function isStatusConflict(edit) {
  if (edit.issueStatus === undefined) {
    return edit.issue === statusChanged;
  }
  return edit.issueStatus === 409;
}
