// 공개 화면과 같은 렌더러로 표시하고, 시트에는 마크다운 원문만 저장합니다.
(() => {
  if (!md) return;
  const toolbar=$('toolbar'), fields=$('fields');
  const style=document.createElement('style');
  style.textContent=[
    '#editor-page .preview-pane,#editor-page .pane-title,#editor-page>.footer-note{display:none}',
    '#editor-page .write-pane{grid-column:1/-1;padding:0;border:0;background:none}',
    '#toolbar{position:sticky;top:62px;background:var(--ivory);padding:8px 0;z-index:3;border-bottom:1px solid var(--line);margin-bottom:16px}',
    '#fields .categories{display:flex;gap:12px;flex-wrap:wrap;color:var(--gold-deep);font:var(--caption)}',
    '.categories .field{flex:1 1 135px;max-width:240px}',
    '.sheet{background:var(--ivory);max-width:820px;margin:auto;min-width:0}',
    '.sheet .field>label:not(.categories label),.bio>.field:not(.detail)>label,.writing>label{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}',
    '.sheet input,.bio input:not([type=file]){background:transparent;border:0;border-bottom:1px dotted var(--line);padding:0;min-height:26px;height:auto}',
    '#fields .headline input{font:var(--h1);min-height:1.4em}',
    '.profile-edit{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,2.05fr);gap:var(--gutter);align-items:start}',
    '.bio,.writing{min-width:0}.bio .field{margin-bottom:6px}.bio .detail{display:grid;grid-template-columns:5em minmax(0,1fr);gap:12px;align-items:baseline}.bio .detail label{font-weight:600}.bio .detail .live{grid-column:2}.bio .detail label+textarea[hidden]{display:none}.bio .detail .live[data-empty]::before{content:"—"}',
    '.bio .figure{width:100%;max-height:70vh;object-fit:contain;margin:12px 0}.bio .monogram{display:grid;place-items:center;background:var(--champagne);width:52px;height:52px;border-radius:50%;font:var(--h3);margin:12px 0}',
    '.live{min-height:1.7em;cursor:text;outline:none;white-space:normal;overflow-wrap:anywhere;caret-color:var(--ink)}',
    '.live:focus{outline:1px dashed var(--line);outline-offset:4px}.live p,.live li,.live td,.live th,.live h1,.live h2,.live h3{white-space:pre-wrap}',
    '.writing .live{min-height:38vh}.sheet .writing{border-top:1px solid var(--line);padding-top:20px;margin-top:20px}',
    '.live[data-empty]::before{content:attr(data-empty);color:var(--taupe);float:left;pointer-events:none}',
    '.live table{width:100%;table-layout:fixed;border-collapse:collapse}.live table.auto-columns{table-layout:auto}.live .table-frame{overflow:auto;max-width:100%}.live th{background:var(--ivory-deep)}.live :is(th,td){min-width:0;overflow-wrap:anywhere;vertical-align:top}.live :is(th,td):focus-within{outline:1px solid var(--gold)}',
    '.live .gap{height:1lh;margin:0}.live a{cursor:text}.live img{max-width:100%}',
    '#fields .writing textarea{min-height:45vh;font:var(--body)}.live-tools{color:var(--taupe);font:var(--caption);margin-bottom:14px}',
    '.table-dialog{padding:24px;border:1px solid var(--line);color:var(--ink);background:var(--ivory)}.table-dialog input{width:80px;margin:12px}.table-dialog select{margin:8px;padding:6px}.table-dialog::backdrop{background:#3a31283d}',
    '@media(max-width:760px){.profile-edit{grid-template-columns:minmax(0,1fr)}#toolbar{top:0;position:relative}.categories .field{max-width:none}.sheet{padding:16px}}'
  ].join('\n');
  document.head.append(style);
  const make=(tag,cl)=>{const e=document.createElement(tag);e.className=cl;return e;};
  const button=(name,fn)=>{
    const b=make('button','');b.type='button';b.textContent=name;b.onclick=fn;toolbar.append(b);return b;
  };
  let main,raw=false,editors=[],portrait;
  const selected=()=>lastEditor||main;
  const source=button('원문 보기',()=>{
    raw=!raw;source.textContent=raw?'서식 보기':'원문 보기';
    for(const editor of editors)editor.toggle();
    selected().focus();
  });
  const autoLine='<!--table:auto-->';
  const widthMenu='<p><label>열 너비<select name="width"><option value="equal">균등 분할</option><option value="auto">내용에 맞춤</option></select></label></p>';
  const dialog=make('dialog','table-dialog');
  dialog.innerHTML='<form method="dialog"><h3>표 삽입</h3><p><label>본문 행<input type="number" name="rows" value="2" min="1" max="50" required></label><label>열<input type="number" name="cols" value="3" min="1" max="12" required></label></p>'+widthMenu+'<p>맨 위에 제목 행이 추가됩니다.</p><br><button class="button" type="button">취소</button> <button class="button dark">삽입</button></form>';
  document.body.append(dialog);
  dialog.querySelector('button').onclick=()=>dialog.close();
  button('표 삽입',()=>dialog.showModal());
  dialog.querySelector('form').onsubmit=e=>{
    e.preventDefault();
    const form=new FormData(e.target),rows=+form.get('rows'),cols=+form.get('cols');
    const row=fn=>'| '+Array.from({length:cols},(_,i)=>fn(i)).join(' | ')+' |';
    const table=[row(i=>'제목 '+(i+1)),row(()=>'---'),...Array(rows).fill(row(()=>''))].join('\n');
    const pos=main.selectionEnd, lead=(pos?'\n\n':'')+(form.get('width')==='auto'?autoLine+'\n':'');
    dialog.close();
    main.setRangeText(lead+table+'\n\n',pos,pos,'end');
    main.setSelectionRange(pos+lead.length+2,pos+lead.length+6);
    main.dispatchEvent(new Event('input',{bubbles:true}));main.focus();
  };
  // 커서가 놓인 표의 설정만 변경합니다.
  const settings=make('dialog','table-dialog');
  settings.innerHTML='<form method="dialog"><h3>표 설정</h3>'+widthMenu+'<p><label>셀 글자 정렬<select name="align"><option value="">기존 유지</option><option value=":---">왼쪽</option><option value=":---:">가운데</option><option value="---:">오른쪽</option></select></label></p><p>Enter 줄바꿈 · Tab 다음 칸</p><br><button class="button" type="button">취소</button> <button class="button dark">적용</button></form>';
  document.body.append(settings);
  settings.querySelector('button').onclick=()=>settings.close();
  let target;
  const config=button('표 설정',()=>{
    const area=selected(),lines=area.value.split('\n');
    const line=area.value.slice(0,area.selectionStart).split('\n').length-1;
    const list=md.parse(area.value,{}).filter(t=>t.type==='table_open');
    const token=list.find(t=>line>=t.map[0]&&line<t.map[1])||(list.length===1?list[0]:null);
    if(!token){config.textContent='표 안을 먼저 클릭하세요';setTimeout(()=>config.textContent='표 설정',2400);return;}
    const start=token.map[0],auto=lines[start-1]===autoLine;
    target={area,start,lines,auto};
    settings.querySelector('[name=width]').value=auto?'auto':'equal';
    settings.querySelector('[name=align]').value='';
    settings.showModal();
  });
  settings.querySelector('form').onsubmit=e=>{
    e.preventDefault();
    const {area,start,lines,auto}=target,form=new FormData(e.target);
    const align=form.get('align'),next=form.get('width')==='auto';
    const from=start-Number(auto);
    const begin=lines.slice(0,from).reduce((n,line)=>n+line.length+1,0);
    const old=lines.slice(from,start+2).join('\n');
    const divider=lines[start+1];
    const replacement=(next?autoLine+'\n':'')+lines[start]+'\n'+(align?divider.replace(/:?-+:?/g,align):divider);
    settings.close();
    if(old!==replacement){
      area.setRangeText(replacement,begin,begin+old.length,'preserve');
      const cursor=begin+(next?autoLine.length+1:0)+lines[start].search(/[^|\s]/);
      area.setSelectionRange(Math.max(begin,cursor),Math.max(begin,cursor));
      area.dispatchEvent(new Event('input',{bubbles:true}));
    }
    area.focus();
  };
  // 글자 위치를 원문에 대응시켜 서식이나 사진 주소가 저장 과정에서 바뀌지 않게 합니다.
  function attach(area){
    const live=make('div','live md');
    live.contentEditable='true';live.setAttribute('role','textbox');live.setAttribute('aria-multiline','true');
    const label=area.labels[0].textContent;
    live.setAttribute('aria-label',label);area.after(live);
    let points=[],last=area.value,composition=null,undo=[],redo=[],anchor=null;
    const snapshot=()=>[last,area.selectionStart,area.selectionEnd];
    function draw(){
      const value=area.value;
      last=value;points=[];anchor=null;
      live.innerHTML=md.render(value);
      if(!value)live.dataset.empty=label.replace(' *','')+' 입력';else delete live.dataset.empty;
      const lines=value.split('\n'),starts=[0];
      lines.forEach(line=>starts.push(starts.at(-1)+line.length+1));

      for(const gap of live.querySelectorAll('div[aria-hidden]')){
        const count=parseInt(gap.style.height)||1;
        gap.replaceWith(...Array.from({length:count},()=>make('div','gap')));
      }
      if(!live.children.length||value.endsWith('\n')||!live.textContent.trim()&&!live.querySelector('img,hr,table,.gap'))live.append(make('div','gap'));
      // 표 안에는 셀마다 원문의 독립적인 편집 범위를 둡니다.
      const tables=[...live.querySelectorAll('table')];
      const ranges=new Map();
      if(tables.length){
        for(const token of md.parse(value,{}).filter(t=>t.type==='table_open')){
          const table=tables.shift();if(!table)break;
          Array.from(table.rows).forEach((row,i)=>{
            const n=token.map[0]+i+(i?1:0),line=lines[n]||'';
            const pipes=[...line.matchAll(/(?<!\\)\|/g)].map(m=>m.index);
            if(!line.trimStart().startsWith('|'))pipes.unshift(-1);
            if(!line.trimEnd().endsWith('|'))pipes.push(line.length);
            Array.from(row.cells).forEach((cell,j)=>{
              if(pipes[j+1]==null)return;
              const a=pipes[j]+1,b=pipes[j+1],s=line.slice(a,b);
              const begin=starts[n]+a+(s.trim()?s.length-s.trimStart().length:Math.min(1,s.length));
              ranges.set(cell,[begin,begin+s.trim().length]);
            });
          });
        }
      }
      let pos=0;
      const mark=(node,start,end)=>points.push({node,start,end});
      function walk(el){
        if(el.nodeType===3){
          if(!el.length)return;
          if(el.data==='\n'&&!el.parentElement.closest('pre')){el.remove();return;}
          const at=value.indexOf(el.data,pos);
          if(at>=0){pos=at+el.length;mark(el,at,pos);}
          else {
            const end=value.indexOf('\n',pos);
            mark(el,pos,Math.min(end<0?value.length:end,pos+el.length));
          }
          return;
        }
        if(el.matches('br')&&el.closest('th,td')){
          const match=/<br\s*\/?>/i.exec(value.slice(pos));
          if(match){
            pos+=match.index;
            // 빈 줄도 편집 가능한 커서 위치를 갖도록 합니다.
            if(!el.previousSibling||el.previousSibling.nodeName==='BR'){
              const before=document.createTextNode('\u200b');el.before(before);mark(before,pos,pos);
            }
            pos+=match[0].length;
            if(!el.nextSibling){
              const after=document.createTextNode('\u200b');el.after(after);mark(after,pos,pos);
            }
          }
          return;
        }
        if(el.matches('br')){
          const n=value.indexOf('\n',pos);if(n>=0)pos=n+1;return;
        }
        if(el.matches('img,hr')){
          const match=el.matches('img')?/!\[[^\]]*\]\([^\n]*?\)/.exec(value.slice(pos)):/^(?: *[-*_] *){3,}$/m.exec(value.slice(pos));
          if(match){const start=pos+match.index;pos=start+match[0].length;mark(el,start,pos);}
          return;
        }
        if(el.matches('.gap')){
          while(pos<value.length&&pos>0&&value[pos-1]!=='\n')pos++;
          mark(el,pos,pos);el.append(document.createElement('br'));pos++;return;
        }
        const cell=ranges.get(el);if(cell)pos=cell[0];
        if(cell&&!el.textContent&&!el.children.length){mark(el,pos,pos);el.append(document.createElement('br'));return;}
        for(const child of [...el.childNodes])walk(child);
        if(cell)pos=cell[1];
      }
      walk(live);
      // 줄 끝 공백은 렌더러가 생략해도 커서가 따라가도록 표시합니다.
      const tail=value.match(/[ \t]+$/)?.[0];
      if(tail&&points.at(-1)?.end===value.length-tail.length&&points.at(-1).node.nodeType===3){
        const p=points.at(-1);p.node.appendData(tail);p.end=value.length;
      }
      live.querySelectorAll('img[src^="archive-draft/"]').forEach(img=>showPhoto(img,img.getAttribute('src')));
      if(live.querySelector('img'))archiveMedia.observe(live);
    }
    function locate(offset,right=false){
      let best,cost=Infinity;
      for(const p of points){
        const distance=Math.max(p.start-offset,offset-p.end,0);
        if(distance<cost||right&&distance===cost){best=p;cost=distance;}
      }
      if(!best)return [live,0];
      const {node,start,end}=best;
      if(node.nodeType===3)return [node,Math.max(0,Math.min(node.length,offset-start))];
      if(node.matches('hr,img'))return [node.parentNode,[...node.parentNode.childNodes].indexOf(node)+Number(offset>=end)];
      return [node,0];
    }
    function restore(){
      if(raw||document.activeElement!==live)return;
      const a=area.selectionStart,b=area.selectionEnd;
      const from=locate(a),to=a===b?from:locate(b,true);
      getSelection().setBaseAndExtent(...from,...to);
      anchor=[...from,...to];
    }
    function offset(node,n){
      const p=points.find(x=>x.node===node);
      if(p)return Math.min(p.end,p.start+n);
      const child=node.childNodes[n];
      if(child){const first=points.find(x=>child.contains(x.node));if(first)return first.start;}
      const prev=node.childNodes[n-1];
      if(prev){const end=points.findLast(x=>prev.contains(x.node));if(end)return end.end;}
      return node===live&&n?last.length:0;
    }
    function sync(){
      const sel=getSelection();
      if(raw||composition||!sel.rangeCount||!live.contains(sel.anchorNode)||!live.contains(sel.focusNode))return;
      const r=sel.getRangeAt(0);
      if(anchor&&[r.startContainer,r.startOffset,r.endContainer,r.endOffset].every((v,i)=>v===anchor[i]))return;
      anchor=null;
      const a=offset(r.startContainer,r.startOffset),b=offset(r.endContainer,r.endOffset);
      area.setSelectionRange(Math.min(a,b),Math.max(a,b));
    }
    function apply([value,a,b]){
      area.value=value;area.setSelectionRange(a,b);dirty=true;
      draw();restore();
      const rect=getSelection().rangeCount?getSelection().getRangeAt(0).getBoundingClientRect():null;
      if(rect?.height&&rect.bottom>innerHeight-20)window.scrollBy(0,rect.bottom-innerHeight+60);
    }
    function remember(){
      undo.push(snapshot());if(undo.length>100)undo.shift();redo=[];
    }
    function history(from,to){
      if(!from.length)return;
      to.push(snapshot());apply(from.pop());
    }
    function change(text,a=area.selectionStart,b=area.selectionEnd){
      remember();
      const pos=a+text.length;
      apply([last.slice(0,a)+text+last.slice(b),pos,pos]);
    }
    function cellOf(){
      const node=getSelection().anchorNode;
      return (node?.nodeType===3?node.parentElement:node)?.closest('td,th');
    }
    function advance(reverse){
      const cell=cellOf();if(!cell)return false;
      const cells=[...cell.closest('table').querySelectorAll('th,td')];
      const target=cells[cells.indexOf(cell)+(reverse?-1:1)];
      if(target){
        const p=points.find(x=>target.contains(x.node));
        if(p){const end=points.findLast(x=>target.contains(x.node));area.setSelectionRange(p.start,end.end);restore();}
      }else if(!reverse){
        const end=last.indexOf('\n',area.selectionEnd);
        if(end<0)change('\n\n',last.length,last.length);
        else {area.setSelectionRange(end+1,end+1);restore();}
      }
      return true;
    }
    live.addEventListener('focus',()=>{lastEditor=area;});
    live.addEventListener('click',e=>{if(e.target.closest('a'))e.preventDefault();sync();});
    live.addEventListener('keyup',sync);
    live.addEventListener('pointerup',sync);
    live.addEventListener('blur',sync);
    live.addEventListener('keydown',e=>{
      if(composition||e.isComposing)return;
      sync();
      if(e.ctrlKey||e.metaKey){
        const k=e.key.toLowerCase();
        if(k==='z'||k==='y'){e.preventDefault();if(e.shiftKey||k==='y')history(redo,undo);else history(undo,redo);}
        if(k==='b'||k==='i'){e.preventDefault();toolbar.querySelector(k==='b'?'[data-mark=bold]':'[data-mark=italic]').click();}
        if(k==='a'){e.preventDefault();area.setSelectionRange(0,last.length);restore();}
      }
      if(e.key==='Tab'){
        if(advance(e.shiftKey))e.preventDefault();
        else if(!e.shiftKey&&!e.ctrlKey&&!e.altKey){e.preventDefault();change('\u200B'+'\u00A0'.repeat(4)+'\u200B');}
      }
    });
    live.addEventListener('cut',e=>{
      sync();
      const a=area.selectionStart,b=area.selectionEnd;
      if(a!==b){
        e.preventDefault();e.clipboardData.setData('text/plain',last.slice(a,b));change('');
      }
    });
    live.addEventListener('paste',e=>{
      e.preventDefault();sync();
      let text=e.clipboardData.getData('text/plain').replace(/\r\n?/g,'\n');
      if(cellOf()&&cellOf().contains(getSelection().focusNode))text=text.replace(/\n/g,'<br>').replace(/\|/g,'\\|');
      if(text)change(text);
    });
    live.addEventListener('drop',e=>e.preventDefault());
    // 조합 중에는 노드를 교체하지 않아 한글 자모 입력을 보존합니다.
    live.addEventListener('compositionstart',()=>{sync();composition=snapshot();});
    live.addEventListener('compositionend',e=>{
      const before=composition;composition=null;
      if(before&&e.data)change(e.data,before[1],before[2]);else {draw();restore();}
    });
    live.addEventListener('beforeinput',e=>{
      if(composition||e.isComposing)return;
      e.preventDefault();sync();
      const type=e.inputType;
      let a=area.selectionStart,b=area.selectionEnd;
      const cell=cellOf();
      if(type==='historyUndo')return history(undo,redo);
      if(type==='historyRedo')return history(redo,undo);
      if(type==='insertParagraph'||type==='insertLineBreak'){
        if(cell&&cell.contains(getSelection().focusNode))return change('<br>');
        return change('\n');
      }
      if(type.startsWith('delete')){
        if(a===b){
          const back=type.endsWith('Backward');
          if(cell){
            const block=points.filter(p=>cell.contains(p.node));
            if(back?a<=block[0]?.start:b>=block.at(-1)?.end)return;
            const br=back?last.slice(0,a).match(/<br\s*\/?>$/i):last.slice(b).match(/^<br\s*\/?>/i);
            if(br)return change('',back?a-br[0].length:a,back?b:b+br[0].length);
          }
          if(back)a-=Array.from(last.slice(0,a)).at(-1)?.length||0;
          else b+=Array.from(last.slice(b))[0]?.length||0;
        }
        if(a!==b)change('',a,b);
      }else if(type.startsWith('insert')&&e.data)change(cell&&e.data==='|'?'\\|':e.data);
    });
    area.addEventListener('input',()=>{
      if(!raw&&last!==area.value)remember();
      if(raw){last=area.value;undo=[];redo=[];}else {draw();restore();}
    });
    const rangeText=area.setRangeText.bind(area);
    area.setRangeText=(...args)=>{
      const [text,start,end,mode]=args;
      rangeText(...args);
      if(!raw&&start===end&&mode==='select'){
        if(text==='****'||text==='**'){
          const half=text.length/2;
          area.setSelectionRange(start+half,start+half);
        }else if(text.startsWith('::: ')||text.startsWith('\n```')){
          const at=start+text.indexOf('\n',1)+1;
          area.setSelectionRange(at,at);
        }else area.setSelectionRange(start+text.length,start+text.length);
      }
      if(!raw&&area.value!==last){remember();draw();restore();}
    };
    const focus=area.focus.bind(area);
    area.focus=()=>{if(raw)return focus();live.focus();restore();};
    area.addEventListener('invalid',()=>{if(!raw)source.click();});
    area.labels[0].onclick=e=>{e.preventDefault();area.focus();};
    function toggle(){
      area.hidden=!raw;live.hidden=raw;
      if(!raw)draw();
    }
    toggle();editors.push({toggle});
  }
  // 기존 사진 선택기와 도구 모음이 바꾼 원문도 즉시 반영합니다.
  const oldRender=renderEditor;
  renderEditor=function(record){
    raw=false;editors=[];portrait=null;source.textContent='원문 보기';
    if(fields.contains($('date-note')))toolbar.after($('date-note'));
    oldRender(record);
    const profile=current.key==='characters';
    main=$(profile?'field-7':'field-3');lastEditor=main;
    const paper=make('div',profile?'profile-edit':'sheet panel');
    const meta=make('div','categories');
    const wrap=id=>$(id).parentElement;
    meta.append(wrap(profile||current.key!=='notice'?'field-1':'field-0'),wrap('category-2'));
    const title=wrap(current.key==='notice'?'field-1':'field-0');
    title.classList.add('headline');main.parentElement.classList.add('writing');
    fields.append(paper);
    if(profile){
      fields.prepend(meta);
      const bio=make('aside','panel bio');
      portrait=make('img','figure');portrait.alt='전신 사진';
      const initial=make('div','monogram');
      const name=$('field-0');
      const setName=()=>initial.textContent=Array.from(name.value)[0]||'✧';
      name.addEventListener('input',setName);setName();
      bio.append(portrait,initial,title,wrap('field-3'));
      for(const [,key] of characterProfile.details){
        const row=wrap(key==='personality'?'field-5':'profile-'+key);
        row.classList.add('detail');bio.append(row);
      }
      paper.append(bio,main.parentElement);
    }else{
      paper.append(meta,title);
      if(current.key!=='notice')paper.append(wrap('field-2'));
      else paper.append($('date-note'));
      paper.append(main.parentElement);
    }
    for(const area of fields.querySelectorAll('textarea'))attach(area);
    updatePreview();
    title.querySelector('input').focus({preventScroll:true});
  };
  // 편집 중 사진을 다시 선택하면 본문과 왼쪽 프로필에 즉시 반영합니다.
  updatePreview=function(){
    if(portrait){
      const src=photoSlots.fullBody||'';
      if(portrait.dataset.original!==src){
        portrait.dataset.original=src;showPhoto(portrait,src);
        portrait.nextElementSibling.hidden=!!src;
      }
    }
    archiveMedia.observe($('editor-page'));
  };
})();
