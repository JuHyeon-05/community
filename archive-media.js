// 뷰포트에 가까운 사진만 불러오고 같은 사진 요청은 합칩니다.
const archiveMedia = (() => {
  const endpoint = 'https://script.google.com/macros/s/AKfycbwBJzoaCelMWKAfPuQqFW8rvhB8booUS9DAVGS4k2YS5VWuzWU2KCO3ZlJEOO-71iHcCQ/exec';
  const keyPattern = /^archive-photo\/([1-9]\d{0,6}-[a-f0-9-]{36})$/;
  const recent = new Map();
  const pending = new Map();
  const queue = new Map();
  const maxAge=86400000;
  let browserCache=null, batch=false, queueScheduled=false, published=null;

  function key(src) {
    return keyPattern.exec(src || '')?.[1] || '';
  }

  function cacheUrl(id) {
    return new URL('./cached-archive-image/'+id,location.href).href;
  }

  function enablePublicCache(){
    batch=true;
    if(window.caches && /^https?:$/.test(location.protocol))
      browserCache=caches.open('archive-public-images-v1').catch(()=>null);
  }

  function keepPublicImages(data){
    published=new Set();
    const collect=text=>{
      for(const match of text.matchAll(/archive-photo\/([1-9]\d{0,6}-[a-f0-9-]{36})(?![\w-])/g))published.add(match[1]);
    };
    if(typeof data.homeBanner?.src==='string')collect(data.homeBanner.src);
    for(const section of ['notice','world','characters','archive','etc']){
      for(const row of data[section])row.fields.forEach(collect);
    }
    for(const id of recent.keys())if(!published.has(id))recent.delete(id);
    browserCache?.then(async cache=>{
      if(!cache)return;
      await Promise.all((await cache.keys()).filter(req=>!published.has(new URL(req.url).pathname.split('/').at(-1))).map(req=>cache.delete(req)));
    }).catch(()=>{});
  }

  async function readStored(id){
    const cache=await browserCache;
    if(!cache)return '';
    try{
      const response=await cache.match(cacheUrl(id));
      const age=Date.now()-Number(response?.headers.get('x-archive-saved-at'));
      if(response && age>=0 && age<maxAge)return response.text();
      if(response)await cache.delete(cacheUrl(id));
    }catch{}
    return '';
  }

  function remember(id,webp){
    if(typeof webp!=='string'||!webp.startsWith('UklGR')|| (published && !published.has(id)))throw Error();
    const url='data:image/webp;base64,'+webp;
    if(recent.size>=12)recent.delete(recent.keys().next().value);
    recent.set(id,url);
    browserCache?.then(cache=>{
      if(cache && published?.has(id))
        return cache.put(cacheUrl(id),new Response(webp,{headers:{'x-archive-saved-at':String(Date.now())}}));
    }).catch(()=>{});
    return url;
  }

  async function fetchImages(entries, grouped=batch){
    try{
      const ids=entries.map(([id])=>id);
      const query=grouped?'images='+encodeURIComponent(ids.join(',')):'image='+encodeURIComponent(ids[0]);
      const response=await fetch(endpoint+'?'+query,{credentials:'omit',cache:'no-store'});
      if(!response.ok)throw Error();
      const data=await response.json();
      if(grouped&&!data.images){
        // 공개 API가 이전 버전이면 기존 단일 사진 조회를 유지합니다.
        for(const entry of entries)fetchImages([entry],false);
        return;
      }
      for(const [id,{resolve,reject}] of entries){
        try{resolve(remember(id,grouped?data.images?.[id]:data.webp));}catch(error){reject(error);}
      }
    }catch(error){
      for(const [,request] of entries)request.reject(error);
    }
  }

  function queueImage(id){
    return new Promise((resolve,reject)=>{
      queue.set(id,{resolve,reject});
      if(queueScheduled)return;
      queueScheduled=true;
      setTimeout(()=>{
        const entries=[...queue];
        queue.clear();queueScheduled=false;
        const size=batch?3:1;
        for(let i=0;i<entries.length;i+=size)fetchImages(entries.slice(i,i+size));
      },0);
    });
  }

  function load(id) {
    if(published && !published.has(id))return Promise.reject(Error());
    if(recent.has(id))return Promise.resolve(recent.get(id));
    if(pending.has(id))return pending.get(id);
    const request=readStored(id).then(webp=>{
      if(webp.startsWith('UklGR')){
        if(published && !published.has(id))throw Error();
        return 'data:image/webp;base64,'+webp;
      }
      return queueImage(id);
    }).finally(()=>pending.delete(id));
    pending.set(id,request);
    return request;
  }

  const observer = new IntersectionObserver(entries => {
    for (const {target, isIntersecting} of entries) {
      if (!isIntersecting) continue;
      observer.unobserve(target);
      load(target.dataset.archivePhoto)
        .then(src => { if (target.isConnected) { delete target.dataset.archivePreview; target.src = src; } })
        .catch(() => { if (!target.hasAttribute('data-archive-preview')) target.remove(); });
    }
  }, {rootMargin: '180px'});

  function observe(container) {
    observer.disconnect();
    container.querySelectorAll('img[data-archive-photo]:not([src]),img[data-archive-preview]').forEach(img => observer.observe(img));
  }

  function configureMarkdown(md) {
    if (!md) return;
    const render = md.renderer.rules.image;
    md.renderer.rules.image = (tokens, i, options, env, self) => {
      const token = tokens[i];
      const id = key(token.attrGet('src'));
      if (id) token.attrs[token.attrIndex('src')] = ['data-archive-photo', id];
      token.attrSet('loading', 'lazy');
      token.attrSet('decoding', 'async');
      return render(tokens, i, options, env, self);
    };
  }
  return {key, load, observe, configureMarkdown,enablePublicCache,keepPublicImages};
})();
