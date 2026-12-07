// 고정 설정은 글을 다시 저장하지 않고 게시판별로 한 번에 변경한다.
(() => {
  const trigger=document.createElement('button');
  trigger.type='button';
  trigger.textContent='고정 관리';
  $('create').before(trigger);
  trigger.onclick=async()=>{
    const key=activeKey;
    const name=$('section').selectedOptions[0].textContent;
    const dialog=document.createElement('dialog');
    dialog.style.cssText='width:min(32rem,92vw);max-height:85vh;overflow:auto;padding:24px;border:1px solid #E2D6BE;background:#FFFDF8;color:#3A3128;font:inherit';
    const title=document.createElement('h2');
    title.textContent=name+' 고정 관리';
    dialog.setAttribute('aria-label',title.textContent);
    const status=document.createElement('p');
    status.setAttribute('role','status');
    status.textContent='글 목록을 불러오는 중입니다.';
    const form=document.createElement('form');
    const close=document.createElement('button');
    close.textContent='닫기';close.type='button';close.onclick=()=>dialog.close();
    dialog.append(title,form,status,close);
    document.body.append(dialog);dialog.onclose=()=>dialog.remove();dialog.showModal();
    try {
      const {pins,rows}=await rpc('loadPins',key);
      if(!dialog.open)return;
      const controls={board:[],home:[]};
      function group(field,label,count) {
        const heading=document.createElement('h3');heading.textContent=label;form.append(heading);
        for(let i=0;i<count;i++){
          const select=document.createElement('select');
          select.style.cssText='display:block;width:100%;margin:6px 0';
          select.setAttribute('aria-label',label+' '+(i+1)+'번');
          select.add(new Option((i+1)+'번 · 고정 안 함',''));
          for(const row of rows)select.add(new Option(row.title,row.id));
          select.value=pins[field][i]||'';
          controls[field].push(select);form.append(select);
        }
      }
      group('board','게시판 상단',4);
      if(key==='world'||key==='characters')group('home','메인 홈 카드',key==='world'?3:4);
      const save=document.createElement('button');save.textContent='고정 저장';form.append(save);
      status.textContent='';
      form.onsubmit=async e=>{
        e.preventDefault();
        const next={};
        for(const [field,selects] of Object.entries(controls)){
          next[field]=selects.map(s=>s.value).filter(Boolean);
          if(new Set(next[field]).size!==next[field].length){status.textContent='같은 영역에는 한 글을 한 번만 선택해 주세요.';return;}
        }
        save.disabled=true;
        try {
          const message=await rpc('savePins',key,pins,next);
          Object.assign(pins,next);
          status.textContent='고정 설정을 저장했습니다. '+message;
        } catch(error){status.textContent=error.message;}
        finally{save.disabled=false;}
      };
    } catch(error){status.textContent=error.message;}
  };
})();
