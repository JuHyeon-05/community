// 운영진 편집 프로젝트에서 사용합니다. 행 번호와 UUID를 함께 확인해 사진을 조회합니다.
function uploadArchivePhoto(webp) {
  const book = authorized_();
  if (typeof webp !== 'string' || webp.length > 1600000 || !/^UklGR[A-Za-z0-9+/]+={0,2}$/.test(webp)) {
    throw new Error('사진을 다시 선택해 주세요. 최대 저장 크기는 1.2MB입니다.');
  }
  const bytes = Utilities.base64Decode(webp);
  const tag = (start, length) => String.fromCharCode(...bytes.slice(start, start + length));
  if (tag(0, 4) !== 'RIFF' || tag(8, 4) !== 'WEBP' || !['VP8 ', 'VP8L', 'VP8X'].includes(tag(12, 4))) {
    throw new Error('WebP 이미지 형식을 확인해 주세요.');
  }
  const chunks = webp.match(/.{1,40000}/g).map(value => '~' + value);
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    let sheet = book.getSheetByName('공개 이미지');
    if (!sheet) {
      sheet = book.insertSheet('공개 이미지');
      sheet.getRange(1, 1, 1, 2).setValues([['사진 ID', '데이터 조각 수']]);
    }
    const row = sheet.getLastRow() + 1;
    const id = row + '-' + Utilities.getUuid();
    const values = [id, chunks.length, ...chunks];
    const columns=sheet.getMaxColumns();
    if (values.length > columns) sheet.insertColumnsAfter(columns, values.length-columns);
    sheet.getRange(row, 1, 1, values.length).setValues([values]);
    SpreadsheetApp.flush();
    return 'archive-photo/' + id;
  } finally {
    lock.releaseLock();
  }
}
