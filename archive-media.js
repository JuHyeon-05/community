// 사진 데이터는 이미지가 화면에 가까워질 때만 공개 API에서 읽습니다.
const archiveMedia = (() => {
  const endpoint = 'https://script.google.com/macros/s/AKfycbwBJzoaCelMWKAfPuQqFW8rvhB8booUS9DAVGS4k2YS5VWuzWU2KCO3ZlJEOO-71iHcCQ/exec';
  const keyPattern = /^archive-photo\/([1-9]\d{0,6}-[a-f0-9-]{36})$/;
  const recent = new Map();
  const pending = new Map();

  function key(src) {
    return keyPattern.exec(src || '')?.[1] || '';
  }

  async function load(id) {
    if (recent.has(id)) return recent.get(id);
    if (pending.has(id)) return pending.get(id);
    const request = fetch(endpoint + '?image=' + encodeURIComponent(id), {credentials: 'omit'})
      .then(async response => {
        if (!response.ok) throw Error();
        const {webp} = await response.json();
        if (typeof webp !== 'string' || !webp.startsWith('UklGR')) throw Error();
        const url = 'data:image/webp;base64,' + webp;
        if (recent.size >= 12) recent.delete(recent.keys().next().value);
        recent.set(id, url);
        return url;
      }).finally(() => pending.delete(id));
    pending.set(id, request);
    return request;
  }

  const observer = new IntersectionObserver(entries => {
    for (const {target, isIntersecting} of entries) {
      if (!isIntersecting) continue;
      observer.unobserve(target);
      load(target.dataset.archivePhoto)
        .then(src => { if (target.isConnected) target.src = src; })
        .catch(() => target.remove());
    }
  }, {rootMargin: '180px'});

  function observe(container) {
    observer.disconnect();
    container.querySelectorAll('img[data-archive-photo]:not([src])').forEach(img => observer.observe(img));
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
  return {key, observe, configureMarkdown};
})();
