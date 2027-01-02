
const archiveMarkdown = (() => {
  // 마크다운 확장 기능
  function install(md) {
    if (!md || md.__archiveMarkdownInstalled) return;
    md.__archiveMarkdownInstalled = true;

    // 표 밖에서는 HTML을 계속 일반 텍스트로 처리합니다.
    md.block.ruler.before('table','table_width',(state,start,end,silent)=>{
      const line=state.src.slice(state.bMarks[start],state.eMarks[start]);
      if(line!=='<!--table:auto-->'||start+2>=end)return false;
      const divider=state.src.slice(state.bMarks[start+2],state.eMarks[start+2]);
      if(!divider.includes('|')||!/^[|:\s-]+$/.test(divider))return false;
      if(!silent)state.line=start+1;
      return true;
    },{alt:['paragraph']});
    md.core.ruler.after('inline','archive_cells',state=>{
      const lines=state.src.split('\n');
      let inTable=false;
      for(const token of state.tokens){
        if(token.type==='table_open'){
          inTable=true;
          if(lines[token.map[0]-1]==='<!--table:auto-->')token.attrSet('class','auto-columns');
        }
        if(token.type==='table_close')inTable=false;
        if(!inTable||token.type!=='inline')continue;
        token.children=token.children.flatMap(child=>{
          if(child.type!=='text'||!/<br\s*\/?>/i.test(child.content))return [child];
          const output=[];
          child.content.split(/<br\s*\/?>/i).forEach((part,i)=>{
            if(i)output.push(new state.Token('archive_cell_break','br',0));
            if(part)output.push(Object.assign(new state.Token('text','',0),{content:part,level:child.level}));
          });
          return output;
        });
      }
    });
    md.renderer.rules.archive_cell_break=()=>'<br>';
    md.renderer.rules.table_open=(tokens,i,opts,env,self)=>
      '<div class="table-frame">'+self.renderToken(tokens,i,opts);
    md.renderer.rules.table_close=()=>'</table></div>\n';

    const alignments = ['left', 'center', 'right'];

    // -# 작은 글씨 및 문단 정렬
    md.block.ruler.before('fence', 'archive_format',
      function (state, start, end, silent) {
        if (state.sCount[start] - state.blkIndent >= 4) {
          return false;
        }

        const line = state.src.slice(
          state.bMarks[start] + state.tShift[start],
          state.eMarks[start]
        );

        const small = /^-#\s+(.+)$/.exec(line);

        if (small) {
          if (silent) return true;

          const token = state.push('archive_small', 'p', 0);
          token.content = small[1];
          token.map = [start, start + 1];
          state.line = start + 1;
          return true;
        }

        const match = /^:::\s+(left|center|right)\s*$/.exec(line);
        if (!match) return false;

        let close = start + 1;

        while (close < end) {
          const text = state.src.slice(
            state.bMarks[close] + state.tShift[close],
            state.eMarks[close]
          );

          if (/^:::\s*$/.test(text)) break;
          close++;
        }

        if (close >= end) return false;
        if (silent) return true;

        const token = state.push('archive_align', 'div', 0);
        token.content = state.getLines(
          start + 1, close, state.blkIndent, false
        );
        token.meta = match[1];
        token.map = [start, close + 1];

        state.line = close + 1;
        return true;
      },
      { alt: ['paragraph', 'reference', 'blockquote', 'list'] }
    );

    // 문장 중간 및 Tab 뒤에서도 작은 글씨를 지원합니다.
    md.inline.ruler.before('text', 'archive_small_inline',
      function (state, silent) {
        const start = state.pos;

        if (state.src.slice(start, start + 2) !== '-#') {
          return false;
        }

        // 일반 공백 및 Tab 특수 공백 허용
        if (
          start > 0 &&
          !/[\s\u200B]/.test(state.src[start - 1])
        ) {
          return false;
        }

        // 링크 내부에서는 중복 링크 생성 방지
        if (state.linkLevel > 0) return false;

        const remaining = state.src.slice(start, state.posMax);
        const match = /^-#[ \t]+([^\n]+)/.exec(remaining);

        if (!match || !match[1].trim()) {
          return false;
        }

        if (!silent) {
          const token = state.push(
            'archive_small_inline', 'span', 0
          );
          token.content = match[1];
        }

        state.pos += match[0].length;
        return true;
      }
    );

    md.renderer.rules.archive_small_inline =
      (tokens, i, options, env) =>
        '<span style="font-size:0.8em;opacity:0.85">' +
        md.renderInline(tokens[i].content, env) +
        '</span>';

    md.renderer.rules.archive_small = (tokens, i, opts, env) =>
      '<p style="font-size:0.8em;margin:0;opacity:0.85">' +
      md.renderInline(tokens[i].content, env) +
      '</p>\n';

    md.renderer.rules.archive_align = (tokens, i, opts, env) => {
      const token = tokens[i];
      const align = alignments.includes(token.meta)
        ? token.meta : 'left';

      return '<div style="text-align:' + align + ';margin:0">' +
        md.render(token.content, env) +
        '</div>\n';
    };

    // 일반 문단의 기본 여백 제거
    // 입력한 빈 줄을 기준으로 여백을 표시
    const original = md.renderer.rules.paragraph_open;

    md.renderer.rules.paragraph_open = (
      tokens, i, options, env, renderer
    ) => {
      tokens[i].attrSet(
        'style',
        'margin-block:0;' + (tokens[i].attrGet('style') || '')
      );

      return original
        ? original(tokens, i, options, env, renderer)
        : renderer.renderToken(tokens, i, options);
    };

    // 연속 엔터로 만든 빈 줄 보존
    md.core.ruler.after('block', 'archive_blank_lines', state => {
      if (state.inlineMode) return;

      const lines = state.src.split('\n');
      const output = [];
      let lastStart = -1;

      function addBlank(count) {
        if (count <= 0) return;

        const token = new state.Token('archive_blank', '', 0);
        token.meta = count;
        output.push(token);
      }

      for (const token of state.tokens) {
        if (
          token.level === 0 &&
          token.nesting !== -1 &&
          token.map &&
          token.map[0] > lastStart
        ) {
          const start = token.map[0];
          let count = 0;

          for (
            let j = start - 1;
            j > lastStart && j >= 0 && !lines[j].trim();
            j--
          ) {
            count++;
          }

          addBlank(count);
          lastStart = start;
        }

        output.push(token);
      }

      // 문서 마지막에 입력한 빈 줄도 보존
      if (lastStart >= 0) {
        let trailing = 0;

        for (
          let j = lines.length - 1;
          j >= 0 && !lines[j].trim();
          j--
        ) {
          trailing++;
        }

        addBlank(Math.max(0, trailing - 1));
      }

      state.tokens = output;
    });
    
    // 목록 내부의 빈 줄과 문단 간격을 유지합니다.
    md.core.ruler.after(
      'archive_blank_lines',
      'archive_list_spacing',
      state => {
        const lines = state.src.split('\n');
        const stack = [];

        function applySpacing(token) {
          if (!token.map) return;

          let count = 0;

          for (
            let i = token.map[0] - 1;
            i >= 0 && !lines[i].trim();
            i--
          ) {
            count++;
          }

          if (count > 0) {
            token.attrJoin(
              'style',
              'margin-top:' + (count * 1.5) + 'em;' +
              'margin-top:' + count + 'lh;'
            );
          }
        }

        for (const token of state.tokens) {
          if (
            token.type === 'ordered_list_open' ||
            token.type === 'bullet_list_open'
          ) {
            stack.push({ count: 0, start: -1 });
          }

          const list = stack[stack.length - 1];

          if (list && token.type === 'list_item_open') {
            if (list.count++ > 0) applySpacing(token);
            list.start = token.map[0];
          }

          if (
            list &&
            token.type === 'paragraph_open' &&
            token.map &&
            token.map[0] > list.start
          ) {
            applySpacing(token);
          }

          if (
            token.type === 'ordered_list_close' ||
            token.type === 'bullet_list_close'
          ) {
            stack.pop();
          }
        }
      }
    );

    md.renderer.rules.archive_blank = (tokens, i) => {
      const count = tokens[i].meta;

      return '<div aria-hidden="true" style="' +
        'height:' + (count * 1.5) + 'em;' +
        'height:' + count + 'lh;' +
        'margin:0;padding:0"></div>\n';
    };
  }

  // 운영진 글 작성 도구
  function addToolbar(toolbar, getEditor) {

    // Tab 키를 누르면 강제 공백 4칸을 삽입합니다.
    document.addEventListener('keydown', event => {
      const area = event.target;

      if (
        event.key !== 'Tab' ||
        event.shiftKey ||
        event.ctrlKey ||
        event.altKey ||
        event.metaKey ||
        !area.matches('#fields textarea') ||
        area.disabled ||
        area.readOnly
      ) return;

      event.preventDefault();

      const space = '\u200B' +
        '\u00A0'.repeat(4) + '\u200B';

      area.setRangeText(
        space,
        area.selectionStart,
        area.selectionEnd,
        'end'
      );

      area.dispatchEvent(
        new Event('input', { bubbles: true })
      );
    });

    const tools = [
      ['subtitle', '부제목'],
      ['small', '-# 작은 글씨'],
      ['left', '왼쪽 정렬'],
      ['center', '중앙 정렬'],
      ['right', '오른쪽 정렬']
    ];

    for (const [type, label] of tools) {
      const button = document.createElement('button');

      button.type = 'button';
      button.textContent = label;

      button.addEventListener('mousedown', event => {
        event.preventDefault();
      });

      button.addEventListener('click', () => {
        const area = getEditor();
        if (!area) return;

        const value = area.value;
        let start = area.selectionStart;
        let end = area.selectionEnd;

        // 선택 범위를 문단의 줄 단위로 확장
        start = start === 0
          ? 0
          : value.lastIndexOf('\n', start - 1) + 1;

        if (end > start && value[end - 1] === '\n') {
          end--;
        }

        const nextLine = value.indexOf('\n', end);
        end = nextLine < 0 ? value.length : nextLine;

        const selected = value.slice(start, end);
        
        const replacement = type === 'subtitle'
          ? selected.split('\n').map(line =>
              !line.trim()
                ? line
                : '### ' + line.replace(/^#{1,6}\s+/, '')
            ).join('\n') || '### '
          : type === 'small'
            ? selected.split('\n').map(line =>
                line.startsWith('-# ') || !line.trim()
                  ? line
                  : '-# ' + line
              ).join('\n') || '-# '
            : '::: ' + type + '\n' + selected + '\n:::';

        area.setRangeText(
          replacement, start, end, 'select'
        );

        area.dispatchEvent(
          new Event('input', { bubbles: true })
        );

        area.focus();
      });

      toolbar.appendChild(button);
    }
  }

  return { install, addToolbar };
})();
