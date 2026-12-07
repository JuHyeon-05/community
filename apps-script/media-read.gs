// 이미 공개된 ID만 조회합니다. 저장된 사진은 같은 ID에서 변경되지 않습니다.
function readArchivePhotos_(book,cache,ids) {
  const images={};
  const missing=[];
  for(const id of ids){
    const found=cacheReadText_(cache,'public-image-v1:'+id);
    if(found!==null)images[id]=found;
    else missing.push(id);
  }
  if(!missing.length)return images;
  const sheet=book.getSheetByName('공개 이미지');
  if(!sheet)return images;
  const last=sheet.getLastRow();
  const width=Math.min(42,sheet.getMaxColumns());
  for(const id of missing){
    const row=Number(id.split('-',1)[0]);
    if(row<2 || row>last)continue;
    const [storedId,count,...chunks]=sheet.getRange(row,1,1,width).getValues()[0];
    if(storedId!==id || !Number.isInteger(count) || count<1 || count>chunks.length)continue;
    const parts=chunks.slice(0,count);
    if(!parts.every(chunk=>typeof chunk==='string' && chunk.startsWith('~')))continue;
    const webp=parts.map(chunk=>chunk.slice(1)).join('');
    if(!webp.startsWith('UklGR'))continue;
    images[id]=webp;
    cacheWriteText_(cache,'public-image-v1:'+id,webp,600);
  }
  return images;
}
