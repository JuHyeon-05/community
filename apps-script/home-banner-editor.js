// 기존 글 편집과 별도로 홈 배너만 교체합니다.
{
  const panel = $('home-banner-settings');
  const form = $('home-banner-form');
  const input = $('home-banner-file');
  const alt = $('home-banner-alt');
  const status = $('home-banner-status');
  const preview = $('home-banner-preview');
  const clear = $('home-banner-clear');
  let ready = false;
  let currentBanner = null;

  function renderBanner(banner) {
    currentBanner = banner;
    preview.replaceChildren();
    alt.value = banner?.alt || '';
    clear.disabled = !banner;
    if (!banner) return;
    const image = document.createElement('img');
    image.alt = banner.alt || '';
    showPhoto(image,banner.src);
    preview.append(image);
    archiveMedia.observe(preview);
  }

  panel.addEventListener('toggle',async()=>{
    if (!panel.open || ready) {
      if (panel.open) archiveMedia.observe(preview);
      return;
    }
    form.inert = true;
    status.textContent = '배너를 불러오는 중…';
    try {
      renderBanner(await rpc('loadHomeBanner'));
      ready = true;
      status.textContent = currentBanner ? '현재 공개 중인 배너입니다.' : '등록된 배너가 없습니다.';
    } catch(error) {
      status.textContent = error.message || '배너를 불러오지 못했습니다.';
    } finally { form.inert = false; }
  });

  async function changeBanner(remove) {
    const file = input.files[0];
    if (!remove && !file) { status.textContent='사진 파일을 선택해 주세요.'; return; }
    form.inert = true;
    status.textContent = '배너에 반영하는 중…';
    try {
      const image = remove ? null : await resizePhoto(file,'banner');
      renderBanner(await rpc('saveHomeBanner',image?.split(',')[1] ?? null,remove ? '' : alt.value));
      input.value = '';
      status.textContent = remove ? '공개 배너를 내렸습니다.' : '공개 배너에 사진을 적용했습니다.';
    } catch(error) {
      status.textContent = error.message || '배너를 저장하지 못했습니다.';
    } finally { form.inert = false; }
  }
  form.addEventListener('submit',event=>{event.preventDefault();changeBanner(false);});
  clear.addEventListener('click',()=>changeBanner(true));
}
