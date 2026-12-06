// 공개 조회 프로젝트에서 지정된 사진 한 장만 반환합니다.
function readArchivePhoto_(book, id) {
  const match = /^([1-9]\d{0,6})-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.exec(id);
  if (!match) return {};
  const row = Number(match[1]);
  const sheet = book.getSheetByName('공개 이미지');
  if (!sheet || row < 2 || row > sheet.getLastRow()) return {};
  const [storedId, count, ...chunks] = sheet.getRange(row, 1, 1, 17).getValues()[0];
  if (storedId !== id || !Number.isInteger(count) || count < 1 || count > 15) return {};
  return {webp: chunks.slice(0, count).map(chunk => String(chunk).slice(1)).join('')};
}
