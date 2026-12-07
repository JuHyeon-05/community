// 행 번호 대신 글 ID를 저장해 글을 삭제하거나 이동해도 다른 글이 고정되지 않게 한다.
const PIN_SECTIONS_ = ['notice','world','characters','archive','etc'];
const PIN_SHEET_ = '아카이브 고정 설정';
function pinLists_(raw, rows) {
  let value;
  try { value = raw ? JSON.parse(raw) : {}; } catch { value = {}; }
  value = value || {};
  const ids = new Set(rows.map(row => row.id));
  const valid = list => (Array.isArray(list) ? list : []).filter(id => ids.has(id));
  return {board:valid(value.board), home:valid(value.home)};
}
