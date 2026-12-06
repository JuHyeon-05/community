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
    const info = Object.fromEntries(characterProfile.details.slice(0,3).map(([,key])=>[key,$('profile-'+key).value.trim()]));
    characterProfile.write(fields,info,photoSlots);
  }
  return fields;
}
function characterEditorFields() {
  const info=characterProfile.read(current.record?.fields);
  const body=$('field-7');
  body.value=info.body;
  for (const [label,key] of characterProfile.details.slice(0,3)) {
    const wrap=document.createElement('div');
    wrap.className='field';
    const heading=document.createElement('label');
    const input=document.createElement('input');
    input.id='profile-'+key;
    input.maxLength=120;
    input.value=info[key];
    heading.htmlFor=input.id;
    heading.textContent=label;
    wrap.append(heading,input);
    $('field-5').parentElement.before(wrap);
  }
}
function characterPreview(fields) {
  const profile=characterProfile.read(fields);
  const wrapper=document.createElement('div');
  const info=document.createElement('dl');
  info.className='character-summary';
  for (const [label,key] of characterProfile.details) {
    if (!profile[key]) continue;
    const term=document.createElement('dt');
    const value=document.createElement('dd');
    term.textContent=label;
    value.append(markdownBox(profile[key]));
    info.append(term,value);
  }
  if (profile.intro) wrapper.append(markdownBox(profile.intro));
  if (info.children.length) wrapper.append(info);
  if (profile.body) wrapper.append(markdownBox(profile.body));
  return wrapper;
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
  if (!['image/png','image/jpeg','image/webp'].includes(file.type) || file.size > 32 * 1024 * 1024)
    throw Error('32MB 이하의 PNG, JPG, WebP 파일을 선택해 주세요.');
  const bitmap = await createImageBitmap(file);
  try {
    const limit = {portrait:640,banner:1600}[kind] || 2600;
    let scale = Math.min(1,limit / Math.max(bitmap.width,bitmap.height));
    const canvas = document.createElement('canvas');
    for (let attempt=0; attempt<6; attempt++) {
      canvas.width = Math.max(1,Math.round(bitmap.width * scale));
      canvas.height = Math.max(1,Math.round(bitmap.height * scale));
      canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);
      const url = canvas.toDataURL('image/webp',kind==='portrait'||kind==='banner'?0.8:0.85);
      if (!url.startsWith('data:image/webp;base64,')) throw Error('이 브라우저에서 WebP 변환을 지원하지 않습니다.');
      if (url.length - url.indexOf(',') - 1 <= 1600000) return url;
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
  if (current.key==='characters') photoSlots=characterProfile.read(current.record?.fields).images;
  const status=document.createElement('p');
  status.setAttribute('role','status');
  status.textContent='PNG, JPG, WebP · 원본 최대 32MB · 글을 저장하면 공개됩니다.';
  const kinds=current.key==='characters'?['portrait','fullBody']:['body'];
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
// 도감용 작은 미리보기를 저장할 때 만들어 방문자가 글과 함께 받을 수 있게 합니다.
async function addPortraitPreview(fields) {
  const source=photoSlots.portrait;
  if (!source) return;
  const stored=uploadedPhotos.get(source) || source;
  const existing=characterProfile.read(current.record?.fields);
  let preview=existing.portraitPreview;
  const previous=existing.images.portrait;
  if (!preview || stored!==previous) {
    const id=archiveMedia.key(stored);
    if (!id) return;
    const url=draftPhotos.get(source) || await archiveMedia.load(id);
    const image=new Image();
    image.src=url;
    await image.decode();
    const canvas=document.createElement('canvas');
    for (const size of [128,96,64,40]) {
      const scale=Math.min(1,size/Math.max(image.naturalWidth,image.naturalHeight));
      canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));
      canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
      canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
      preview=canvas.toDataURL('image/webp',0.6);
      if (preview.length<=2400 && preview.startsWith('data:image/webp;base64,')) break;
      preview='';
    }
  }
  if (preview && fields[4].length+preview.length+stored.length+24<=30000) {
    fields[4]+='\n[프로필 미리보기 '+archiveMedia.key(stored)+']: <'+preview+'>';
  }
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
    if (current.key==='characters') {
      // 미리보기를 만들 수 없는 환경에서도 원본 사진과 글은 정상 저장합니다.
      try { await addPortraitPreview(fields); } catch {}
    }
    const result=await rpc('changeRecord',current.key,current.record?.id||'',current.mode,current.record?.fields||null,fields,true);
    applyRecordChange(result);
    showList(['글을 저장했습니다.', result.publication].filter(Boolean).join(' '));
  } catch(error){status.textContent=error.message||'저장하지 못했습니다. 다시 시도해 주세요.';}
  finally{stateBusy(false);}
}
function applyRecordChange(result) {
  const list=data[result.key];
  const index=list.findIndex(row=>row.id===result.id);
  if(result.action==='delete'){if(index>=0)list.splice(index,1);return;}
  const record={id:result.id,fields:result.fields};
  if(index<0)list.unshift(record);else list[index]=record;
  data[result.key]=archiveOrder.newestFirst(result.key,list);
}

// 공개 홈페이지와 같은 메뉴 순서로 운영진의 글 목록을 엽니다.
const staffNavigation=document.querySelector('.staff-nav');
function syncStaffNavigation() {
  for (const button of staffNavigation.querySelectorAll('button')) {
    if (button.dataset.section===activeKey) button.setAttribute('aria-current','page');
    else button.removeAttribute('aria-current');
  }
}
staffNavigation.addEventListener('click',event=>{
  const button=event.target.closest('[data-section]');
  if (!button || !data || savingEditor || photoWork) return;
  if (dirty && !$('editor-page').hidden && !confirm('작성 중인 내용이 있습니다. 저장하지 않고 나갈까요?')) return;
  $('section').value=button.dataset.section;
  $('section').dispatchEvent(new Event('change'));
  showList('');
});
$('section').addEventListener('change',syncStaffNavigation);
syncStaffNavigation();

// 운영진은 원본 글을 다시 저장하지 않고 배포 요청만 재시도할 수 있습니다.
{
  const retry=document.createElement('button');
  retry.type='button';
  retry.className='button';
  retry.textContent='공개 사이트 반영 요청';
  const message=document.createElement('span');
  message.setAttribute('role','status');
  retry.onclick=async()=>{
    retry.disabled=true;
    try {message.textContent=await rpc('retryPublicPages');}
    catch {message.textContent='공개 사이트 반영 요청에 실패했습니다.';}
    finally {retry.disabled=false;}
  };
  staffNavigation.after(retry,message);
}
