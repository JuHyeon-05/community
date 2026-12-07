// 두 Apps Script 배포가 공유하는 공개 데이터 버전입니다.
function readPublicRevision_(book) {
  const sheet = book.getSheetByName('홈 배너');
  const [src, alt, revision] = sheet ? sheet.getRange('A2:C2').getDisplayValues()[0] : [];
  return {revision: /^[a-f0-9-]{36}$/.test(revision || '') ? revision : 'initial', banner: src ? {src, alt} : null};
}

function invalidatePublicRecords_(book) {
  let sheet = book.getSheetByName('홈 배너');
  if (!sheet) {
    sheet = book.insertSheet('홈 배너');
    sheet.getRange('A1:B1').setValues([['배너 사진','사진 설명']]);
  }
  sheet.getRange('C2').setValue(Utilities.getUuid());
}
