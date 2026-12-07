// 홈 배너 설정을 사진 본문과 분리하여 읽습니다.
function readHomeBanner_(book) {
  const sheet = book.getSheetByName('홈 배너');
  if (!sheet) return null;
  const [src, alt] = sheet.getRange('A2:B2').getDisplayValues()[0];
  return src ? {src, alt} : null;
}
