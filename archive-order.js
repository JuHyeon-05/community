const archiveOrder = (() => {
  function createdAt(record) {
    return Number(/^post-(\d{13})-/.exec(record.id)?.[1] || 0);
  }

  function publishedAt(section, record) {
    const created = createdAt(record);
    if (created || section !== 'notice') return created;
    const date = /^(\d{4})[.-](\d{1,2})[.-](\d{1,2})\.?$/.exec(record.fields[2]?.trim());
    if (!date) return 0;
    const [, year, month, day] = date;
    return Date.parse(`${year}-${month.padStart(2,'0')}-${day.padStart(2,'0')}T00:00:00+09:00`) || 0;
  }

  function newestFirst(section, rows) {
    if (!Array.isArray(rows)) return rows;
    // 작성 시각이 없는 기존 글은 상대 순서를 유지합니다.
    return rows.slice().sort((a,b)=>publishedAt(section,b)-publishedAt(section,a));
  }

  return {createdAt,publishedAt,newestFirst};
})();
