// 운영진의 토큰은 스크립트 속성에서만 읽습니다.
const PAGES_WORKFLOW_ = 'https://api.github.com/repos/JuHyeon-05/community/actions/workflows/public-pages.yml';
const PAGES_STATUS_ = 'https://juhyeon-05.github.io/community/publication.json';

function requestPagesPublication_() {
  const properties=PropertiesService.getScriptProperties();
  const token=properties.getProperty('PUBLIC_PAGES_TOKEN');
  if (!token) return '배포 연결 설정이 필요합니다.';
  let status;
  try {
    status=UrlFetchApp.fetch(PAGES_WORKFLOW_+'/dispatches',{
      method:'post',contentType:'application/json',headers:{Authorization:'Bearer '+token},
      payload:JSON.stringify({ref:'main'}),muteHttpExceptions:true
    }).getResponseCode();
  } catch { status=0; }
  const accepted=status>=200 && status<300;
  properties.setProperty('PUBLIC_PAGES_REQUEST',JSON.stringify({at:Date.now(),accepted}));
  return accepted ? '공개 사이트 갱신을 요청했습니다.' : '갱신 요청에 실패했습니다. 공개 동기화에서 다시 시도해 주세요.';
}

function getPagesPublicationStatus() {
  const book=authorized_();
  const state=readPublicRevision_(book);
  const properties=PropertiesService.getScriptProperties();
  const token=properties.getProperty('PUBLIC_PAGES_TOKEN');
  try {
    const response=UrlFetchApp.fetch(PAGES_STATUS_+'?check='+Date.now(),{muteHttpExceptions:true});
    if (response.getResponseCode()===200) {
      const published=JSON.parse(response.getContentText());
      if (published.revision===state.revision && Number.isFinite(published.publishedAt)) {
        const time=Utilities.formatDate(new Date(published.publishedAt),'Asia/Seoul','yyyy.MM.dd HH:mm');
        return '공개 반영 완료 · '+time;
      }
    }
    if (!token) return '갱신 요청에 사용할 GitHub 연결 설정이 필요합니다.';
    const last=JSON.parse(properties.getProperty('PUBLIC_PAGES_REQUEST')||'null');
    if (last && !last.accepted) return '최근 갱신 요청에 실패했습니다. 다시 시도해 주세요.';
    const runs=UrlFetchApp.fetch(PAGES_WORKFLOW_+'/runs?branch=main&per_page=1',{
      headers:{Authorization:'Bearer '+token},muteHttpExceptions:true
    });
    if (runs.getResponseCode()===200) {
      const run=JSON.parse(runs.getContentText()).workflow_runs?.[0];
      if (run && run.status!=='completed') return 'GitHub Pages에서 배포를 진행 중입니다.';
      if (run && ['failure','timed_out','action_required'].includes(run.conclusion) && (!last || Date.parse(run.created_at)>=last.at-5000))
        return '최근 배포가 실패했습니다. 이전 공개본을 유지하고 있습니다.';
    }
    return '아직 최신 변경이 반영되지 않았습니다. 잠시 뒤 상태를 확인해 주세요.';
  } catch {
    return '동기화 상태를 확인하지 못했습니다. 잠시 뒤 다시 확인해 주세요.';
  }
}

function retryPublicPages() {
  authorized_();
  return requestPagesPublication_();
}
