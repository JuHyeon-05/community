function loadHomeBanner() {
  return readHomeBanner_(authorized_());
}

function saveHomeBanner(webp, alt) {
  const book = authorized_();
  if (typeof alt !== 'string' || alt.length > 160) throw new Error('사진 설명은 160자 이하로 입력해 주세요.');
  if (webp !== null && typeof webp !== 'string') throw new Error('사진을 다시 선택해 주세요.');
  // 사진 업로드가 성공한 뒤 공개 배너 설정을 교체합니다.
  const src = webp === null ? '' : uploadArchivePhoto(webp);
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    let sheet = book.getSheetByName('홈 배너');
    if (!sheet && !src) return null;
    if (!sheet) {
      sheet = book.insertSheet('홈 배너');
      sheet.getRange('A1:B1').setValues([['배너 사진','사진 설명']]);
    }
    const description = alt.trim();
    sheet.getRange('A2:B2').setNumberFormat('@').setValues([[src, description.startsWith('=') ? "'" + description : description]]);
    invalidatePublicRecords_(book);
    SpreadsheetApp.flush();
    requestPagesPublication_();
    return src ? {src,alt:description} : null;
  } finally { lock.releaseLock(); }
}
