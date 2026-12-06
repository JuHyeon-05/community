// 기존 시트 열을 유지하면서 새 인물 프로필과 예전 기록을 함께 읽습니다.
const characterProfile = (() => {
  const photoReference = /^ {0,3}\[(프로필 사진|전신 사진)\]:[ \t]*<([^\s<>]+)>[ \t]*$/gm;
  const previewReference = /^ {0,3}\[프로필 미리보기 ([\w-]+)\]: <(data:image\/webp;base64,UklGR[A-Za-z0-9+/=]{1,2372})>[ \t]*$/gm;
  const details = [['성별','gender'], ['나이','age'], ['키/몸무게','size'], ['성격','personality']];

  function read(fields = []) {
    const images = {};
    let preview;
    const appearance = (fields[4] || '').replace(previewReference, (_,source,url) => {
      preview={source:'archive-photo/'+source,url};
      return '';
    }).replace(photoReference, (_, label, url) => {
      images[label === '프로필 사진' ? 'portrait' : 'fullBody'] = url;
      return '';
    }).trim();
    const profile = {name:fields[0] || '', intro:fields[3] || '', personality:fields[5] || '', gender:'', age:'', size:'', images};
    if (preview && preview.source === images.portrait) profile.portraitPreview=preview.url;
    let meta;
    try { meta = JSON.parse(fields[6] || 'null'); } catch { /* 예전 배경 본문입니다. */ }
    if (meta?.profileVersion === 1) {
      for (const [, key] of details.slice(0,3)) {
        if (typeof meta[key] === 'string') profile[key] = meta[key];
      }
      profile.body = fields[7] || '';
    } else {
      profile.body = [['외관',appearance],['배경',fields[6]],['능력 및 기타',fields[7]]]
        .filter(([, text]) => text?.trim())
        .map(([label, text]) => '## ' + label + '\n\n' + text.trim()).join('\n\n---\n\n');
    }
    return profile;
  }

  function write(fields, info, images) {
    fields[4] = Object.entries(images).filter(([, src]) => src).map(([kind,src]) =>
      '[' + (kind === 'portrait' ? '프로필 사진' : '전신 사진') + ']: <' + src + '>'
    ).join('\n');
    fields[6] = JSON.stringify({profileVersion:1, gender:info.gender, age:info.age, size:info.size});
    return fields;
  }

  return {read, write, details};
})();
