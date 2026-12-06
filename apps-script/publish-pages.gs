// 운영진 프로젝트의 스크립트 속성에 등록한 저장소 전용 토큰만 사용한다.
function requestPagesPublication_() {
  const token=PropertiesService.getScriptProperties().getProperty('PUBLIC_PAGES_TOKEN');
  if (!token) return '배포 연결 설정이 필요합니다.';
  try {
    const result=UrlFetchApp.fetch('https://api.github.com/repos/JuHyeon-05/community/actions/workflows/public-pages.yml/dispatches',{
      method:'post',contentType:'application/json',headers:{Authorization:'Bearer '+token},
      payload:JSON.stringify({ref:'main'}),muteHttpExceptions:true
    });
    if(result.getResponseCode()>=300)return '배포 요청 실패 ('+result.getResponseCode()+')';
    return '공개 사이트 반영 요청을 보냈습니다.';
  } catch { return '배포 요청에 실패했습니다.'; }
}

function retryPublicPages() {
  authorized_();
  return requestPagesPublication_();
}
