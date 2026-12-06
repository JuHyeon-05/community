// 글을 저장할 때만 선택한 사진을 서버로 전송합니다.
const draftPhotos = new Map();
const uploadedPhotos = new Map();
let photoSlots = {}, photoWork = 0, savingEditor = false;
let previewTimer;
archiveMedia.configureMarkdown(md);

function queuePreview() {
  clearTimeout(previewTimer);
  previewTimer = setTimeout(updatePreview, 160);
}
function mediaReference(kind) {
  return kind === 'portrait' ? '프로필 사진' : '전신 사진';
}
function withPhotoFields(fields) {
  if (current.key === 'characters') {
    const refs = Object.entries(photoSlots).filter(([, src]) => src)
      .map(([kind, src]) => '[' + mediaReference(kind) + ']: <' + src + '>');
    if (refs.length) fields[4] = [fields[4].trimEnd(), refs.join('\n')].filter(Boolean).join('\n\n');
  }
  return fields;
}
function showPhoto(img, src) {
  const id = archiveMedia.key(src);
  img.removeAttribute('src');
  delete img.dataset.archivePhoto;
  if (id) img.dataset.archivePhoto = id;
  else if (draftPhotos.has(src)) img.src = draftPhotos.get(src);
  else if (/^https:\/\//i.test(src)) img.src = src;
  img.hidden = !src;
}
function drawPhotoPreview() {
  $('preview').querySelectorAll('img[src^="archive-draft/"]').forEach(img => showPhoto(img,img.getAttribute('src')));
  archiveMedia.observe($('editor-page'));
}
async function resizePhoto(file, kind) {
  if (!['image/png','image/jpeg','image/webp'].includes(file.type) || file.size > 16 * 1024 * 1024)
    throw Error('16MB 이하의 PNG, JPG, WebP 파일을 선택해 주세요.');
  const bitmap = await createImageBitmap(file);
  try {
    const limit = kind === 'portrait' ? 640 : 1800;
    let scale = Math.min(1,limit / Math.max(bitmap.width,bitmap.height));
    const canvas = document.createElement('canvas');
    for (let attempt=0; attempt<6; attempt++) {
      canvas.width = Math.max(1,Math.round(bitmap.width * scale));
      canvas.height = Math.max(1,Math.round(bitmap.height * scale));
      canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);
      const url = canvas.toDataURL('image/webp',0.85);
      if (!url.startsWith('data:image/webp;base64,')) throw Error('이 브라우저에서 WebP 변환을 지원하지 않습니다.');
      if (url.length - url.indexOf(',') - 1 <= 600000) return url;
      scale *= 0.8;
    }
    throw Error('사진을 축소한 뒤 다시 선택해 주세요.');
  } finally { bitmap.close(); }
}
function buildPhotoTools() {
  draftPhotos.clear(); uploadedPhotos.clear(); photoSlots={}; photoWork=0; savingEditor=false;
  const box=document.createElement('fieldset');
  box.className='photo-tools';
  const legend=document.createElement('legend');
  legend.textContent='사진';
  box.append(legend);
  const appearance=$('field-4');
  if (current.key==='characters') {
    appearance.value=appearance.value.replace(/^ {0,3}\[(프로필 사진|전신 사진)\]:[ \t]*<([^<>\s]+)>[ \t]*$/gm, (_,name,url)=>{
      photoSlots[name==='프로필 사진'?'portrait':'fullBody']=url;
      return '';
    }).trimEnd();
  }
  const status=document.createElement('p');
  status.setAttribute('role','status');
  status.textContent='PNG, JPG, WebP · 글을 저장하면 공개됩니다.';
  const kinds=current.key==='characters'?['portrait','fullBody','body']:['body'];
  for (const kind of kinds) {
    const row=document.createElement('div');row.className='photo-row';
    const label=document.createElement('label');
    label.textContent=kind==='body'?'본문에 사진 삽입':mediaReference(kind);
    const input=document.createElement('input');
    input.type='file';input.accept='image/png,image/jpeg,image/webp';input.id='photo-'+kind;
    label.htmlFor=input.id;
    row.append(label,input);
    const img=document.createElement('img');
    const remove=document.createElement('button');
    function redraw() {
      showPhoto(img,photoSlots[kind]||'');remove.hidden=!photoSlots[kind];drawPhotoPreview();
    }
    if (kind!=='body') {
      img.alt=mediaReference(kind);remove.type='button';remove.className='button';remove.textContent='사진 지우기';
      remove.onclick=()=>{delete photoSlots[kind];dirty=true;redraw();queuePreview();};
      row.append(img,remove);redraw();
    }
    input.onchange=async()=>{
      const file=input.files[0];if (!file) return;
      const area=lastEditor||$('field-3');
      const start=area.selectionStart,end=area.selectionEnd;
      photoWork++;$('save').disabled=true;input.disabled=true;
      try {
        const image=await resizePhoto(file,kind);
        if (!row.isConnected) return;
        const src='archive-draft/'+crypto.randomUUID();
        draftPhotos.set(src,image);
        if (kind==='body') {
          area.setRangeText('\n![사진]('+src+')\n',start,end,'end');
        } else {photoSlots[kind]=src;redraw();}
        dirty=true;status.textContent='사진을 선택했습니다. 저장하면 반영됩니다.';queuePreview();
      } catch (error) {status.textContent=error.message||'사진을 읽지 못했습니다.';}
      finally {input.value='';input.disabled=false;if(row.isConnected){photoWork--;stateBusy(false);}}
    };
    box.append(row);
  }
  box.append(status);
  $('editor-form').prepend(box);
}
function stateBusy(busy) {
  savingEditor=busy;
  $('save').disabled=busy||photoWork>0;
  $('back').disabled=$('cancel').disabled=busy||photoWork>0;
  $('editor-form').inert=busy;
  $('toolbar').inert=busy;
}
function rpc(method,...args) {
  return new Promise((resolve,reject)=>google.script.run.withSuccessHandler(resolve).withFailureHandler(reject)[method](...args));
}
async function saveWithPhotos(event) {
  event.preventDefault();
  if (savingEditor||photoWork||!$('editor-form').reportValidity()) return;
  const fields=collectFields();
  const status=document.querySelector('.photo-tools [role=status]');
  stateBusy(true);status.textContent='저장 중…';
  try {
    for (const [src, image] of draftPhotos) {
      if (!fields.some(text=>text.includes(src))) continue;
      // 실패 후 다시 저장할 때 이미 저장된 사진은 재사용합니다.
      const stored=uploadedPhotos.get(src)||await rpc('uploadArchivePhoto',image.split(',')[1]);
      uploadedPhotos.set(src,stored);
      for (let i=0;i<fields.length;i++) fields[i]=fields[i].replaceAll(src,stored);
    }
    const result=await rpc('changeRecord',current.key,current.record?.id||'',current.mode,current.record?.fields||null,fields,true);
    applyRecordChange(result);
    showList('글을 저장했습니다.');
  } catch(error){status.textContent=error.message||'저장하지 못했습니다. 다시 시도해 주세요.';}
  finally{stateBusy(false);}
}
function applyRecordChange(result) {
  const list=data[result.key];
  const index=list.findIndex(row=>row.id===result.id);
  if(result.action==='delete'){if(index>=0)list.splice(index,1);return;}
  const record={id:result.id,fields:result.fields};
  if(index<0)list.push(record);else list[index]=record;
  if(result.key==='notice')list.sort((a,b)=>b.fields[2].localeCompare(a.fields[2]));
}
