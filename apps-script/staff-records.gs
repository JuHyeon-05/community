function changeRecord(key, id, action, before, fields, delta) {
  const book = authorized_();
  if (!Object.prototype.hasOwnProperty.call(tabs, key) || !['create','update','delete'].includes(action)) {
    throw new Error('잘못된 글 요청입니다.');
  }
  const columns = tabs[key];
  if (action === 'create') id = 'post-' + Date.now() + '-' + Utilities.getUuid();
  else if (typeof id !== 'string' || !/^[\w-]{1,100}$/.test(id)) throw new Error('글 번호를 확인해 주세요.');
  if (action !== 'delete') {
    if (!Array.isArray(fields) || fields.length !== columns.length-1 ||
        fields.some(v => typeof v !== 'string' || v.length > 30000) ||
        (key === 'characters' ? [0,1,3] : requiredFields[key]).some(i => !fields[i].trim())) throw new Error('필수 항목과 글 길이를 확인해 주세요.');
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = book.getSheetByName(columns[0]);
    if (!sheet) throw new Error('시트 탭을 찾을 수 없습니다.');
    const last = sheet.getLastRow();
    let row = Math.max(2,last + 1);
    if (action !== 'create') {
      const match = last < 2 ? null : sheet.getRange(2,1,last-1,1)
        .createTextFinder(id).matchEntireCell(true).matchCase(true).findNext();
      if (!match) throw new Error('글을 찾을 수 없습니다.');
      row = match.getRow();
      const previous = sheet.getRange(row,2,1,columns.length-1).getDisplayValues()[0];
      if (JSON.stringify(previous) !== JSON.stringify(before)) throw new Error('글이 바뀌었습니다. 목록에서 다시 열어 주세요.');
    }
    if (action === 'delete') sheet.deleteRow(row);
    else {
      if (!readCategories_(book)[key].includes(fields[CATEGORY_FIELD_INDEX[key]])) throw new Error('등록된 분류를 선택해 주세요.');
      if (key === 'notice') {
        fields[2] = action === 'create' ? today_() : before[2];
        fields[4] = action === 'create' ? '' : today_();
      }
      const values = [id,...fields].map(v => v.startsWith('=') ? "'" + v : v);
      sheet.getRange(row,1,1,values.length).setNumberFormat('@').setValues([values]);
    }
    invalidatePublicRecords_(book);
    SpreadsheetApp.flush();
    const publication=requestPagesPublication_();
    return delta === true ? {key,id,action,fields,publication} : records_(book);
  } finally {lock.releaseLock();}
}
