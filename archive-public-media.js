// 공개 사진은 Pages에서 파일로 내려받고 브라우저에서 지연 로딩합니다.
const archiveMedia = (() => {
  const pattern = /^archive-photo\/([1-9]\d{0,6}-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/;

  function key(source) {
    return pattern.exec(source || '')?.[1] || '';
  }

  function url(id) {
    return './media/' + id + '.webp';
  }

  function configureMarkdown(md) {
    const render = md.renderer.rules.image;
    md.renderer.rules.image = (tokens, index, options, env, renderer) => {
      const token = tokens[index];
      const id = key(token.attrGet('src'));
      if (id) token.attrSet('src', url(id));
      token.attrSet('loading', 'lazy');
      token.attrSet('decoding', 'async');
      return render(tokens, index, options, env, renderer);
    };
  }

  return {key, url, configureMarkdown};
})();
