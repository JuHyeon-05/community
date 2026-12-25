// 공개 탭과 공개 필드 수를 명시해 운영진 시트 및 추가 열이 응답에 섞이지 않게 합니다.
const PUBLIC_TABS = {notice:['공지',5],world:['세계관',4],characters:['인물',8],archive:['사건 연표',4],etc:['ETC',4]};
const PUBLIC_CACHE_SECONDS = 30;
const ARCHIVE_PHOTO_ID = /^[1-9]\d{0,6}-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;

function readPublishedRows_(sheet, fieldCount) {
  if (!sheet || sheet.isSheetHidden()) return [];
  const [header,...rows] = sheet.getDataRange().getDisplayValues();
  const visibility = header.findIndex((label,i)=>i>fieldCount && /^(공개 여부|공개 상태|공개여부|공개상태|공개|visibility|published)$/i.test(label.trim()));
  return rows.filter(row=>row[0] && (visibility<0 || /^(공개|public|published|true|yes|1)$/i.test(row[visibility]?.trim())))
    .map(row=>({id:row[0],fields:Array.from({length:fieldCount},(_,i)=>row[i+1]||'')}));
}

function cacheReadText_(cache, key) {
  const count=Number(cache.get(key));
  if (!Number.isInteger(count) || count<1 || count>80) return null;
  const keys=Array.from({length:count},(_,i)=>key+':'+i);
  const parts=cache.getAll(keys);
  return keys.every(k=>typeof parts[k]==='string') ? keys.map(k=>parts[k]).join('') : null;
}

function cacheWriteText_(cache, key, text, seconds) {
  // 유니코드 문자와 CacheService의 키당 100KB 제한을 고려합니다.
  const size=22000;
  const parts={};
  let start=0, count=0;
  while(start<text.length){
    let end=Math.min(start+size,text.length);
    const last=text.charCodeAt(end-1);
    if(end<text.length && last>=0xD800 && last<=0xDBFF)end--;
    parts[key+':'+count++]=text.slice(start,end);
    start=end;
  }
  if(count<1 || count>80)return;
  parts[key]=String(count);
  cache.putAll(parts,seconds);
}

function publicFeed_(book, cache, state, fresh=false) {
  const key='public-feed-v2:'+state.revision;
  const cached=fresh ? null : cacheReadText_(cache,key);
  if (cached!==null) {
    try { return JSON.parse(cached); } catch {}
  }
  const sheets=new Map(book.getSheets().map(sheet=>[sheet.getName(),sheet]));
  const data={homeBanner:state.banner};
  for(const [key,[name,count]] of Object.entries(PUBLIC_TABS)) data[key]=readPublishedRows_(sheets.get(name),count);
  applyPublicPins_(data,sheets.get(PIN_SHEET_));
  const encoded=JSON.stringify(data);
  data.version=Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,encoded,Utilities.Charset.UTF_8)).replace(/=+$/,'');
  cacheWriteText_(cache,key,JSON.stringify(data),PUBLIC_CACHE_SECONDS);
  return data;
}

function allowedPublicPhotos_(data) {
  const ids=new Set();
  const add=text=>{
    for(const match of text.matchAll(/archive-photo\/([1-9]\d{0,6}-[a-f0-9-]{36})(?![\w-])/g)){
      if(ARCHIVE_PHOTO_ID.test(match[1]))ids.add(match[1]);
    }
  };
  if(data.homeBanner)add(data.homeBanner.src);
  for(const section of Object.keys(PUBLIC_TABS)){
    for(const record of data[section]) record.fields.forEach(add);
  }
  return ids;
}

function doGet(e) {
  const query=e?.parameter || {};
  const book=SpreadsheetApp.openById(BOOK);
  const cache=CacheService.getScriptCache();
  const state=readPublicRevision_(book);
  if (query.revision==='1') {
    return ContentService.createTextOutput(JSON.stringify({revision:state.revision})).setMimeType(ContentService.MimeType.JSON);
  }
  const snapshot=query.snapshot==='1';
  const data=publicFeed_(book,cache,state,snapshot);
  let response;
  if (query.images || query.image) {
    const allowed=allowedPublicPhotos_(data);
    const ids=[...new Set(String(query.images || query.image).split(',').slice(0,3))]
      .filter(id=>allowed.has(id));
    const images=readArchivePhotos_(book,cache,ids);
    response=query.images ? {images} : (images[query.image] ? {webp:images[query.image]} : {});
  } else {
    response=snapshot ? {...data,revision:state.revision} :
      query.ifVersion===data.version ? {unchanged:true,version:data.version} : data;
  }
  return ContentService.createTextOutput(JSON.stringify(response)).setMimeType(ContentService.MimeType.JSON);
}

// 공개 필터를 통과한 글에만 고정 순번을 붙인다.
function applyPublicPins_(data,sheet) {
  if (!sheet) return;
  const values=sheet.getRange(1,1,PIN_SECTIONS_.length,1).getValues();
  PIN_SECTIONS_.forEach((key,index)=>{
    const pins=pinLists_(values[index][0],data[key]);
    for(const row of data[key]){
      const board=pins.board.indexOf(row.id),home=pins.home.indexOf(row.id);
      if(board>=0)row.boardPin=board+1;
      if(home>=0)row.homePin=home+1;
    }
  });
}
