import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { sourceFiles } from './helpers/source-files';

/**
 * API 라우트 권한 검사.
 *
 * 이 프로젝트에서 실제로 난 사고가 정확히 이 자리다 —
 * `POST /api/forbidden-words`에 `isAdminSession()`이 빠져 있었다. 핸들러마다
 * 따로 검사하는 구조라 하나만 빠뜨려도 드러나지 않는다. 그때 POST는 고쳤지만
 * `forbidden-words/[id]`의 PATCH·DELETE는 같은 상태로 남아 있었고, 이 테스트를
 * 쓰면서 발견했다(직원이 금지어를 끄거나 지울 수 있었다).
 *
 * 소스를 읽어 확인한다. 라우트를 실제로 띄우려면 세션·DB가 필요한데, 그렇게
 * 만든 테스트는 무거워서 잘 안 돌린다. 여기서 잡으려는 것은 "검사를 아예
 * 안 넣은 것"이고 그건 소스만 봐도 안다.
 */

const HANDLERS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] as const;

/** 인증·권한 검사로 인정하는 호출들 */
const AUTH_CALL = /getServerAuthSession|getSuperAdminFromRequest|requireAdminOrg|requireAdmin/;
const ADMIN_CALL = /isAdminSession|role !== 'ADMIN'|getSuperAdminFromRequest|requireAdminOrg|requireAdmin/;

/**
 * 인증 없이 열려도 되는 라우트.
 *
 * 각각 이유가 있어야 한다. 새로 추가할 때는 왜 열어야 하는지 함께 적을 것.
 */
const PUBLIC_ROUTES = new Map<string, string>([
  ['/branding', '기관 전용 로그인 화면이 로그인 전에 기관명·로고를 그린다'],
  ['/branding/logo', '위와 같은 이유. org는 UUID로만 받고 경로를 재확인한다'],
  ['/signup', '가입 자체가 비인증 행위'],
  ['/sso/[slug]/start', '기관 SSO 시작(0107) — 로그인 전이라 공개. 켜진 기관의 계정 서비스로 보낼 뿐 계정·세션을 만들지 않는다'],
  ['/sso/[slug]/link', '그룹웨어 링크 로그인(0141) — 로그인 전이라 공개. 그룹웨어가 기관 키로 암호화한 토큰(AES-GCM, AAD=기관 경로, 3분·한 번만)이 자격이고, 일반 직원만 들인다'],
  ['/sso/consent', '개인정보 제공 동의(0141) — 로그인 전이라 공개. 서명한 10분 대기 쿠키가 자격이고, 조건을 다시 확인한 뒤에만 계정을 만든다'],
  ['/sso/callback', '기관 SSO 돌아옴(0107) — 로그인 전이라 공개. 서명한 상태 쿠키·state·id_token 서명·nonce가 자격이고, 이 기관에 이미 등록된 직원만 들인다'],
  ['/sso/backchannel-logout', '기관 SSO back-channel 로그아웃(0114) — 계정 서비스가 서버끼리 보낸다. 그 기관 설정의 발급자·클라이언트 ID로 서명한 logout_token이 자격이고, 로그아웃 시각만 적는다(세션을 만들지 않음)'],
  ['/signup/invite-info', '초대 토큰으로 기관을 확인한다'],
  ['/register', '가입 자체가 비인증 행위'],
  ['/register/validate-token', '초대 토큰 검증'],
  ['/shared/[token]', '공개 공유 링크. 토큰이 곧 자격'],
  ['/ask/[slug]', '시민용 민원 상담 창(0136) — 시민이 로그인 없이 묻는다. 기관 전체 관리자가 켠 기관만, IP·기관 하루 횟수·기관 예산·개인정보 필터가 막고, 시민 전용 비서의 문서만 근거로 쓴다'],
  ['/staff', '직원 바로 묻기 링크(0143) — 그룹웨어 링크로 들어온 직원이 로그인 없이 묻는다. 머리글 열쇠(32바이트·DB엔 SHA-256만)·기관 접속 허용 IP·기관 전체 관리자가 켠 설정이 자격이고, 기관 하루 상한·예산·개인정보 필터가 막고, 관리자가 고른 공식 비서의 문서만 근거로 쓴다'],
  ['/staff/handoff', '직원 바로 묻기에서 근거를 못 찾은 질문을 담당자에게 남기기(0145) — 질문과 같은 열쇠·접속 허용 IP가 자격, 실제 답의 기록 번호 하나에 한 번·기관 하루 50건·쌓인 것 500건, 주민등록번호·카드번호 꼴은 받지 않는다'],
  ['/staff/documents/[id]/original', '직원 바로 묻기 근거 창의 원본 열기(0143) — 같은 열쇠가 자격, 고른 비서의 기관 공개 문서·기관 유형의 공통 문서만, 60초 서명 주소'],
  ['/staff/documents/[id]/text', '직원 바로 묻기 근거 창의 원문에서 보기(0143) — 같은 열쇠가 자격, 원본 열기와 같은 문서만'],
  ['/super/auth/login', '로그인 엔드포인트 자체. 여기서 인증을 요구하면 로그인이 불가능하다'],
  ['/super/auth/logout', '쿠키를 지우는 것뿐이라 인증 여부와 무관하다'],
  ['/super/auth/setup', '최초 슈퍼관리자 생성. SUPER_ADMIN_SETUP_KEY로 보호'],
  ['/system/maintenance', '점검 모드 상태 조회'],
  ['/password-reset', '비밀번호 찾기 요청(0096) — 로그인 전에 부른다. 계정이 있든 없든 같은 응답(등록 여부를 드러내지 않음), IP마다 1시간 10번·계정마다 3번, 링크는 그 계정의 등록된 메일로만 간다'],
  ['/password-reset/confirm', '메일 링크로 새 비밀번호 정하기(0096) — 로그인 전에 부른다. 링크 열쇠(32바이트 난수·DB에는 SHA-256만·30분·한 번)가 유일한 자격이고 쓸 수 있는 직원 계정만'],
  ['/noda/webhook', 'NODA가 읽기 결과를 알리는 곳. NODA_WEBHOOK_SECRET HMAC 서명·5분 시각 검사가 자격이고, 그 비서의 행만 바꾼다'],
  ['/work/worker', '업무 작업자 엔드포인트 — Vercel 예약 작업·Supabase pg_cron이 부른다. WORK_WORKER_SECRET Bearer 상수 시간 비교가 자격이고(없으면 503), 하는 일은 DB에 이미 있는 대기 실행을 lease로 가져가 처리하는 것뿐(요청값으로 대상을 고르지 않음)'],
  ['/cron/budget-alerts', 'Vercel 예약 작업이 부르는 곳(하루 한 번 기관 예산 알림 메일). CRON_SECRET Bearer 상수 시간 비교가 자격이고, 하는 일은 사용률을 보고 기관 관리자에게 기준마다 한 번 메일을 보내는 것뿐'],
  ['/apps/webhook', '입력형 앱 외부 연동 호출 — 외부 시스템이 부른다. 연동 토큰(Bearer, DB에는 SHA-256만)이 유일한 자격이고 차지 함수가 유효·60초 간격·하루 100번을 원자적으로 본다. 그 토큰을 만든 직원의 권한으로 앱을 한 번 실행하고 상태와 대화 id만 돌려준다(결과 글은 싣지 않음)'],
  ['/apps/webhook/batches/[id]', '비동기 연동 호출(0087)의 묶음 상태 묻기 — 외부 시스템이 부른다. 같은 연동 토큰(Bearer, DB에는 SHA-256만)이 유일한 자격이고 그 연동이 넣은 묶음(app_batches.webhook_id)만 보인다(아니면 404). 상태·대화 id·오류 안내·결과 보내기 상태만(결과 글·입력값 없음), 기관이 연동을 꺼 두면 403'],
  ['/cron/app-batches', '일괄 실행 전용 실행기(2026-11-26) — 기다리는 줄이 많을 때 5분 실행기가 받은 Bearer 그대로 몇 번 더 부른다. WORK_WORKER_SECRET 또는 CRON_SECRET Bearer 상수 시간 비교가 자격이고(둘 다 없으면 503), 하는 일은 DB에 이미 있는 차례가 된 일괄 실행 줄을 조건부로 차지해 만든 직원의 권한으로 돌리는 것뿐(lane은 살펴볼 순서만 돌림)'],
  ['/cron/app-schedules', '입력형 앱 예약 실행기 — Supabase pg_cron이 5분마다 부른다. WORK_WORKER_SECRET(pg_cron이 Vault로 싣는 업무 작업자 비밀값) 또는 CRON_SECRET Bearer 상수 시간 비교가 자격이고(둘 다 없으면 503), 하는 일은 DB에 이미 있는 차례가 된 예약을 조건부로 차지해 그 직원의 권한으로 실행하는 것뿐(요청값으로 대상을 고르지 않음)'],
  ['/v1/adoption-report', '기관 통계 읽기 API(0075) — 기관의 다른 시스템이 부른다. 기관 API 키(Bearer, DB에는 SHA-256만)가 유일한 자격이고 차지 함수가 유효·하루 상한을 원자적으로 본 뒤 기관 접속 허용 IP·키 범위·키를 만든 관리자가 아직 기관 전체 관리자인지를 다시 본다. 숫자만 돌려준다(직원·원문 없음)'],
  ['/v1/adoption-report/departments', '위와 같은 기관 통계 읽기 API(부서별 도입 현황) — 같은 확인(handleOrgApiCall)'],
  ['/v1/usage-summary', '위와 같은 기관 통계 읽기 API(비서별·부서별 이용통계, 직원별은 거절) — 같은 확인(handleOrgApiCall)'],
  ['/v1/feedback-summary', '위와 같은 기관 통계 읽기 API(답변 평가 요약, 0086) — 같은 확인(handleOrgApiCall)'],
  ['/v1/app-runs', '위와 같은 기관 통계 읽기 API(입력형 앱 실행 현황 — 단계 이름·상태만, 0086) — 같은 확인(handleOrgApiCall)'],
  ['/v1/budget', '위와 같은 기관 통계 읽기 API(기관·부서 예산 소진, 0086) — 같은 확인(handleOrgApiCall)'],
  ['/v1/documents', '위와 같은 기관 API(GET 문서함 목록 — 이름·읽기 상태·판·태그만, 본문·원본 없음, 나만의 비서 문서 제외, 0099; POST 올린 문서 등록, 0100) — 같은 확인(handleOrgApiCall, 범위 documents·documents_write)'],
  ['/v1/chat', '위와 같은 기관 API(비서에게 묻기, 0101) — 같은 확인(handleOrgApiCall, 범위 chat). 묻는 사람은 키를 만든 기관 전체 관리자, 대화 실행기가 비서 권한·한도·금지어를 다시 본다'],
  ['/v1/chat/attachments', '위와 같은 기관 API(묻기에 붙일 첨부 확인·읽기, 0105) — 같은 확인(handleOrgApiCall, 범위 chat). 첨부 주인은 키를 만든 기관 전체 관리자'],
  ['/v1/chat/attachments/upload-url', '위와 같은 기관 API(묻기에 붙일 첨부 올리기 주소, 0105) — 같은 확인(handleOrgApiCall, 범위 chat)'],
  ['/v1/documents/[id]', '위와 같은 기관 API(DELETE 문서 지우기, 0104) — 같은 확인(handleOrgApiCall, 범위 documents_delete). 지운 사람은 키를 만든 기관 전체 관리자, 공식·부서 비서의 문서만'],
  ['/v1/documents/upload-url', '위와 같은 기관 API(문서 올리기 주소, 0100) — 같은 확인(handleOrgApiCall, 범위 documents_write). 올린 사람은 키를 만든 기관 전체 관리자'],
  ['/cron/noda-events', 'Vercel 예약 작업이 부르는 곳(하루 한 번 놓친 NODA 웹훅 다시 받기). CRON_SECRET Bearer 상수 시간 비교가 자격이고, 하는 일은 NODA 일 장부를 웹훅과 같은 조건부 처리로 반영하는 것뿐'],
]);

/**
 * 인증은 필요하지만 관리자가 아니어도 되는 라우트.
 *
 * 직원이 자기 것을 보거나 쓰는 경로다.
 */
const EMPLOYEE_ROUTES = new Set([
  '/apps/favorites',
  '/apps/export',
  '/apps/history',
  '/agents',
  '/agents/[id]',
  '/agents/favorite',
  '/agents/[id]/history',
  '/agents/[id]/app-draft',
  '/agents/[id]/promote',
  '/agents/[id]/revert',
  '/agents/[id]/templates',
  '/agents/[id]/templates/[templateId]',
  '/agents/personal',
  '/agents/personal/[id]',
  '/agents/personal/[id]/request-approval',
  '/chat',
  '/connectors',
  '/conversations',
  '/conversations/[id]',
  '/conversations/[id]/share',
  '/documents',
  '/files/[id]',
  '/enhance-prompt',
  '/my/stats',
  '/notices',
  '/notices/[id]/read',
  '/super/impersonate/end',
  '/upload',
]);

interface Handler {
  route: string;
  method: string;
  body: string;
}

function collectHandlers(): Handler[] {
  const files = sourceFiles('src/app/api').filter((f) => f.endsWith('/route.ts'));

  const out: Handler[] = [];
  for (const file of files) {
    const src = readFileSync(file, 'utf8');
    const route = file.replace('src/app/api', '').replace('/route.ts', '') || '/';

    for (const method of HANDLERS) {
      const marker = `export async function ${method}`;
      const start = src.indexOf(marker);
      if (start === -1) continue;

      const rest = src.slice(start + marker.length);
      const next = rest.search(/\nexport (async )?function /);
      out.push({ route, method, body: next === -1 ? rest : rest.slice(0, next) });
    }
  }
  return out;
}

const handlers = collectHandlers();

describe('API 라우트 권한', () => {
  it('핸들러를 실제로 수집한다', () => {
    // 수집이 실패하면 아래 검사가 전부 공허하게 통과한다
    expect(handlers.length).toBeGreaterThan(100);
  });

  it('모든 핸들러가 인증을 확인하거나 공개 목록에 있다', () => {
    const violations = handlers
      .filter((h) => !AUTH_CALL.test(h.body) && !PUBLIC_ROUTES.has(h.route))
      .map((h) => `${h.method} ${h.route}`);

    expect(violations, '인증 검사가 없고 공개 목록에도 없음').toEqual([]);
  });

  it('공개 라우트는 이유가 적혀 있다', () => {
    for (const [route, reason] of PUBLIC_ROUTES) {
      expect(reason.length, `${route}의 공개 이유`).toBeGreaterThan(5);
    }
  });

  it('관리자 전용 경로의 모든 핸들러가 관리자를 확인한다', () => {
    // /admin, /super 아래는 전부 관리자 전용이다. 그 밖에도 관리 기능이
    // 있는 경로를 함께 본다 — 예전에 forbidden-words에서 사고가 났다.
    const ADMIN_PATH =
      /^\/(admin|super)|^\/(users|departments|forbidden-words|security-logs|stats|rag-test|templates)/;

    const violations = handlers
      .filter((h) => ADMIN_PATH.test(h.route))
      .filter((h) => !EMPLOYEE_ROUTES.has(h.route) && !PUBLIC_ROUTES.has(h.route))
      .filter((h) => !ADMIN_CALL.test(h.body))
      .map((h) => `${h.method} ${h.route}`);

    expect(violations, '관리자 경로인데 관리자 검사 없음').toEqual([]);
  });

  it('금지어 수정·삭제는 관리자만 할 수 있다', () => {
    // 실제로 빠져 있던 자리라 따로 고정한다. 금지어는 관리자가 정하는 보안
    // 통제이고, 직원이 끄거나 지울 수 있으면 통제가 무의미해진다.
    const targets = handlers.filter((h) => h.route === '/forbidden-words/[id]');
    expect(targets.length, 'forbidden-words/[id] 핸들러').toBeGreaterThan(0);

    for (const h of targets) {
      expect(ADMIN_CALL.test(h.body), `${h.method} /forbidden-words/[id]`).toBe(true);
    }
  });

  it('문서 삭제는 그 비서를 지울 수 있는 사람만', () => {
    // 문서는 되돌리기 대상이 아니다. 예전에는 관리자만 지울 수 있었고, 부서
    // 비서가 생기면서 '그 비서를 지울 수 있는 사람'으로 넓혔다 — 부서 비서는
    // 처음 만든 사람과 관리자다. 직원 누구나로 넓어지면 안 된다.
    const del = handlers.find((h) => h.route === '/documents' && h.method === 'DELETE');
    expect(del, 'DELETE /documents').toBeDefined();
    expect(del!.body).toContain('canDeleteAgent');
    expect(del!.body).not.toContain('canEditAgent');
  });
});
