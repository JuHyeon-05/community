function pinRows_(book,key) {
  if (!PIN_SECTIONS_.includes(key)) throw Error('게시판을 확인해 주세요.');
  const sheet=book.getSheetByName(tabs[key][0]);
  if (!sheet || sheet.isSheetHidden() || sheet.getLastRow()<2) return [];
  const [header,...rows]=sheet.getDataRange().getDisplayValues();
  const visibility=header.findIndex((name,i)=>i>=tabs[key].length && /^(공개 여부|공개 상태|공개여부|공개상태|공개|visibility|published)$/i.test(name.trim()));
  return rows.filter(row=>row[0] && (visibility<0 || /^(공개|public|published|true|yes|1)$/i.test(row[visibility].trim())))
    .map(row=>({id:row[0],title:row[key==='notice'?2:1]}));
}
function loadPins(key) {
  const book=authorized_();
  const rows=pinRows_(book,key);
  const sheet=book.getSheetByName(PIN_SHEET_);
  const raw=sheet && sheet.getRange(PIN_SECTIONS_.indexOf(key)+1,1).getValue();
  return {rows,pins:pinLists_(raw,rows)};
}
function savePins(key,before,next) {
  const book=authorized_();
  const lock=LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const rows=pinRows_(book,key);
    let sheet=book.getSheetByName(PIN_SHEET_);
    const index=PIN_SECTIONS_.indexOf(key)+1;
    const old=pinLists_(sheet && sheet.getRange(index,1).getValue(),rows);
    const clean=pinLists_(JSON.stringify(next),rows);
    for (const field of ['board','home']) {
      if (JSON.stringify(before[field])!==JSON.stringify(old[field])) throw Error('고정 설정이 바뀌었습니다. 닫고 다시 열어 주세요.');
      const limit=field==='board'?4:({world:3,characters:4}[key]||0);
      const list=clean[field];
      if (JSON.stringify(list)!==JSON.stringify(next[field]) || list.length>limit || new Set(list).size!==list.length)
        throw Error('중복 또는 삭제된 글과 고정 개수를 확인해 주세요.');
    }
    if (!sheet) sheet=book.insertSheet(PIN_SHEET_);
    sheet.getRange(index,1).setValue(JSON.stringify(clean));
    invalidatePublicRecords_(book);
    SpreadsheetApp.flush();
    return requestPagesPublication_();
  } finally {lock.releaseLock();}
}
