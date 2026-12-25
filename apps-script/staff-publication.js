// 운영진 화면의 상태 조회와 수동 재시도입니다.
(() => {
  const panel=document.createElement('details');
  panel.className='home-banner-settings panel';
  panel.innerHTML='<summary>공개 동기화</summary><p role="status">상태 확인을 눌러 주세요.</p>'+
    '<button class="button" type="button">상태 확인</button> <button class="button" type="button">다시 배포</button>';
  const message=panel.querySelector('p');
  const buttons=[...panel.querySelectorAll('button')];

  async function invoke(method) {
    buttons.forEach(button=>{button.disabled=true;});
    message.textContent='확인 중입니다…';
    try {
      message.textContent=await rpc(method);
    } catch(error) {
      message.textContent=error.message||'요청에 실패했습니다.';
    } finally {
      buttons.forEach(button=>{button.disabled=false;});
    }
  }

  buttons[0].onclick=()=>invoke('getPagesPublicationStatus');
  buttons[1].onclick=()=>invoke('retryPublicPages');
  $('home-banner-settings').before(panel);
})();
