# 운영 배포: 업무 앱 중심 첫 화면




## 2026-12-25(오후 2): 긴 답을 '보고서 보기'로

- 계기: 조달 카탈로그 분석 2차의 B3(앞서 미뤘던 것 — 사용자 지시).
- 커밋: `9bdf2f2`(→ `dpl_HxEvKjuT7CNWcCKkagPrBsts5xX9`)·`cd2e2d4`(고침 → 운영 `dpl_7dE9QMbWt8D1BUZA9rZ6Z3wUZETF`), 앞 배포 기록 `b72d275` 함께. 두 번 모두 Preview Ready → `main` 빨리 감기. 마이그레이션·서버 변경 없음.
- 내용: 제목이 셋 이상인 저장된 답·끝난 앱 결과 아래 '보고서 보기' → 화면을 덮는 창(왼쪽 목차·복사·닫기·Esc, 앱 실행 화면은 창 안에 한글 파일 내보내기).
- 확인(앱 안 브라우저, 운영 대화): 단추가 보이고 창이 열림, 목차 10줄이 그린 제목과 같은 차례, 목차를 누르면 그 자리로 이동, Esc로 닫히고 바깥 스크롤이 돌아옴, 닫기에 초점. 첫 배포에서 긴 계산식 줄(`pre`)이 본문을 옆으로 밀어 가로 스크롤이 생긴 것을 찾아 고친 뒤 다시 확인(가로 넘침 없음).
- 하지 않은 것: 전체 시험, 새 검토자 검토, 좁은 화면(목차 고르기 칸), 앱 실행 화면의 단추와 창 안 내보내기.
- 되돌릴 때: `dpl_CnNsDxgPhXQuLMnu2hzkWK3NaZs4`(808f9b6).


## 2026-12-25(오후): 긴 문서를 쓰기 전에 되묻기 · 운영 화면 확인

- 계기: 조달 카탈로그 분석 3차의 C4. 배포 전에 사용자가 운영에 로그인해 2단계 인증 배포 뒤 첫 로그인이 정상임을 확인.
- 커밋: `808f9b6`, 앞 배포 기록 `d74d739` 함께. Preview `workon-gumkvzk3w` Ready → `main` 빨리 감기 → 운영 `dpl_CnNsDxgPhXQuLMnu2hzkWK3NaZs4`. 마이그레이션 없음.
- 내용: 대화 화면(`/api/chat`)의 시스템 프롬프트에 되묻기 규칙 — 기본은 바로 쓰기, 긴 문서 요청이 주제 한 줄뿐일 때만 세 개까지·한 대화에 한 번. 입력형 앱·예약·연동·기관 API·직원 바로 묻기·시민 상담에는 붙지 않음.
- 확인: 실제 모델(Sonnet 4.6·Haiku 4.5) 열 가지 경우 20번 중 19번 뜻대로(문구를 두 번 고침), 대화 준비 관련 시험 39파일 431개. 새 검토자 검토는 받지 않음(지시문 한 덩어리와 연결 세 줄).
- 운영 화면 확인(앱 안 브라우저, 관리자 계정 — 보기만): 로그인 기록에 오늘 로그인 / '비밀번호·로그인 기록'의 2단계 인증 칸 / '기관 정보'의 대화 보관 기간(선택지 여섯·꺼짐) / 도입 현황의 '한글 파일' 단추·'직원 바로 묻기 답변' 줄(한글 파일 요청 200·12.7KB zip) / 사용자 관리 목록 / 대화 화면 '도구' 단추 펼침. 눈에 띈 것: 도입 현황이 'AI 대화 12건'인데 'AI를 쓴 직원 0명'(오늘 바꾼 것 아님, 원인 미확인).
- 하지 않은 것: 운영 대화에서 되묻기를 실제로 물어보기, 2단계 인증을 켜서 로그인하기, 보관 기간 켜기, 한글 파일을 단추로 내려받기.
- 되돌릴 때: `dpl_25pgNxgsd2ct1PU2qXbxTXadYgG3`(9361a88).


## 2026-12-25(낮): 2단계 인증 — 인증 앱 OTP(0148)

- 계기: 조달 카탈로그 분석 3차의 C6(사용자 결정 — 각자 켬·기관 강제 없음·SSO/링크 로그인은 묻지 않음·복구 코드 없음·운영자 로그인은 범위 밖).
- 커밋: `516f6d1`·`9361a88`, 앞 배포 기록 `79d2174` 함께. Preview `workon-hv22wy5va` Ready → 0148 운영 적용 → `main` 빨리 감기 → 운영 `dpl_25pgNxgsd2ct1PU2qXbxTXadYgG3`.
- 마이그레이션: 0148을 코드보다 먼저 적용 — 읽기 전용 확인: 칸 넷(`totp_secret` text·`totp_enabled_at` timestamptz·`totp_last_step`·`totp_try_ms` bigint, 모두 NULL 허용)·CHECK(켰으면 키)·켠 계정 0/7·공개 키 권한 없음.
- 내용: '비밀번호·로그인 기록' 화면의 2단계 인증 칸(등록·끄기 모두 지금 비밀번호 확인) / 로그인 두 길의 둘째 확인(숫자 없음은 실패 아님·틀리면 실패로 셈·확인은 계정마다 3초에 한 번·같은 숫자 두 번 안 받음) / 사용자 관리 '2단계 인증 풀기' / Auth 길의 실패 기록 지우기를 소속 확인 뒤로(모든 비밀번호 로그인).
- 확인: RFC 6238 시험 값, 실제 로그인 함수 두 길 12경우, 로그인 관련 시험 24파일 222개, 바꾼 파일 타입 검사, 새 검토자(보안) 1회 — 중요 지적 셋 반영. 배포 뒤 로그인 없이 `/api/my/otp` 401·등록 시작 401·관리자 풀기 403·`/login` 200.
- 하지 않은 것: 전체 시험, 실제 인증 앱으로 QR 찍기, 화면을 브라우저로 보기, **운영에서 비밀번호 로그인을 직접 해 보기**(계정이 없어 못 함 — 조건부 갱신 둘은 실제 PostgREST로 불러 보지 않음. 틀리면 2단계 인증을 켠 사람만 막힌다).
- 되돌릴 때: `dpl_guY5eg95WVQLSJUfPym2Yvp9uUso`(b92d638) — 칸은 남겨도 된다(되돌린 코드는 숫자를 묻지 않는다).


## 2026-12-25(오전): 대화 보관 기간(0147)

- 계기: 조달 카탈로그 분석 3차의 C3(사용자 결정 — 켠 뒤 7일 유예·고정한 대화도 지움·직원 목록 안내).
- 커밋: `30f9a6d`·`b92d638`, 앞 배포 기록 `4d3acb7` 함께. Preview `workon-qnvpe7wsf` Ready → 0147 운영 적용 → `main` 빨리 감기 → 운영 `dpl_guY5eg95WVQLSJUfPym2Yvp9uUso`.
- 마이그레이션: 0147을 코드보다 먼저 적용 — 읽기 전용 확인: 칸 둘(integer·timestamptz, NULL 허용)·CHECK(90·180·365·730·1095 + 켠 때)·색인 `conversations_updated_at_idx`·켠 기관 0/3. 대화를 가리키는 외래 키는 모두 CASCADE(메시지·만든 파일·첨부·답변 평가)나 SET NULL(예약·연동·일괄 실행)이고 대화 표에 트리거 없음.
- 내용: 관리자 '기관 정보'의 대화 보관 기간 칸 / 5분 실행기의 지우기(한 번 20개) / 직원 대화 목록 안내 / 질문을 보내면 이어지는 대화의 `updated_at`을 지금으로(보관 기간과 상관없이 모든 기관 — 목록의 최근에 쓴 순이 실제와 맞게 됨) / 정지·종료 기관은 건너뜀.
- 확인: 새 시험 17개·대화 준비를 쓰는 시험 등 40파일 426개·바꾼 파일 타입 검사·시험 DB의 CHECK, 새 검토자 1회(중요 지적 넷 반영). 배포 뒤 로그인 없이 설정 API 403·직원 안내 API 401.
- 하지 않은 것: 전체 시험, 실제 DB에서 지울 대화를 고르는 조회, 화면을 브라우저로 보기, 운영에서 켜 보기.
- 되돌릴 때: `dpl_6pSMeeSt6TLJE9JoK5NtJPEPKcg1`(6ba9a7e) — 칸은 남겨도 된다.


## 2026-12-25(아침): 월별 도입 현황을 한글 파일로 · 직원 바로 묻기 답변 수

- 계기: 조달 카탈로그 분석 3차의 C8(사용자 결정 — C5·C9는 미룸).
- 커밋: `26792ac`·`6ba9a7e`, 앞 배포 기록 `0f5604c` 함께. Preview `workon-76yctd7pv` Ready → `main` 빨리 감기 → 운영 `dpl_6pSMeeSt6TLJE9JoK5NtJPEPKcg1`. 마이그레이션 없음.
- 내용: 관리자 통계 '월별 도입 현황'의 '한글 파일' 단추(`?format=hwpx` — 숫자 표·읽는 법 표, 모델 없음) / 보고서 '사용' 묶음에 '직원 바로 묻기 답변' 줄 / 이어 물을 질문 호출의 사용 기록에 `kind: 'follow_up'`.
- 확인: 새 시험·바꾼 파일을 쓰는 시험 21파일 223개 통과, 바꾼 파일 타입 검사, 새 검토자 1회, 보기 파일을 한글 2018로 열기·고쳐 저장·PDF(2쪽). 배포 뒤 로그인 없이 두 주소 403·`/api/staff` 401·`/login`·`/staff` 200.
- 하지 않은 것: 전체 시험, 화면 단추를 브라우저로 누르기, 답변 수 조회를 실제 DB로 부르기, 표 폭을 마지막으로 넓힌 뒤의 한글 확인. 12-24~25 사이의 이어 물을 질문 기록은 표시가 없어 답변으로 세어진다(그 기간 직원 창을 쓴 기관이 있는지는 다시 확인하지 않음).
- 되돌릴 때: `dpl_U4YXyXBfkKC1hPP3qQncfHZFxfFL`(2354c0c).


## 2026-12-25(새벽 3): 로컬 폴더 읽기 시험 화면(버리는 화면)

- 계기: 조달 카탈로그 분석 3차의 C1(로컬 폴더 참조)을 웹으로 할 수 있는지 먼저 재기로 함(사용자 결정). 제품 기능이 아니다.
- 커밋: `2354c0c`, 앞 배포 기록 `a3c8424` 함께. Preview `workon-85zfvi7ev` Ready → `main` 빨리 감기 → 운영 `dpl_U4YXyXBfkKC1hPP3qQncfHZFxfFL`. 되돌릴 때는 `dpl_FnTRwK7TPnEAFniWeSwGmLTHm4Lu`. 마이그레이션·서버 변경 없음.
- 내용: `/my/local-folder-test`(메뉴 없음, 로그인한 사람만) — 폴더 고르기와 허용 기억, 한글·PDF·엑셀·워드·파워포인트·TXT·CSV를 브라우저에서 읽기, 개인정보가 든 파일 빼기, 확장자와 실제 꼴이 다른 파일 세기, 낱말로 관련 문단 고르기, 붙여 넣을 결과 글(파일 이름·내용 없음). 서버로 아무것도 보내지 않는다. PDF 읽개는 서버와 같은 pdf.js 1.10을 `public/lab/pdfjs/`에.
- 확인: 새 시험 12개·바꾼 파일 타입 검사·실제 HWPX 양식 3개로 글 꺼내기. 배포 뒤 로그인 없이 그 주소는 로그인으로 307, `/lab/pdfjs/pdf.js`·`pdf.worker.js` 200.
- 하지 않은 것: 브라우저에서 한 번도 돌려 보지 않음(폴더 고르기·PDF·엑셀·워드·파워포인트 읽기·HWP 5.0 실제 파일), 전체 시험.
- **시험이 끝나면 지운다**: `src/app/my/local-folder-test/`·`src/lib/local-folder-lab/`·`public/lab/`·`tests/batch-0476.test.ts`.

## 2026-12-25(새벽 2): '내 정보' 저장 복구 · 원래 버전 화면 다듬기

- 계기: 조달 카탈로그 분석의 2차 묶음(B1·B2·B4·B5 — B3 보고서 보기는 미룸, 사용자 결정). 검토 중 운영 결함을 찾음 — `PUT /api/my/profile`의 조건(`.eq('id')·.is('deleted_at')`)이 2026-12-12부터 줄 끝 주석 안에 있어 직위·연락처 저장이 늘 실패(503). 운영 읽기로 확인: 사용자 7명 모두 직위·연락처 빈 값(덮인 데이터 없음), authenticator에 safeupdate.
- 커밋: `1da5c7d`·`10e5890`, 앞 배포 기록 `3077391` 함께. Preview `workon-h2cit0cex` Ready → `main` 빨리 감기 → 운영 `dpl_FnTRwK7TPnEAFniWeSwGmLTHm4Lu`. 되돌릴 때는 `dpl_7FdrvxDaQbWakS8KMwcpC7Xuv7qQ`. 마이그레이션 없음.
- 내용: '내 정보' 저장 조건 복구 / 업무 홈 인사(이름·직위)·업무 비서 여섯 / 대화 입력창 '도구' 단추(문서 좁히기·적용 기준일·지난 파일·문구·지침을 접는 칸으로, 고른 것은 표시로 남김) / 첨부 칩 쪽 수 / 일괄 실행 진행 막대.
- 확인: 전체 시험 628파일 6,285개 통과(이 PC 메모리 부족으로 여러 조각으로 나눠 실행, 시험 DB 없이), 새 검토자 검토 1회, 전체 타입 검사는 Preview 빌드로. 배포 뒤 로그인 없이 `GET`·`PUT /api/my/profile` 401·`/api/staff` 401·`/login`·`/staff` 200.
- 하지 않은 것: 화면을 브라우저로 보지 않음(로컬 dev 서버도 메모리 부족으로 띄우지 못함 — 도구 칸 배치·팝오버 위치·좁은 화면), **운영에서 '내 정보'를 실제로 저장해 보지 않음**(로그인 필요).

## 2026-12-25(새벽): 직원 바로 묻기 하루 질문 상한의 최댓값

- 계기: 규정 비서 요금이 기관 정액 + 하루 질문 상한(50명 이하 100회·51~150명 200회·151~300명 400회)인데, 기관 관리자가 하루 상한을 스스로 20,000까지 올릴 수 있었다.
- 커밋: `16129b2`·`8da77a5`(feat·검토 수정), 앞 배포 기록 `dda10f5` 함께. Preview `workon-j3wy8otd9` Ready → `main` 빨리 감기 → 운영 `dpl_7FdrvxDaQbWakS8KMwcpC7Xuv7qQ`. 되돌릴 때는 `dpl_2fnRCEVoWteWwQpTKtk6mNQ96W6a`(0146 칸은 남겨도 옛 코드가 읽지 않아 해가 없다).
- 마이그레이션: 0146(`organizations.staff_ask_cap_max`)을 코드보다 먼저 운영 적용 — 읽기 전용 확인: integer·NULL 허용·CHECK 1~20,000·세 기관 모두 빈 값·RLS 켜짐·공개 키 권한 없음.
- 확인: 전체 시험 626파일 6,581개 중 1개 실패(옛 단언 — 고친 뒤 그 파일 통과, 전체는 다시 돌리지 않음), 새 검토자 검토 1회(Critical 없음, Important 둘 수정), 시험 DB로 CHECK. 배포 뒤 로그인 없이 `/api/staff` 401·`/api/admin/staff-ask` 403·운영자 기관 고치기 PATCH 401·`/staff`·`/login` 200, 함수 icn1.
- 하지 않은 것: 운영 화면을 브라우저로 보지 않음(운영자 칸·관리자 화면 안내), **기관마다 최댓값을 아직 넣지 않음**(넣기 전에는 예전처럼 제한 없음), 시민 상담 창 상한에는 걸지 않음.

## 2026-12-24(밤): 개인정보 올리기 차단·이어 물을 질문·근거 나란히 보기·직원이 남긴 질문

- 커밋: `9b0af0c` 뒤 18개, `01424c5`까지. 배포 `dpl_2fnRCEVoWteWwQpTKtk6mNQ96W6a`(Preview `workon-exo57x48l` Ready 뒤 `main` 빨리 감기). 되돌릴 때는 `dpl_GeLUCb6CiZuEXUFuoS4uoq8hxBir`.
- 마이그레이션: 0145(`staff_ask_handoffs`·`staff_ask_handoff_add`)를 코드보다 먼저 운영 적용 — 읽기 전용 확인: RLS 켜짐·정책 0·공개 키 표/함수 권한 없음·서비스 키만·행 0.
- 내용: ① 올리는 파일의 개인정보 검사(문서 올리기·기관 API·대화 첨부·자료함) ② 답 뒤 이어 물을 질문(직원 창 자동·대화 화면 단추) ③ 넓은 화면에서 근거를 원본과 나란히 ④ 직원 창에서 답이 문서를 인용하지 못했을 때 담당자에게 질문 남기기 + 관리자 목록.
- 확인: 전체 시험 통과(이 PC 메모리 부족으로 작업자 둘), 전체 타입 검사는 Preview 빌드로, 0145 함수는 시험 DB로. 배포 뒤 로그인·열쇠 없이 `POST /api/staff/handoff` 401·`GET /api/admin/staff-ask/handoffs` 403·`POST /api/messages/{id}/follow-ups` 401·`GET /api/documents/{id}/original?as=json` 401, `/login` 200.
- 하지 않은 것: 운영 화면을 브라우저로 눌러 보지 않음(붙는 근거 창의 배치, PDF 탭이 프레임에 뜨는지, 남기기 칸, 관리자 목록, 개인정보 검사 못 함 표시). 이어 물을 질문의 품질·비용은 실제 모델로 보지 않음. 이제 개인정보 꼴이 든 파일은 올리기·첨부가 막힌다.

## 2026-12-19(오전): 읽힌 문서가 없을 때 직원 창·시민 상담 창

- 계기: 규정 파일을 올리기 전의 협회처럼 비서에 읽힌 문서가 없으면 문서 찾기가 NODA도 부르지 않고 근거 안내도 붙이지 않아, 로그인 없는 창이 참고 자료 없이 모델을 불러 일반 지식으로 쓴 답이 규정 답처럼 나갈 수 있었다.
- 코드: `92bcee8`·`9b0af0c`(fix·docs) — `prepareLikeChat`이 `searched`(찾을 곳이 있었는가)를 싣고, 거짓이면 직원 창은 `STAFF_ASK_MESSAGES.noDocuments`, 시민 상담 창은 `PUBLIC_ASK_MESSAGES.noDocuments`(연락처와 함께)로 답하고 `no_source`로 기록(토큰 없음). 문서가 있는데 근거를 못 찾은 것·로그인한 대화는 그대로. 규정 비서 전용 기관 관리자 '직원 바로 묻기' 2번 칸 제목 '직원 창에 나오는 비서'. `tests/batch-0464`. 마이그레이션 없음.
- 배포 전: 적용할 마이그레이션 없음, `db:drift` 어긋남 없음, tsc 0, 전체 시험 617파일 6,431개 통과.
- Preview `dpl_7jcnqYYWEmFu7j3taGeswiL1imzk` Ready → `main` fast-forward(앞 배포 기록 커밋 `e6eaad5` 함께) → 운영 `dpl_GeLUCb6CiZuEXUFuoS4uoq8hxBir` Ready.
- 배포 뒤: 로그인 없는 API 401·관리자 직원 바로 묻기 403·`/staff` 200(`no-referrer`)·`/api/staff` 401, 실행기 심장 박동 정상·pg_net 36번 200·critical/error 없음·마지막 마이그레이션 0144. 운영 직원 창에서 질문해 보지는 않음.

## 2026-12-17(오후): 직원 창 비서 고르기·로그인 뒤 이동·공용 로그인 로고

- 계기: 사용자 지적 셋 — 직원 창의 비서 고르기가 머리 오른쪽 끝에 작게 있어 잘 안 보임, 규정 비서 전용 기관 관리자로 로그인하면 옛 직원 화면이 먼저 나옴, 로그인 전 `/login`에 협회 로고가 나옴.
- 코드: `0ca8915`·`a57cad8`(fix·docs) — 직원 창은 첫 화면 가운데 비서 카드(이름·설명)와 입력창 위 '묻는 비서' 단추(비서가 하나면 없음), 로그인 뒤 `window.location.assign`(예전 `router.push`는 탭에 남은 '/' 사본을 써 미들웨어를 거치지 않을 수 있었다), 공용 `/login`은 `DEFAULT_BRANDING`(브라우저에 남은 로그인의 기관 로고 — 협회 코드가 박힌 것은 아님, 깨끗한 브라우저는 원래 기본 로고). `tests/batch-0463`. 마이그레이션 없음.
- 배포 전: 적용할 마이그레이션 없음, `db:drift` 어긋남 없음, tsc 0, 전체 시험 616파일 6,425개 통과.
- Preview `dpl_AFFWbi64L8dgq7zRGvEUki7pM1Sb` Ready → `main` fast-forward(앞 배포 기록 커밋 `abe39a0` 함께) → 운영 `dpl_58ZThRGhPHoL4B52fa6xkoAnsCLm` Ready.
- 배포 뒤: 로그인 없는 API 401·관리자 직원 바로 묻기 403·`/staff` 200(`no-referrer`)·`/api/staff` 401, 실행기 심장 박동 정상·pg_net 36번 200·critical/error 없음·마지막 마이그레이션 0144. 직원 창 새 모습은 로컬에서 가짜 응답으로 그려 확인(카드·단추 전환), 로그인 흐름은 실제 계정으로 해 보지 않음.

## 2026-12-17(낮): 규정 비서 전용 기관의 직원 바로 묻기 단순화

- 계기: 사용자 결정 — 관리자만 로그인하는 기관에서 '비서 관리의 노출'과 '직원 바로 묻기의 비서 체크'를 두 곳에서 정하지 않게, 켜기·사유 단계도 줄임.
- 코드: `28a7251`·`91b086d`(feat·docs) — '규정 비서 전용'(0144) 기관만: 직원 창 비서 = 비서 관리에서 '참고 문서 찾기'가 켜지고 '노출 중'인 공식 비서 전부(`pickAutoStaffAgents`, 표시 순서 10개, 질문마다 다시 읽음), 링크를 만들면 바로 켜짐(쓸 비서가 없으면 링크만), 켤 때 사유 없음(`REGULATION_ONLY_ENABLE_REASON`), 관리자 화면은 체크·사유 칸 대신 자동 목록. 다른 기관은 그대로. `tests/batch-0462`. 마이그레이션 없음.
- 배포 전: 적용할 마이그레이션 없음, `db:drift` 어긋남 없음, tsc 0, 전체 시험 615파일 6,419개 통과.
- Preview `dpl_4eaDp8qibQEA86iQkprMdiNxXL9T` Ready → `main` fast-forward(앞 배포 기록 커밋 `ff930a4` 함께) → 운영 `dpl_6GEzvQg13vfjZAnK3fwM48fiSxhc` Ready.
- 배포 뒤: 로그인 없는 API 401·관리자 직원 바로 묻기·링크 403·`/staff` 200(`no-referrer`)·`/api/staff` 401, 실행기 심장 박동 정상·pg_net 36번 200·critical/error 없음·마지막 마이그레이션 0144. 협회는 직원 창 켜짐(12-16 밤 사용자가 저장), 자동 비서 둘(기관 규정 안내·업무 분장 안내) 모두 읽힌 규정 파일 0개. 관리자 화면은 브라우저로 눌러 보지 않음.

## 2026-12-16(밤): 직원 바로 묻기 저장 — 직원 창을 켤 수 없던 것

- 계기: 사용자가 협회 관리자로 '직원 창 열기'를 체크하고 사유를 적어 저장하자 '직원 바로 묻기 설정을 저장하지 못했습니다'. 운영 읽기로 보니 협회 설정은 링크(열쇠)는 있고 꺼짐.
- 원인: 설정 저장은 열쇠 칸을 쓰지 않는데(다른 탭의 새 링크를 되돌리지 않게) 쓰기가 upsert(INSERT … ON CONFLICT)라, Postgres가 기존 행과 합치기 전에 제안 행(켜짐·열쇠 없음)을 CHECK `staff_ask_settings_enabled_pair`로 거절(23514). 0143 배포부터 어느 기관도 켤 수 없었다. 가짜 저장소 시험은 행을 합쳐 못 봤다.
- 코드: `d036da2`·`5634cef`(fix·docs) — `writeStaffSettings`(열쇠 없는 쓰기는 UPDATE, 바꾼 행이 없을 때만 넣기), `tests/batch-0461`(가짜 클라이언트 + 실제 시험 DB: 예전 길 23514·새 길 켜짐·열쇠 유지). 마이그레이션 없음.
- 배포 전: 적용할 마이그레이션 없음, `db:drift` 어긋남 없음, tsc 0, 전체 시험 614파일 6,405개 통과.
- Preview `dpl_7dshg7vjnPEbQk8EAjjiniaXy1JL` Ready → `main` fast-forward(앞 배포 기록 커밋 `b960a51` 함께) → 운영 `dpl_38CJPNw9gBqSnp8V13ZRKEJ7dnZQ` Ready.
- 배포 뒤: 로그인 없는 API 401·관리자 직원 바로 묻기 GET/PUT 403·`/staff` 200(`no-referrer`)·`/api/staff` 401, 실행기 심장 박동 정상·pg_net 36번 200·critical/error 없음·마지막 마이그레이션 0144. 운영 화면에서 저장해 보지는 않음(사용자가 다시 저장해 확인). 협회 '기관 규정 안내 비서'에 올린 규정 파일은 아직 0개.

## 2026-12-16(낮): 기관↔부서 내장 조회 — 12-11부터 깨져 있던 것

- 계기: 사용자가 슈퍼관리자 기관 상세를 열자 '기관 정보를 지금 불러오지 못했습니다'. 운영 읽기로 조회를 돌려 보니 PGRST201('more than one relationship') — 0141이 `organizations.sso_provision_department_id → departments`를 더해 두 표 사이 관계가 둘이 된 뒤, 이름 없는 내장 조회 여섯 곳이 모두 거절되고 있었다(2026-12-11 `dpl_2Gk9Ekd2…`부터).
- 깨져 있던 것: 슈퍼관리자 기관 상세, 인원 상한 확인(`user-seats` — 관리자 직원 등록·CSV 일괄 등록·초대 가입이 503 `SEAT_UNKNOWN`), 초대 가입의 기관 상태(`signup-org`), 대화 공개 링크 만들기·열기(`share-switch`), 장기 미접속 잠금 확인(켠 기관 없음 — 열림), 관리자 초대 메일의 기관명.
- 코드: `513add3`·`74f9b22`(fix·docs) — 여섯 곳에 `!departments_organization_id_fkey`(운영 읽기로 고친 조회 모두 성공·응답 꼴 같음), `tests/batch-0460`(소스 검사 — 하나를 되돌리면 실패하는 것 확인), CLAUDE.md 코딩 규칙. 마이그레이션 없음.
- 배포 전: 적용할 마이그레이션 없음, `db:drift` 어긋남 없음, tsc 0, 전체 시험 613파일 6,400개 통과.
- Preview `dpl_Dv1r1FPFZ8Nky5KwEkw3gHi95tp2` Ready → `main` fast-forward(앞 배포 기록 커밋 `60974f5` 함께) → 운영 `dpl_AP32mCBA6FmkBiFb1hQx8LaSTxyu` Ready.
- 운영 점검: 대화 POST 401·비서 401·`/my/profile` 307·`/login`·`/ask/x`·점검 모드 200, `/staff` 200(`Referrer-Policy: no-referrer`)·`/api/staff` 401·`/api/admin/staff-ask` 403·슈퍼관리자 기관 상세(쿠키 없이) 401, 실행기 심장 박동·pg_net 36×200·최근 30분 critical/error 없음·마이그레이션 최대 0144.

## 2026-12-16(오전): 규정 비서 전용 스위치(0144)·공개 규정 가져오기

- 계기: 협회 관리자로 로그인하니 기관판 전체 화면(업무 홈·앱 55개·관리자 메뉴 15개)이 그대로 보였다 — 직원은 링크로만 쓰고 관리자는 규정 파일·링크만 다루는 기관인데. 그리고 공기업·지방공기업 규정을 공개 자료(법제처·ALIO·클린아이)에서 가져올 수 있는지 사용자 질문.
- 코드: `9b4c54b`·`0055c19`(feat·docs) — `organizations.regulation_only`(0144, 기본 꺼짐)를 슈퍼관리자 기관 상세 '개요'에서 켜고 끔. 켜면 미들웨어(접속 허용 IP 판정 뒤, 부서마다 30초)가 관리자의 직원 화면·`/admin`을 `/admin/staff-ask`로, 직원 계정을 `/link-only`로 보내고 관리자 메뉴는 다섯·로그아웃. 공개 규정 가져오기 `GET`·`POST /api/admin/public-rules`·관리자 '문서' 화면 칸 — 이 PC에서 실제 법제처로 확인(공공기관 351곳·지방공사·공단 57곳, 조문 .txt가 NODA 근거 칩 `여비규정 · 제5조 여비의 정산`으로, 별표 HWP 받음, '(폐지)' 규정 뺌). `tests/batch-0458`·`0459`.
- 배포 전: 0144 운영 적용, `db:drift` 어긋남 없음, tsc 0, 전체 시험 612파일 6,397개(1개는 시험 DB 교착 — 따로 다시 돌려 통과).
- Preview `dpl_ADcaV3i4AfBKvusdbN996V5JeZvM` Ready → `main` fast-forward(앞 배포 기록 커밋 `f34c209` 함께) → 운영 `dpl_J4iY6P32qqAPv6YQT3M5DL6qwPe8` Ready.
- 운영 점검: 대화 POST 401·비서 401·`/my/profile` 307·`/login`·`/ask/x`·점검 모드 200, `/staff` 200(`Referrer-Policy: no-referrer`)·`/api/staff` 401·`/api/admin/staff-ask` 403·`/api/admin/public-rules` 403·`/link-only` 200, 실행기 심장 박동·pg_net 36×200·최근 30분 critical/error 없음·마이그레이션 최대 0144.
- 남은 것: 협회에 스위치 켜기(슈퍼관리자 화면)와 협회 관리자 계정으로 화면 확인. 운영 가져오기는 법제처 고정 IP 등록 뒤.

## 2026-12-16(새벽): 규정 비서 점검 묶음 — 근거 칩·부서 제한 문서·여러 파일 올리기

- 계기: 규정 비서 점검(가짜 협회 규정 넷·한글 HWP 규정 셋을 실제 NODA·Sonnet 4.6으로 — 시험 보관함만 쓰고 지움)과 관리자·직원 화면을 로컬에서 가짜 응답으로 그려 본 것, 그리고 배포 전 미커밋 변경 전체 검토에서 찾음.
- 코드: `6b60ec3`·`68fe1e1`(fix·docs) — 직원 창 근거 칩은 답이 인용한 문서만·규정 이름 두 번/본문을 삼킨 긴 경로/'청크 N' 정리, 답 마크다운 서식 한 곳(`ANSWER_MARKDOWN_COMPONENTS`)·한글 굵게, 닫힌 근거 창 그림자, **부서 제한 문서를 그 부서 밖 사람·직원 바로 묻기·시민 상담의 근거에서 뺌**(문서 찾기 `hiddenDocumentIds` — 읽는 중·실패 상태 문서의 글도 프롬프트에서 뺌, 표 계산 데이터 파일·앱 데이터 표 조회 `withoutHiddenRows`), 관리자 '직원 바로 묻기' 경고 세분·최근 30일 결과 수, 문서 목록 '읽음', 비서당 문서 지금 판 300개(지난 판 세지 않음)·대화 문서 찾기 쪽마다 끝까지, 문서 관리·비서 편집 창 여러 파일 한 번에(50개) 차례로. `tests/batch-0452~0457`. 마이그레이션 없음.
- 배포 전: 적용할 마이그레이션 없음, `db:drift` 어긋남 없음, tsc 0, 전체 시험 610파일 6,366개 통과(시험 DB 포함).
- Preview `dpl_H9wngVe4BzPdL81enYhqVrvuPaZC` Ready → `main` fast-forward(앞 배포 기록 커밋 `d5daa78` 함께) → 운영 `dpl_64qp21XVSb6MK8ipYYysGHwTpwmD` Ready.
- 운영 점검: 대화 POST 401·비서 401·`/my/profile` 307·`/login`·`/ask/x`·점검 모드 200, `/staff` 200(`Referrer-Policy: no-referrer`)·`/api/staff` 401·`/api/admin/staff-ask` 403, 실행기 심장 박동·pg_net 36×200·최근 30분 critical/error 없음·마이그레이션 최대 0143. 운영 읽기 점검: 세 기관 모두 '기관 규정 안내 비서'가 직원 창에 고를 수 있는 상태, 규정 파일 0개·직원 창 설정 없음.

## 2026-12-15(밤): 직원 바로 묻기 — 비서별 규정 파일 수

- 계기: 운영 세 기관 모두 '기관 규정 안내 비서'에 읽힌 규정 파일이 0개 — 그대로 직원 창을 켜면 모든 질문이 '문서에서 찾지 못했습니다'로 끝나는데 관리자는 까닭을 알 수 없었다.
- 코드: `49ebbde`까지 2개 커밋(feat·docs) — 관리자 '직원 바로 묻기'의 비서마다 지금 판 규정 파일 수(읽힘·읽는 중·못 읽음 — 지난 판·지우는 중 제외, `pagedRows`로 끝까지), 고른 비서에 읽힌 파일이 없으면 경고, 못 세면 '확인 못 함'. `tests/batch-0451`. 마이그레이션 없음.
- 배포 전: 적용할 마이그레이션 없음, `db:drift` 어긋남 없음, tsc 0, 전체 시험 604파일 6,320개 통과(시험 DB 포함 — 처음 돌린 전체 시험에서 `.limit(20000)`을 `paged-select` 시험이 잡아 고침).
- Preview `dpl_GuzTmP43jvcQxr2gaERkRJZMR3WE` Ready → `main` fast-forward(앞 배포 기록 커밋 `7f921d2` 함께) → 운영 `dpl_Fnt3ips2smX8bb2Rw5rSx3sa9WiJ` Ready.
- 운영 점검: 대화 POST 401·비서 401·`/my/profile` 307·`/login`·`/ask/x`·점검 모드 200, `/staff` 200(`Referrer-Policy: no-referrer`)·`/api/staff` 401·`/api/admin/staff-ask` 403, 실행기 심장 박동·pg_net 36×200·최근 30분 critical/error 없음·마이그레이션 최대 0143.

## 2026-12-15(저녁): 직원 바로 묻기 첫 사용 다듬기

- 계기: 직원 창을 로컬 개발 서버에서 가짜 응답으로 처음 그려 봄(답·`[n]`·근거 칩·근거 창·원문에서 보기 표시·열쇠 머리글·브라우저 저장 — 문제 없음), 그 과정과 마지막 검토의 남은 둘에서 찾음.
- 코드: `3402114`·`7505d64`(fix·docs) — 관리자 '링크 만들기'가 화면을 다시 읽어 저장하지 않은 비서·상한·사유를 지우던 것, 비서 없이 켜면 '기관 규정 안내 비서'로 켠 것을 저장 알림에(`restoredAgents`), 근거 창 '원문에서 보기'에서 Esc가 근거 창까지 닫던 것(대화 화면도). 마이그레이션 없음.
- 배포 전: 적용할 마이그레이션 없음, `db:drift` 어긋남 없음, tsc 0, 전체 시험 603파일 6,315개 통과(시험 DB 포함 — 이 PC 메모리가 모자라 작업자 둘로).
- Preview `dpl_22ePkwCXpA55sqFNXzrjn6ymqD2p` Ready → `main` fast-forward(앞 배포 기록 커밋 `afba81d` 함께) → 운영 `dpl_2rbuw2p3nBz1AXGy9iAYFwdUYCma` Ready.
- 운영 점검: 대화 POST 401·비서 401·`/my/profile` 307·`/login`·`/ask/x`·점검 모드 200, `/staff` 200(`Referrer-Policy: no-referrer`)·`/api/staff` 401·`/api/admin/staff-ask` 403, 실행기 심장 박동·pg_net 36×200·최근 30분 critical/error 없음·마이그레이션 최대 0143.

## 2026-12-15(오후): 직원 바로 묻기 링크 — 0143

- 계기: 첫 도입 기관 한국식품산업협회 — 직원은 그룹웨어 링크로 로그인 없이 내부 규정 확인만, 관리자는 지금처럼 로그인해 규정 파일·비서 관리(SSO는 하지 않기로). 설계 `docs/superpowers/specs/2026-12-15-staff-ask-link-design.md`, 안내 [직원 바로 묻기](STAFF_ASK.md).
- 코드: `3f5c314`·`5260585`(feat·docs) — `/staff#k=열쇠`(로그인 없음, 열쇠는 머리글로만), 관리자 '직원 바로 묻기'(`/admin/staff-ask` — 링크 만들기·비서 고르기·켜기·하루 상한), 근거 보기는 대화 화면과 같게(`[n]`·근거 창·원본 열기·원문에서 보기), 대화는 그 PC 브라우저에만. `tests/batch-0446~0450`. 마지막 검토에서 넷 고침(고를 수 없게 된 비서가 끄기 저장까지 막던 것·답 받는 중 지운 대화가 되살아나던 것·허용 IP가 있는데 주소를 모를 때 열리던 것·설정 저장이 새 링크를 되돌릴 수 있던 것).
- 배포 전: 0143 운영 적용(코드보다 먼저), `db:drift` 어긋남 없음, tsc 0, 전체 시험 603파일 6,311개 통과(시험 DB 포함).
- Preview `dpl_59D29K3g8D6mxBBoq735nTNpfw2d` Ready → `main` fast-forward(앞 배포 기록 커밋 `5e896a7` 함께) → 운영 `dpl_82nWq9cKhJV9nByMRR3as8a15Ffa` Ready.
- 운영 점검: 대화 POST 401·비서 401·`/my/profile` 307·`/login`·`/ask/x`·점검 모드 200, `/staff` 200(`Referrer-Policy: no-referrer`)·`/api/staff` 열쇠 없음/모르는 열쇠 401·`/api/admin/staff-ask` 로그인 없음 403, 실행기 심장 박동·pg_net 36×200·최근 30분 critical/error 없음·마이그레이션 최대 0143.
- 운영 데이터(읽기만): 세 기관 모두 '기관 규정 안내 비서'가 깔려 있음(켜짐·노출·기관 공개·문서 찾기) — 읽힌 문서 0, 접속 허용 IP 없음. **아직 링크를 만들거나 켠 기관은 없음** — 협회 관리자가 규정 파일을 올리고 링크를 만들어 켜야 한다.
- 실제 답 화면(근거 창·원본 열기)은 운영에서 아직 그려 보지 않음(링크를 켠 기관이 없어서).

## 2026-12-15(오전): 서버를 멈추게 하던 길들 — 압축 폭탄·깨진 파일·느린 정규식·시간 제한 외 — 마이그레이션 없음

- 계기: 장부의 남은 확인(A24 주입 평가·A25 악성 파일·A30 업무 끈 기관)을 실제로 해 보고, 그 김에 같은 꼴을 코드 전체에서 훑음.
- 코드: `8116ee8`·`be3e26c`·`8901635`(fix·docs·fix) — 압축 폭탄(zip·HWP 5.0·PDF 필터 사슬, 170KB 워드가 2GB 힙을 다 써 프로세스가 죽던 것), 깨진 PDF·워드가 남기던 처리되지 않은 거부(pdf.js·mammoth를 `scripts/patch-deps.mjs`가 `postinstall`·`prebuild`에 고침 — 빌드 로그에 `[patch-deps]` 다섯 줄 확인), 긴 공백 정규식(대화 입력 필터 53초 → 1ms), 시간 제한(메일 10초·Supabase DB/인증 30초·저장소 120초·미들웨어 5초), 시민 상담 창을 닫아도 사용 기록이 남게, 대화 문서 근거 속 지시 따르지 않기, 첨부 읽기 고침(엑셀 수식 0·PDF 숫자 붙음·HWPX/워드 표·UTF-16·스캔 표), 긴 빈 표 양식, 감사·이용통계 CSV 파일 이름 날짜. `tests/batch-0434~0445`.
- 배포 전: 적용할 마이그레이션 없음(0142), `db:drift` 어긋남 없음, tsc 0, 전체 시험 6,026개 통과(시험 DB 없이).
- 첫 Preview `dpl_9LF3EFtHaEb14TLB3vyCrgDJTCzE`(`be3e26c`)는 설치 단계에서 실패 — `.vercelignore`가 `scripts` 폴더를 통째로 빼 `postinstall`이 `scripts/patch-deps.mjs`를 못 찾음. `scripts/*` + `!scripts/patch-deps.mjs`로 고치고 시험이 막게 함(`8901635`).
- Preview `dpl_2eyymSjTR4k5kBDEh5iidXQMPcZC` Ready → `main` fast-forward(앞 배포 기록 커밋 `ee91e2a` 함께) → 운영 `dpl_3B7ydYATJ1u2PwHqaKmLdGKSHTYb` Ready.
- 배포 뒤(로그인 없이): `/api/chat` POST·`/api/agents` 401, `/my/profile` 307, `/login`·`/ask/x`·점검 상태 200(미들웨어 새 DB 읽기 길로 0.5~1초), heartbeat 정상·pg_net 200×36·최근 30분 critical/error 없음·최대 마이그레이션 0142. 운영에서 폭탄·깨진 파일을 올려 보지는 않음.

## 2026-12-14(오후): critical 알림 메일 고리·1쪽 요약 — 마이그레이션 없음

- 계기: 운영 기록 점검에서 14일 critical 90건이 모두 메일 설정 실패였다 — 보내는 도메인이 인증되지 않은 동안 critical 알림 메일이 실패하면 그 실패가 critical로 남고 한 시간 뒤 또 알림을 불렀다. 같은 날 HWPX 산출물을 처음으로 한글(2018, Hancom 10.0)에서 열어 1쪽 요약이 2쪽인 것을 찾음.
- 코드: `7977353`·`c427cd3`(fix·docs) — 알림이 셀 critical에서 메일 설정 실패(`MAIL_CONFIG_FAILURE_MESSAGE`)를 뺌(대시보드 띠에는 그대로), 요약 고르기가 접히는 줄 수를 어림해(`summaryRenderedLines`, 44자·24줄) 칸마다 4 → 1줄로 줄임. `tests/batch-0433.test.ts`·`batch-0392.test.ts`. 시험이 만드는 엑셀 93개·HWPX 68개를 엑셀 16.0·한글로 열어 모두 정상(고칠 것 없음).
- 배포 전: 적용할 마이그레이션 없음(0142), `db:drift` 어긋남 없음, tsc 0, 전체 시험 5,952개 통과(시험 DB 없이).
- Preview `dpl_8Wbgujyj1yz2PTF4dDs92kDCBN4c` Ready → `main` fast-forward(앞 배포 기록 커밋 `5622f96` 함께) → 운영 `dpl_EtXEJBFEFjhQuEecYrvP1PYL3i2D` Ready.
- 배포 뒤(로그인 없이): `/api/chat` POST·`/api/agents` 401, `/my/profile` 307, `/login`·`/ask/x`·점검 상태 200, heartbeat 정상·pg_net 200×36·최근 30분 critical/error 없음·최대 마이그레이션 0142. 운영 메일은 여전히 실패(보내는 도메인 미인증 — 사용자 몫), 이제 알림 고리는 돌지 않는다.

## 2026-12-14(오전 2): 기관 SSO를 NAVER WORKS에 잇기 — 마이그레이션 없음

- 계기: 첫 도입 기관(한국식품산업협회)의 그룹웨어(유와이즈원 wiseOne)가 NAVER WORKS와 연동돼 있다는 사용자 정보. NAVER WORKS는 표준 OIDC지만 발견 문서가 테넌트 경로(`https://auth.worksmobile.com/{tenantId}/.well-known/…`, 뿌리는 404)에 있고 그 안의 issuer·id_token `iss`는 `https://auth.worksmobile.com`이라 우리 기관 SSO(0107)가 어느 값을 넣어도 연결되지 않았다.
- 코드: `f679e4b`·`cacfb07`(feat·docs) — 문서 issuer가 같거나 같은 https 출처의 바로 위 경로면 받고 id_token `iss`는 그 값과(`acceptedTokenIssuer`·`Discovery.token_issuer`, 다른 테넌트는 `aud`·허용 도메인이 막음), NAVER WORKS 함께 로그아웃 켜기 400(`id_token_hint` 필수 — 우리는 id_token을 저장하지 않음), 설정 화면 주소 안내. 실제 NAVER WORKS 발견 문서를 `discover()`로 읽어 확인. `tests/batch-0432.test.ts`.
- 배포 전: 적용할 마이그레이션 없음(0142), `db:drift` 어긋남 없음, tsc 0, 전체 시험 5,948개 통과(시험 DB 없이).
- Preview `dpl_EZHp8epzB9TMEdmKoNDcNAaP7jvt` Ready → `main` fast-forward(앞 배포 기록 커밋 `4091c14` 함께) → 운영 `dpl_7Mdn1qS5Q3xYCEura2AAZoTYjyRB` Ready.
- 배포 뒤(로그인 없이): `/api/chat` POST·`/api/agents` 401, `/my/profile` 307, `/login`·`/ask/x`·점검 상태 200, heartbeat 정상·pg_net 200×36·최대 마이그레이션 0142. critical 1건은 알려진 메일 실패(보내는 도메인 미인증 — 사용자 몫). 실제 NAVER WORKS 계정으로 로그인해 보지는 않음 — 협회가 Developer Console에 앱을 만들고 테넌트 ID·클라이언트 ID/비밀값을 주어야 한다.

## 2026-12-14(오전): 잘린 글을 다 된 글처럼 쓰지 않기·앱 웹 검색 앞뒤 글 — 마이그레이션 없음

- 계기: 모델 호출 곳마다 출력 상한에 닿았을 때를 훑음. `complete()`가 업체의 멈춘 까닭을 버려 잘린 글을 가를 수 없었다 — 근거로 고쳐 쓴 답(4,096토큰)이 잘려도 다 된 답처럼 저장, 프롬프트 다듬기가 잘린 지시문을 돌려줌(비서에 저장될 수 있음), 시민 상담 답(1,200토큰)이 끊긴 문장으로 끝남, 앱 조사 계획·더 찾기가 끊긴 마지막 줄을 조회어로 씀. 앱 웹 검색 조회 결과도 검색 앞뒤 글이 붙었다.
- 코드: `1ffb5ec`·`2edbf6a`(fix·docs) — `LlmCompletion.stopReason`, 고쳐 쓴 답 끝에 `ANSWER_CUT_NOTICE`(types.ts로 옮김), 다듬기 422, 시민 답 `PUBLIC_ASK_CUT_NOTICE`, `dropCutLine`, `appWebSearchRunner` 문단. 실제 API로 `max_tokens`가 오는 것 확인. `tests/batch-0431.test.ts`.
- 배포 전: 적용할 마이그레이션 없음(0142), `db:drift` 어긋남 없음, tsc 0, 전체 시험 5,940개 통과(시험 DB 없이).
- Preview `dpl_8VwJuqQixtarPy54KpQS2z367Lfo` Ready → `main` fast-forward(앞 배포 기록 커밋 `ab51e39` 함께) → 운영 `dpl_FzreEVnriXnWTNSXB3tmNMiFya9o` Ready.
- 배포 뒤(로그인 없이): `/api/chat` POST·`/api/agents` 401, `/my/profile` 307, `/login`·`/ask/x`·점검 상태 200, heartbeat 정상·pg_net 200×36·critical/error 없음·최대 마이그레이션 0142. 운영 화면에서 잘린 답을 만들어 보지는 않음.

## 2026-12-14(아침 2): Opus 5·Sonnet 5는 생각을 꺼서 부르기·Sonnet 5 단가·서버 도구 앞뒤 글 — 마이그레이션 없음

- 계기: 한 번도 실제로 불러 보지 않은 웹 검색과 등록 모델 넷을 실제 API로 돌림. 웹 검색은 Sonnet 4.6·Haiku 4.5·우리 도구와 섞인 두 라운드까지 맞게 돌았다. 그런데 ① `claude-opus-5`·`claude-sonnet-5`는 기본으로 생각(thinking)부터 해 생각 토큰이 출력 상한 안에서 먼저 쓰였다 — 상한 60의 제목 요청이 **빈 글**, 상한 200도 답이 잘림(이 코드의 상한은 모두 생각하지 않는 모델 기준, 운영 두 기관이 허용 목록에 두었고 쓰는 비서는 아직 없음) ② Sonnet 5 공식 단가 $2 / $10인데 레지스트리 3 / 15라 기록 원가를 1.5배로 적었다 ③ Opus 5 웹 검색 답이 '검색해 보겠습니다.결과 형식이…'처럼 앞뒤 글이 붙었다.
- 코드: `055e0d4`·`2ebbf64`(fix·docs) — 모델 표 `thinksByDefault`면 어댑터가 `thinking: {type: 'disabled'}`(effort는 안 보냄)·도구가 있으면 시스템 끝 안내 한 줄, Sonnet 5 단가 2 / 10, 서버 도구 뒤 첫 글 앞에 문단. 고친 뒤 실제 API로 두 모델 모두 제목·분류·도구 루프·웹 검색이 맞게 돎, 생각 블록을 빼고 이어 불러도 400 아님 확인. `tests/batch-0430.test.ts`.
- 배포 전: 적용할 마이그레이션 없음(0142), `db:drift` 어긋남 없음, tsc 0, 전체 시험 5,931개 통과(시험 DB 없이).
- Preview `dpl_Fhi2BZa8uZCiht9eyyuNgWQE5A4W` Ready → `main` fast-forward(앞 배포 기록 커밋 `2c14f1d` 함께) → 운영 `dpl_A69VKLRg3qvRcmn87G2Z1mRTzGt8` Ready.
- 배포 뒤(로그인 없이): `/api/chat` POST·`/api/agents` 401, `/my/profile` 307, `/login`·`/ask/x`·점검 상태 200, heartbeat 정상·pg_net 200×36·최대 마이그레이션 0142. critical 1건은 배포 전(08:40 KST) 메일 실패(보내는 도메인 미인증 — 알려진 것, 사용자 몫). 운영 화면에서 두 모델로 대화해 보지는 않음.

## 2026-12-14(아침): 앱 AI 조사 단계·긴 첨부 추리기·DART 회사 찾기·프롬프트 다듬기 상한 — 마이그레이션 없음

- 계기: 남은 AI 기능을 실제 모델·실제 공공 API로 돌림. ① 입력형 앱 AI 조사 단계가 계획 줄의 도구 이름을 `[a-z_]+`로 읽어 `g2b_search_bids` 줄을 버려 **나라장터를 한 번도 부르지 못했고**, '…시행령 제25조'의 조문 번호가 법령 이름으로 가 제1조부터 왔으며, 이어 붙인 결과를 6,000자에서 잘라 뒤 조회가 빠지고, 모델이 설명 문장으로 법령을 찾아 못 찾았다 ② 사업 240건처럼 사실이 빽빽한 긴 첨부는 추리기가 조각마다 출력 상한(3,200토큰)에 닿아 실행 전체가 멈췄다 ③ DART 공시검색은 고유번호가 필요한데 회사 이름에서 고유번호로 가는 길이 없었다 ④ 프롬프트 다듬기 출력 상한 512토큰이 실제 다듬은 글(376~400토큰)에 비해 빠듯했다.
- 코드: `fe544a6`·`de5979e`(fix·docs) — 도구 이름에 숫자 허용·조회어 끝 '제N조'를 조문 번호로(`splitArticleQuery`)·조회 하나 6,000자·단계 15,000자·도구마다 조회어 쓰는 법(`RESEARCH_TOOL_HINTS`), 추리기는 중요한 것부터·생략을 밝히고 상한에 닿으면 '2,000자 안으로' 한 번 더(사용량 예약도 두 번), `dart_find_company`(고유번호 파일 12시간 기억), 다듬기 1,024토큰. 고친 뒤 '청사 청소용역 계약 방법' 조사가 지방계약법 시행령 제25조(별표 포함)와 최근 유사 공고 3건(요일 맞음)으로 답함, 같은 긴 첨부가 2,100~2,400토큰으로 추려짐, '삼성전자 최근 공시'가 고유번호 찾기 → 공시검색까지. `tests/batch-0427~0429.test.ts`.
- 배포 전: 적용할 마이그레이션 없음(0142), `db:drift` 어긋남 없음, tsc 0, 전체 시험 5,923개 통과(시험 DB 없이), `connector:probe` 10개 PASS.
- Preview `dpl_8gn542roD3RKNcSkdZ8H97FDXT2v` Ready → `main` fast-forward(앞 배포 기록 커밋 `e0a0a7e` 함께) → 운영 `dpl_5JSeov2dZqexepg2r6gcbzKLJBbS` Ready.
- 배포 뒤(로그인 없이): `/api/chat` POST·`/api/agents` 401, `/my/profile` 307, `/login`·`/ask/x`·점검 상태 200, heartbeat 정상·pg_net 200×36·critical/error 없음·최대 마이그레이션 0142. 운영은 법령 API IP 미등록이라 조사 단계의 법령 조회는 아직 막힐 수 있음, 운영 화면에서 앱을 실행해 보지는 않음.

## 2026-12-13(밤 2): 나라장터 검색·법령 별표·오늘 날짜 글의 이번 주 범위 — 마이그레이션 없음

- 계기: 기본 대화 비서 16개와 공공 데이터 도구 비서 셋을 실제 조회·실제 모델로 돌림. ① 나라장터 조회 기간 7일 이상을 API가 다른 봉투(07 '입력범위값 초과')로 거절하는데 '결과 없음'으로 읽어 **기본 7일·30일 입찰공고 검색이 모두 '없음'**(실제 한 주 '청소' 용역 561건), 결과도 오래된 것부터 ② 법령 조회가 별표를 버려 '공무원 여비 규정 일비'에 금액을 몰랐다(별표 2 — 25,000원) ③ 일요일에 '이번 주 금요일까지'를 받은 공문 비서가 오늘 날짜에 (금)을 붙였다.
- 코드: `f8a174e`까지 2개 커밋(fix·docs) — 7일 미만 창·최근 게시 순·거절 봉투를 오류로·공고 날짜에 요일, 조문이 가리키는 별표 함께·`appendix`, `todayAddendum`에 이번 주·다음 주 범위와 지난 요일 확인 지시, `connector:probe`는 최근 7일 0건이면 실패. 고친 뒤 실제로 최근 청소 용역 공고·'하루 25,000원'·'12. 11.(금) — 이미 지난 날짜' 확인. `tests/batch-0424~0426.test.ts`.
- 배포 전: 적용할 마이그레이션 없음(0142), `db:drift` 어긋남 없음, tsc 0, 전체 시험 5,908개 통과(시험 DB 없이), `connector:probe` 10개 PASS.
- Preview `dpl_2Zqq6gy2MD5THrpRjAuSjMKrtDvZ` Ready → `main` fast-forward(앞 배포 기록 커밋 `608b6da` 함께) → 운영 `dpl_Dz6hwu5VBactAzjDfhnDXTKX2WG5` Ready.
- 배포 뒤(로그인 없이): `/api/chat` POST·`/api/agents` 401, `/my/profile` 307, `/login`·`/ask/x`·점검 상태 200, heartbeat 정상·pg_net 200×36·critical/error 없음·최대 마이그레이션 0142. 운영은 법령 API IP 미등록이라 별표 효과는 아직 보이지 않음, 나라장터는 운영 화면으로 보지 않음.

## 2026-12-13(밤): 업무 작업 날짜·원자료 id 걷어내기·첨부로만 오는 행정규칙·시민 상담 요일 — 마이그레이션 없음

- 계기: 업무 14종을 실제 모델로 돌리다 'FAQ 초안' 개요에 내부 원자료 UUID가 한글 파일까지 들어간 것을 찾음. 업무 작업 칸 채우기·질문별 답에는 오늘 날짜가 없었고, 법제처가 본문을 첨부파일로만 주는 행정규칙('지방자치단체 입찰 및 계약집행기준')은 '본문을 추출하지 못했습니다'만 남았으며, 시민 상담 창은 직원 대화와 달리 답의 날짜·요일을 맞대지 않았다.
- 코드: `c43eae6`·`fc7ab58`(fix·docs) — 업무 작업 지시문에 오늘 날짜·달력, 판 확인 사항 `WEEKDAY_MISMATCH`, 칸 글·답 글의 원자료 UUID 걷어내기(실행기가 FAQ 검사 뒤 — 처음엔 앞에 두어 FAQ가 늘 실패하던 것을 실제 모델로 다시 돌려 찾아 고침), 첨부로만 오는 행정규칙은 원문 주소·첨부 이름, 시민 상담 `done.weekdayNote`. 실제 모델로 업무 14종이 모두 끝까지·id 없음(283원), 공문의 '다음 주 금요일' → 12월 18일(금). `tests/batch-0421~0423.test.ts`.
- 배포 전: 적용할 마이그레이션 없음(0142), `db:drift` 어긋남 없음, tsc 0, 전체 시험 5,890개 통과(시험 DB 없이).
- Preview `dpl_GzVtAoA2a9zDAUhtrXcF4AcV5eCz` Ready → `main` fast-forward(앞 배포 기록 커밋 `25ff566` 함께) → 운영 `dpl_EgJbgpZvLxSmAq4ddPzawW7EMXoZ` Ready.
- 배포 뒤(로그인 없이): `/api/chat` POST·`/api/agents` 401, `/my/profile` 307, `/login`·`/ask/x`·점검 상태 200, heartbeat 정상·pg_net 200×36·최대 마이그레이션 0142. critical 1건은 배포 전(12:15 UTC)의 알려진 메일 실패. 시민 상담 요일 안내·업무 확인 사항은 운영 화면으로 보지 않음.

## 2026-12-13(오후 2): 법령 조문의 목(가·나·다…) — 마이그레이션 없음

- 계기: 파일을 받는 기본 앱 셋(FAQ 만들기·계약서 조항 검토·개인정보 가리기 점검)과 법령 조회 앱 둘(법령 근거 조사·계약 방법 검토)을 실제 첨부 읽기·실제 법령 조회·실제 Claude로 돌렸다(기본 업무 앱 모두 한 번씩 실제 모델로 돌린 셈). '계약 방법 검토'가 추정가격 1,800만원 용역에 '소액 기준이 조문에 없어 판단 불가 → 일반경쟁 권고'로 답했다. 조문 그리기(`renderArticle`)가 항 → 호까지만 읽고 호 아래 목을 버려 시행령 제25조가 '5. 다음 각 목의 어느 하나에 해당하는 계약'까지만 왔다(1,452자).
- 코드: `971ae11`·`3f00830`(fix·docs) — 목을 호 다음 줄에 싣고 겹 배열의 여러 줄 목은 줄로 잇는다(6,838자, 앱 조회 상한 6,000자 안에 금액 기준). 고친 뒤 같은 앱이 '제5호 나목 — 1,800만원 < 2,000만원, 수의계약'. 대화의 법령 도구·업무 규정 확인도 같은 그리기. `tests/batch-0421.test.ts`.
- 배포 전: 적용할 마이그레이션 없음(0142), `db:drift` 어긋남 없음, tsc 0, 전체 시험 5,880개 통과(시험 DB 없이).
- Preview `dpl_CuiPyy6PeMTSnygqsn8LbxSaKS61` Ready → `main` fast-forward(앞 배포 기록 커밋 `6d7e869` 함께) → 운영 `dpl_AQPRt4DUfFyS2ewrdi8bqEApDQTq` Ready.
- 배포 뒤(로그인 없이): `/api/chat` POST·`/api/agents` 401, `/my/profile` 307, `/login`·`/ask/x`·점검 상태 200, heartbeat 정상·pg_net 200×36·critical/error 없음·최대 마이그레이션 0142. 운영은 법령 API IP 미등록이라 효과는 아직 보이지 않음.

## 2026-12-13(오후): 날짜와 요일 맞대기 — 마이그레이션 없음

- 계기: 아직 실제 모델로 돌려 보지 않은 기본 입력형 앱 13개(지방공기업 넷 포함, 파일 필수·법령 조회 앱 제외)를 가상 기관 자료로 실제 Claude에 돌렸다 — 13개 모두 끝까지 돌았고 결과가 잘리지 않았다. 다만 '채용공고 작성·점검'이 오늘 날짜·달력을 받고도 '2027. 1. 5.(화) ~ 1. 16.(금)'(16일은 토요일)으로 썼다(요일을 쓴 열 곳 남짓 중 한 곳).
- 코드: `9a47f64`·`7313af4`(fix·docs) — `src/lib/weekday-check.ts`(잎 파일)로 대화 실행기가 모든 답의 날짜·요일을 맞대 `source_references.weekday_check`·`done.weekday_check`에 싣고 말풍선 아래에 알림, 입력형 앱 실행 화면은 마친 결과를 화면에서 맞댐. 답 글은 고치지 않는다. `tests/batch-0420.test.ts`.
- 배포 전: 적용할 마이그레이션 없음(0142), `db:drift` 어긋남 없음, tsc 0, 전체 시험 557파일 5,879개 통과(시험 DB 없이).
- Preview `dpl_EVNxkJRsk1HU2PNLwzJnPCMhjkwZ` Ready → `main` fast-forward(앞 배포 기록 커밋 `51ffdc8` 함께) → 운영 `dpl_Dnn2PxtnADiQCmFTgvrwKNzYFQs3` Ready.
- 배포 뒤(로그인 없이): `/api/chat` POST·`/api/agents` 401, `/my/profile` 307(로그인으로), `/login`·`/ask/x`·점검 상태 200, heartbeat 정상·pg_net 200×36·critical/error 없음·최대 마이그레이션 0142. 운영 화면에서 안내가 뜨는 것은 보지 않음.

## 2026-12-13(낮): 입력형 앱 중간 단계 출력 상한 — 마이그레이션 없음

- 계기: 기본 입력형 앱 여섯을 가상 기관 자료로 실제 Claude에 돌려 찾음 — '정보공개 청구 검토'가 두 번 모두 '단계 결과가 비었거나 처리 길이 상한을 초과했습니다'로 멈췄다. 중간 단계 지시는 '결과는 3,000자 이내'인데 상한이 1,400토큰(한글 1,450자쯤)이었고 잘린 결과는 쓰지 않고 멈춘다. '과업지시서 초안'도 1,290토큰(상한 바로 아래), 긴 첨부 추리기도 같은 상한. 운영에는 단계가 있는 앱 실행 기록이 아직 없었다.
- 코드: `8a8216b`·`f5c630a`(fix·docs) — 중간 단계·긴 첨부 추리기·사용량 예약의 상한 3,200토큰, 반복 단계는 한 줄 1,200자로. 고친 뒤 실제 모델로 두 앱 모두 끝까지(정보공개 단계 1,815·1,510토큰). `tests/batch-0419.test.ts`.
- 배포 전: 적용할 마이그레이션 없음(0142), `db:drift` 어긋남 없음, tsc 0, 전체 시험 556파일 5,869개 통과(시험 DB 없이).
- Preview `dpl_FQcsANNBatiyxfr9diW3ckveGJg6` Ready → `main` fast-forward(앞 배포 기록 커밋 `326a948` 함께) → 운영 `dpl_557b7hJcJ26BWrGfUKmWhMmbf4HS` Ready.
- 배포 뒤(로그인 없이): `/api/chat`·`/api/agents` 401, `/my/profile` 307(로그인으로), `/login`·`/ask/x`·점검 상태 200, heartbeat 정상·pg_net 200×36·critical/error 없음·최대 마이그레이션 0142.
- 확인 못 한 것: 운영 화면에서 단계가 있는 앱을 실행해 보지 않음(실제 모델·실행기 코드로만). 실행 전 '많으면 약 N원' 어림과 사용량 예약이 커졌다(중간 단계마다 3,200토큰으로 셈).

## 2026-12-13(오전): /my 화면은 로그인으로 — 마이그레이션 없음

- 계기: 운영 브라우저로 로그인 없이 '내 정보'를 열어 찾음 — `/my/profile`·`/my/stats`·`/my/password`는 업무 틀 밖이라 화면이 로그인으로 보내지 않았고 미들웨어도 `/admin`·`/user`만 막아, '불러오지 못했습니다. 새로 고쳐 주세요'만 보였다(데이터는 API가 401로 막고 있었다).
- 코드: `7081e6e`·`be663c2`(fix·docs) — 미들웨어가 `/user`와 같게 `/my`도 `/login?error=unauthenticated`로 보낸다. `tests/batch-0418.test.ts`(실제 미들웨어).
- 배포 전: 적용할 마이그레이션 없음(0142), `db:drift` 어긋남 없음, tsc 0, 전체 시험 555파일 5,866개 통과(시험 DB 없이).
- Preview `dpl_9aHF3xbFTEsb2fZ3DM1Y1Uy5VnRf` Ready → `main` fast-forward(앞 배포 기록 커밋 `5c70498` 함께) → 운영 `dpl_9PrwVWcTHMpwfHRJ3SNRwVxUaKuh` Ready.
- 배포 뒤(로그인 없이): `/my`·`/my/profile`·`/my/stats`·`/my/password` 307 → `/login?error=unauthenticated`(브라우저로 '다시 로그인해주세요' 확인), `/mypage` 404 그대로, `/login`·`/chat`·`/ask/x`·점검 상태 200, `/api/agents`·`/api/my/profile` 401, heartbeat 정상·pg_net 200×36·최대 마이그레이션 0142. critical 1건은 한 시간마다 남는 메일 보내기 실패(Resend 403 — 보내는 도메인 미인증, 사용자 몫).
- 확인 못 한 것: 로그인한 상태로 세 화면이 그대로 열리는지는 운영에서 보지 않음(로그인한 요청은 이 조건을 지나간다 — 시험과 코드로만 확인).

## 2026-12-12(저녁): 직위·연락처 자동 채우기 — 마이그레이션 없음

- 계기: 0142의 작성자 정보로 서명이 다 채워지려면 직원이 '내 정보'에 직위·연락처를 적어야 했다. 같이 찾은 것 — CSV 일괄 등록의 '직책'은 옛 칸 `users.position`에만 들어가 0142가 읽지 않았다(이미 CSV로 등록한 직원의 직책이 AI에 가지 않음).
- 코드: `134c7a4`·`3edad0c`(feat·docs) — 그룹웨어 링크 토큰의 선택 칸 `title`·`phone`(30자, 처음 온 직원은 만들 때·있는 직원은 비어 있는 칸만 채움), CSV 일괄 등록 '연락처' 칸·'직책'은 두 칸 모두, 작성자 정보는 `job_title`이 없으면 `position`, '내 정보' 저장은 두 칸을 같게, 그룹웨어 규격 문서에 두 칸.
- 배포 전: 적용할 마이그레이션 없음(0142), `db:drift` 어긋남 없음(이 PC의 시험 DB 폴더가 깨져 있어 옆으로 옮기고 새로 만듦), tsc 0, 전체 시험 554파일 5,863개 통과(시험 DB 없이).
- Preview `dpl_2b5dyxATi4kjUFkcpTUC4VRXVTHf` Ready → `main` fast-forward → 운영 `dpl_9th9Ut4sKCWtREBdrfHM1NEF4t2c` Ready.
- 배포 뒤(로그인 없이): `/api/chat`·`/api/agents`·`/api/my/profile` 401, `/login`·`/ask/x`·점검 상태 200, 없는 기관의 그룹웨어 링크 302, heartbeat 정상·pg_net 200×36·critical/error 없음·최대 마이그레이션 0142.
- 확인 못 한 것: 실제 그룹웨어 링크로 들어와 보지 않음(협회 그룹웨어 확인 중), 관리자 CSV 등록 화면을 눌러 보지 않음.

## 2026-12-12(아침): 오늘 날짜를 모델에게 — 마이그레이션 없음

- 계기: 0142를 실제 모델(가상 기관 '안내 메일 초안')로 확인하다 찾음 — 시스템 프롬프트에 오늘 날짜가 없어 입력에 없던 요일을 '2026년 12월 15일(월)'(화요일)로 붙였다. 같은 시험에서 0142 전엔 남던 `[○○협회]`·보내는 사람 [확인 필요]는 0142 뒤 채워지고 작성 지침의 서명 순서를 따랐다.
- 코드: `c8b1da7`·`5264ae1`(fix·docs) — 대화·입력형 앱·시민 상담·근거로 고쳐 쓰기·일괄 평가에 오늘 날짜(한국 시간)와 이번 달·다음 달 달력, 달력 밖 날짜에는 요일을 붙이지 말라는 지시(`src/lib/today-prompt.ts`). 고친 뒤 실제 모델: '12월 15일(화)', '다음 주 금요일' → '12월 18일(금)'.
- 배포 전: 적용할 마이그레이션 없음(0142), `db:drift` 어긋남 없음, tsc 0, 전체 시험 553파일 5,852개 통과(시험 DB 없이).
- Preview `dpl_CucVwz3CGxYvUdpveRVhdA3qveEf` Ready → `main` fast-forward → 운영 `dpl_5YAQfyBnck7HJtMBZUmwAv6YgHAd` Ready.
- 배포 뒤(로그인 없이): `/api/chat`·`/api/agents`·`/api/my/profile` 401, `/login`·`/ask/x`·점검 상태 200, heartbeat 정상·pg_net 200×36·최대 마이그레이션 0142. critical 기록 1건은 배포 전부터 한 시간마다 남는 메일 보내기 실패(Resend 403 — 보내는 도메인 미인증, 사용자 몫).
- 확인 못 한 것: 로그인한 운영 화면에서 날짜가 든 답을 받아 보지 않음. 업무 작업(업무 15종)의 생성은 날짜를 따로 다뤄 바꾸지 않음.

## 2026-12-11(저녁): 작성자·기관 정보 · 기관 공통 작성 지침 · 앱 결과 바로 고치기 — 0142

- 계기: 운영 '안내 메일 초안' 결과에 `[협회명 확인 필요]`·`[연락처 확인 필요]`가 남음 — AI가 기관 이름·보내는 사람을 몰랐다. 사용자는 결과를 몇 번 고쳐 달라고 하며 쓰는데 앱 화면에는 그 길이 없었다(대화 화면으로 가야 했음).
- 코드: `e05b441`·`6ee4b3f`(feat·docs) — 대화·입력형 앱 모두에 작성자·기관 정보와 기관 공통 작성 지침을 실음, 직원 '내 정보'(직위·연락처), 관리자 '기관 공통 작성 지침', 앱 결과 아래 '고쳐 달라고 하기'.
- 배포 전: `db:migrate --dry` 대상 0142 하나 → 운영 적용 → `db:drift` 어긋남 없음(표·뷰 74·칸 927·함수 37). tsc 0, 전체 시험 568파일 6,069개 통과(시험 DB 포함).
- Preview `dpl_9Xv7JHNzBUXGiezFzAtQDpWJF2N3` Ready → `main` fast-forward → 운영 `dpl_BDpKk7gXstZdeAdJCWSGsmLMs8LY` Ready.
- 배포 뒤(로그인 없이): 내 정보·작성 지침 API 401, `/my/profile`·`/login` 200, heartbeat 정상·pg_net 200×36·critical/error 없음·최대 마이그레이션 0142.
- 확인 못 한 것: 로그인한 브라우저로 세 화면을 눌러 보지 않음, 실제 모델로 메일 초안의 빈칸이 줄어드는지 보지 않음. 운영 두 기관 모두 작성 지침·직원 직위·연락처는 아직 비어 있음(기관 이름·부서·이름·이메일은 곧바로 실림).

## 2026-12-11(오후): 관리자 '비서 관리'에서 비서 표시 순서 바꾸기 — 마이그레이션 없음

- 계기: 사용자 요청 — 직원 '비서·앱' 목록에서 '기관 규정 안내 비서'를 앞으로 옮기고 싶은데 관리자 화면에 순서를 바꾸는 길이 없었다(`agents.display_order`는 기본 세트를 깔 때 정한 그대로).
- 코드: `1bebdfe`·`dc334ee`(feat·docs) — 공식 비서 목록 '순서 바꾸기'(기관 전체 관리자만, 맨 위로·↑·↓ → '순서 저장'), `PUT /api/admin/agents/order`(대리 접근 403, 이 기관의 공식·부서 비서만, 보내지 않은 것은 뒤에).
- 배포 전: 적용할 마이그레이션 없음(0141), `db:drift` 어긋남 없음, tsc 0, 전체 시험 5,838개 통과(시험 DB 없이 — DB 시험 221개는 따로 스키마 이름 시험만 시험 DB로 통과).
- Preview `dpl_AR3VgFkjkd7RxBC2SvLyb9yd5ni3` Ready → `main` fast-forward → 운영 `dpl_9W1cEm21SJg1Wp4EsCBkbxzSacCM` Ready.
- 배포 뒤: 순서 저장 API 로그인 없이 403, `/api/agents` 401, `/login` 200, heartbeat 정상·pg_net 200×36·critical/error 없음.
- 확인 못 한 것: 관리자로 로그인해 순서를 바꿔 보지는 않음.

## 2026-12-11: 그룹웨어 링크 로그인 · 처음 온 직원 자동 등록 — 0141

- 계기: 기관 직원이 따로 가입하지 않고 그룹웨어 링크로 들어오게(첫 대상 한국식품산업협회 — 그룹웨어 종류는 협회 확인 중). 웍스AI '그룹웨어 정보 제공 SSO'와 같은 방식. 설계 `docs/superpowers/specs/2026-12-11-groupware-link-login-design.md`, 그룹웨어 개발자용 규격 `docs/GROUPWARE_LINK_LOGIN.md`.
- 코드: `169c65e`(feat)·`592b10d`(docs) — 서명 링크 `/api/sso/{slug}/link`(AES-256-GCM·3분·한 번만·일반 직원만·12시간), 개인정보 제공 동의 `/sso/consent`, 자동 등록(대기 부서·허용 도메인·짝 표·인원 상한·다른 기관 이메일), OIDC에도 같은 자동 등록, 관리자 '기관 정보' 설정 칸. 같은 푸시에 이전 준비물(`d0b7f06`·`686d982` — 문서·스크립트·서버 설정만, 앱 동작 변화 없음)도 함께 올라감.
- 배포 전: `db:migrate --dry` 대상 0141 하나 → 운영 적용 → 시험 DB 141개 + `db:drift` 어긋남 없음(표·뷰 74·칸 924·함수 37, RLS 꺼진 표 없음). tsc 0, 전체 시험 566파일 6,051개 통과.
- Preview `dpl_67CKzHEgdGxJdwpWAaVoaC5HvvFC` Ready → `main` fast-forward → 운영 `dpl_2Gk9Ekd2rBbTd49JEASSAPuycyBx` Ready.
- 배포 뒤(로그인 없이): 없는 기관의 링크 → `/signin/…?error=link_disabled`(토큰 있어도 같음), 대기 쿠키 없는 동의 POST → `/login?error=sso_expired`(303), 동의 화면 200('동의 시간이 지났습니다'), 관리자 설정·키 API 403. heartbeat 정상·pg_net 200×36·critical/error 없음·최대 마이그레이션 0141.
- 확인 못 한 것: 실제 그룹웨어 링크로 들어와 보지 않음(기관 키도 아직 없음), 동의 화면·관리자 설정 칸을 로그인한 브라우저로 눌러 보지 않음. 운영 두 기관 모두 자동 등록·링크는 꺼진 상태(기관 관리자가 켜야 함).

## 2026-12-10(오후 2): 비밀번호를 바꾸고 곧바로 다시 로그인하면 옛 기억으로 묶이던 것 — 마이그레이션 없음

- 계기: admin@kfia.or.kr — 15:23 슈퍼관리자 재발급 → 임시 비밀번호 로그인 → 15:24:13 비밀번호 변경 → 15:24:31·15:24:44 새 비밀번호 로그인은 성공(접속 기록 `login`)했는데, 미들웨어의 계정 상태 30초 기억이 바꾸기 전 값(`password_must_change`)이라 비밀번호 바꾸기 화면으로 되돌아가 '로그인이 안 된다'로 보였다.
- 코드: `fe3a1c2`(fix)·`4787ddd`(docs) — `userSessionVerdict`가 토큰의 로그인 때(`authAt`/`iat`)가 기억보다 나중이면 다시 읽음(슈퍼관리자와 같은 규칙).
- 배포 전: heartbeat·pg_net 200·critical/error 없음, 적용할 마이그레이션 없음(0140). 이 PC 가상 메모리가 모자라 시험 DB·`db:drift`·로컬 전체 tsc를 돌리지 못함(스키마 변경 없음). 미들웨어·세션 시험 18파일 195개 통과, 전체 시험은 일꾼 하나가 메모리 부족으로 멈춰 477파일 4,855개까지 통과·실패 없음. 바꾼 파일의 타입 검사 통과, 전체 타입 검사는 Vercel 빌드.
- Preview `dpl_Fbav6PSCEduFSFTVNKXFi7QEAhRB` Ready → `main` fast-forward → 운영 `dpl_8Xrx2puH3JKUYMhQcvxuaW7xPd5Y` Ready.
- 배포 뒤: `/chat`·`/my/password`·`/login` 200, 대화 API 401, 응답 icn1, heartbeat 정상·pg_net 200. critical 1건은 메일 도메인 미인증(알려진 것).
- 확인 못 한 것: 실제 계정으로 비밀번호를 바꾼 뒤 곧바로 다시 로그인해 보지는 않음.

## 2026-12-10(오후): 기관 상세 사용자 탭에서 비밀번호 재발급·잠금 풀기 — 마이그레이션 없음

- 계기: 한국식품산업협회 관리자가 비밀번호를 바꾼 뒤(14:21) 로그인에 두 번 실패. 재발급·잠금 풀기는 '계정 관리' 화면에만 있어 기관 화면에서 찾지 못했다(서버 쪽 비밀번호 변경은 정상 — Auth 갱신 시각이 바꾼 때와 같음).
- 코드: `e0f1246`(feat)·`87c9a75`(docs) — 사용자 목록 API에 `is_active`·`sign_in_locked_until`, 사용자 탭 '관리' 열(두 번 눌러 재발급·임시 비밀번호 한 번 표시·잠금 풀기), 계정 관리와 같은 API.
- 배포 전: heartbeat·pg_net 200×36·critical/error 없음, 적용할 마이그레이션 없음(0140), `db:drift` 어긋남 없음, tsc 0, 전체 시험 563파일 5,998개 통과.
- Preview `dpl_GogGu2XRpPgyMa78ko9enzBPVXiN` Ready → `main` fast-forward → 운영 `dpl_ykJjTGDg4Zrjf2k7nbqF8CBfR8xC` Ready.
- 배포 뒤: 기관 사용자 목록·재발급·대화 API 401, `/login` 200, 응답 icn1, heartbeat 정상·pg_net 200·critical/error 없음.
- 확인 못 한 것: 슈퍼관리자로 로그인해 단추를 눌러 보지는 않음.

## 2026-12-10(오전): 초대할 이메일이 이미 가입돼 있으면 막기 — 마이그레이션 없음

- 계기: 운영에서 새 기관(한국식품산업협회)의 관리자 초대 이메일이 이미 다른 기관의 관리자 계정이라, 초대받은 사람이 가입 단계에서야 '이미 가입된 이메일'로 막혔다(초대 화면은 이메일을 바꿀 수 없음).
- 코드: `66b1eca`(fix)·`9d991e4`(docs) — 새 기관 등록·슈퍼관리자 '새 초대 링크 생성'이 만들기 전에 `checkInviteEmail`로 보고 409(어느 기관인지)·못 읽으면 503, 초대 가입의 같은 거절은 다른 이메일로 다시 초대를 청하라고 안내.
- 배포 전: 운영 실행기 heartbeat·pg_net 200×36·critical/error 없음, 적용할 마이그레이션 없음(0140), `db:drift` 어긋남 없음, tsc 0, 전체 시험 562파일 5,990개 통과.
- Preview `dpl_2Qq1bxJ7YBHfTYiSqsGyCB2tKKqB` Ready → `main` fast-forward → 운영 `dpl_5ciBsTkPpqtoi5BaPbXGhTZeEHax` Ready.
- 배포 뒤: 슈퍼관리자 기관 등록·초대·대화 API 401, `/login`·`/signup` 200, 응답 icn1, 깨진 초대로 가입하면 '유효하지 않은 초대 링크', heartbeat 정상·pg_net 200·critical/error 없음.
- 확인 못 한 것: 실제 슈퍼관리자 로그인으로 이미 가입된 이메일 등록이 막히는지는 눌러 보지 않음. 막힌 한국식품산업협회의 쓰지 않은 초대는 7일 뒤 만료(지우지 않음).

## 주의: GitHub 연동 — `main` 푸시가 곧 운영 배포다

- 2026-11-02 14:xx KST `feat/s6-1-currentize`를 푸시하고 `main`을 같은 커밋으로 fast-forward 푸시했더니 Vercel GitHub 연동이 **`main` 푸시마다 Production 배포를 만들어 Ready가 되면 운영 주소에 자동으로 붙였다**(`dpl_BYYmTTAhuh9fa232L7yES54RyogA`, 56205e4 — 바로 전 CLI 배포와 같은 코드 + 문서 커밋. 가지 푸시는 Preview 빌드). 그 전까지 운영은 CLI `--skip-domain` 빌드 → promote로만 올렸고 `main`은 10-30에 멈춰 있어 이 길이 잠들어 있었다.
- 그래서 앞으로 **`main`에 올리는 것 = 운영 배포**다. 운영 DB 마이그레이션이 먼저여야 하는 커밋은 적용 전에 `main`에 올리지 않는다. 커밋 메시지의 `[vercel skip]`은 **이 프로젝트에서 빌드를 막지 못했다**(6cc3e23을 푸시하자 Production 빌드가 또 잡혔다) — 문서만 고친 푸시도 운영을 같은 코드로 다시 배포한다는 뜻이니, 빌드를 피하려면 Vercel 프로젝트 설정의 Ignored Build Step을 따로 걸어야 한다. CLI promote 방식도 그대로 쓸 수 있다(둘 다 같은 운영 주소를 바꾼다 — 나중 것이 이긴다).

## 2026-12-09(아침): 기관의 비서 수 상한 — 기본 세트는 세지 않음 — 마이그레이션 없음

- 무엇: `organizations.max_agents`를 보이기만 하던 것을 지킨다(사용자 결정 — 기본 비서·앱 세트는 세지 않음). 공식·부서 비서 중 기본 세트가 아닌 것을 세어(`src/lib/agent-seats.ts`) 공식 비서 만들기·부서 비서 만들기·부서 비서로 올리기·나만의 비서 공식 승인에서 늘리기 전에 본다(닿으면 403 `AGENT_LIMIT`, 못 읽으면 503). 나만의 비서·시민 상담 비서는 세지 않고 기본 세트 설치는 막지 않는다. 슈퍼관리자 기관 상세의 비서 수도 같은 셈. `tests/batch-0408.test.ts`
- 배포: `3a2afc1`(코드)·`cea23b1`(문서, 앞 배포 기록 `fda5948`도 함께 올라감) — 가지 Preview Ready(`dpl_FbhB3HkZdJqucH7LreNZXfsN7KJW`) 뒤 `main` 푸시 → `dpl_69SH96QUrjBYiNZERGKMy2rMx3qP`(production Ready, 운영 주소가 이 배포). 되돌릴 곳은 `dpl_CBNGck3KEEtb33zK9kRKrcvzUvZm`
- 배포 전: 적용할 마이그레이션 없음, 시험 DB 다시 만든 뒤 `db:drift` 어긋남 없음, 타입 검사·전체 시험 5,979개 통과. 운영 두 기관을 읽기만 해서 셈 — 협회단체 상한 100·센 비서 0, 공공기관 상한 10·센 비서 4(둘 다 기본 세트 40) → 막히는 기관 없음
- 배포 뒤: 로그인 없는 `POST /api/chat`·`/api/work/tasks`·`POST /api/agents`·`…/promote` 401·`/login` 200, 응답 `X-Vercel-Id` icn1. 앱 예약 실행기 심장 박동·pg_net 200, 최근 30분 critical·error 없음
- 못 본 것: 운영에서 상한에 닿게 만들어 보지는 않음(시험 데이터 필요)

## 2026-12-06(밤 2): 업무 작업 덧붙인 기능 여섯 — 기한·보관·실행 사용량 예약·관리자 실패 실행·기관 양식 칸 이름·취합 원본 칸 주소 — 마이그레이션 없음

- 무엇: ① 작업 기한(새 작업·작업실·목록 '기한' 칸, 확인할 일 '기한이 다가온 업무 작업', 내 작업함 '기한 임박') ② 보관·풀기(`PATCH /api/work/tasks/[id] { archived }`, '전체'에서 빼고 '보관함'으로) ③ 초안 만들기·AI 수정 실행의 사용량 예약(앱 실행과 같은 `usage_reservations`, A26) ④ 관리자 '최근 실패한 업무 실행'(`GET /api/admin/work-failed-runs`, 제목·원문 없음) ⑤ 기관 양식 칸 이름 고치기(`manifest.labels`) ⑥ 엑셀·CSV 표의 원래 자리 → 자료 취합 '원본 대응'의 원본 칸 주소. `tests/batch-0403~0407.test.ts`
- 배포: `0e8b19e`(코드)·`b989b67`(문서, 앞 배포 기록 `03a040c`도 함께 올라감) — 가지 Preview Ready(`workon-px4bgxs4k…`) 뒤 `main` 푸시 → `dpl_CBNGck3KEEtb33zK9kRKrcvzUvZm`(production Ready, 운영 주소가 이 배포). 되돌릴 곳은 `dpl_8XqpqRyZ62rj8XXaoEmfVx6n6gak`
- 배포 전: 적용할 마이그레이션 없음(쓰는 칸 `due_date`·`archived_at`·`archived` 상태·`manifest`는 0034부터 있음), 시험 DB 다시 만든 뒤 `db:drift` 어긋남 없음, 타입 검사·전체 시험 5,971개 통과
- 배포 뒤: 로그인 없는 `POST /api/chat`·`/api/work/tasks?due=soon`·`/api/admin/work-failed-runs` 401·`/login` 200, 응답 `X-Vercel-Id` icn1. 앱 예약 실행기 심장 박동·pg_net 200, 최근 60분 critical·error 없음
- 못 본 것: 운영에서 여섯 기능을 눌러 보지 않음(로그인 필요). 원본 칸 주소는 이 배포 뒤 새로 읽은 엑셀·CSV부터

## 2026-12-06(밤): 업무 작업 일곱 — 정산 여러 증빙·파일만 다시 만들기·항목 고치기·원자료 지우기·제목 찾기·이름 바꾸기·실행 중 취소/권한 철회 — 마이그레이션 없음

- 무엇: ① 정산 대사가 3일 안·같은 거래처·합이 꼭 같은 2~4건 묶음이 하나뿐일 때만 1:N·N:1로 맞춤(경고로 남김) ② 지금 판에 빠진 결과 파일만 모델 없이 다시 만들기(`POST …/runs { operation: 'package' }`) ③ 접수·회의·인수인계 항목 표의 줄 고치기·빼기(`PATCH …/items`, 새 판) ④ 원자료 지우기(`DELETE …/sources/[sourceId]`, 실행 중이면 409) ⑤ 내 작업함 제목 찾기(`?q=`) ⑥ 작업실 '이름 바꾸기' ⑦ 업무 실행이 새 단계마다 취소 요청·요청자 활성·편집 권한을 다시 봄(`guardRun`, A23 — 전에는 취소가 시작 때만 걸렸다). `tests/batch-0396~0402.test.ts`
- 배포: `3eb8ff6`(코드)·`f460b12`(문서, 앞 배포 기록 `49338d5`도 함께 올라감) — 가지 Preview Ready(`workon-gbk4obrwb…`) 뒤 `main` 푸시 → `dpl_8XqpqRyZ62rj8XXaoEmfVx6n6gak`(production Ready, 운영 주소가 이 배포). 되돌릴 곳은 `dpl_BrLeqnG3VXQp8fiGJm52gS6Aof1o`
- 배포 전: 적용할 마이그레이션 없음, 시험 DB 다시 만든 뒤 `db:drift` 어긋남 없음, 타입 검사·전체 시험 5,946개 통과
- 배포 뒤: 로그인 없는 `POST /api/chat`·`/api/work/tasks`·`PATCH /api/work/tasks/{id}/items` 401·`/login` 200, 응답 `X-Vercel-Id` icn1. 앱 예약 실행기 심장 박동·pg_net 200, 최근 60분 critical·error 없음
- 못 본 것: 운영에서 일곱 기능 모두 눌러 보지 않음(로그인 필요). 실제 AI 호출 도중 취소는 해 보지 않음

## 2026-12-06(오전): 자료 취합의 부서·항목 열·금액 단위를 직원이 정하기 — 마이그레이션 없음

- 무엇: 자료 취합 작업실 '제출 현황과 직원 결정'에서 원자료마다 부서·항목별 열·'금액 단위(파일에 없을 때)'를 고른다(`CollectionView`, 결정 `departmentOverrides`·`columnOverrides`·`sourceUnits` — `parseDecisions`가 다시 검사). 전에는 부서를 못 알아본 자료가 합계에서 빠지고, 이름이 다른 열은 '항목 없음'으로 비고, 금액 단위 표시가 없는 파일은 막는 사항(`UNIT_UNKNOWN`)이라 다시 올리기 전엔 검토 완료를 못 했다. 통합 엑셀 '계산 근거'에 직원이 정한 값. `tests/batch-0395.test.ts`·`work-collection.test.ts`
- 배포: `b55db52`(코드)·`40bbdf2`(문서, 앞 배포 기록 `46ff9a8`도 함께 올라감) — 가지 Preview Ready(`dpl_26yHBdLrdHSe51RVeyLwRSgj8txk`) 뒤 `main` 푸시 → `dpl_BrLeqnG3VXQp8fiGJm52gS6Aof1o`(production Ready, 10:59 KST, 운영 주소가 이 배포). 되돌릴 곳은 `dpl_F3Bih4Sp3awCLTfzvPzF3TinSghg`
- 배포 전: 적용할 마이그레이션 없음, 시험 DB 다시 만든 뒤 `db:drift` 어긋남 없음, 타입 검사·전체 시험 5,908개 통과
- 배포 뒤: 로그인 없는 `POST /api/chat`·`/api/work/tasks` 401·`/login` 200, 응답 `X-Vercel-Id` icn1. 앱 예약 실행기 심장 박동·pg_net 200, 최근 60분 critical·error 없음
- 못 본 것: 운영에서 자료 취합 작업을 열어 고르기를 눌러 보지 않음(로그인 필요). 이미 만든 판은 다시 취합할 때부터 열 고르기 목록(`columns`)이 생긴다

## 2026-12-06(새벽): 정산 보고·접수 검토 메모 한글 파일 — 마이그레이션 없음

- 무엇: 카탈로그 선택 산출물 둘 — '예산·정산 대사'의 정산 보고(`settlementReport` HWPX, `workflows/settlement/report.ts`)와 '접수공문 처리'의 접수 검토 메모(`intakeMemo` HWPX, `workflows/items/intake-memo.ts`). 둘 다 모델 없이 판에 저장된 대사 결과·요청 항목만 표준 보고서 양식에(`artifacts.ts` `buildStandardReportFile`), 숫자·항목은 대사표·처리표 엑셀과 같은 값, 선택 산출물이라 못 만들어도 주 결과·검토 완료는 막지 않음. 이로써 선택 산출물 셋(1쪽 요약·정산 보고·접수 검토 메모)이 모두 만들어진다. `tests/batch-0393.test.ts`·`batch-0394.test.ts`·`work-p4-flow`·`work-p5-flow`
- 배포: `389874f`(코드)·`4559eaa`(문서) — 가지 Preview Ready(`dpl_8cvFimxbrftCtdXAGT4AomRdeGWo`) 뒤 `main` 푸시 → `dpl_F3Bih4Sp3awCLTfzvPzF3TinSghg`(production Ready, 02:02 KST, 운영 주소가 이 배포). 되돌릴 곳은 `dpl_FfSGvoVdYEZYwunPwaS9Xo97F4wQ`
- 배포 전: 적용할 마이그레이션 없음, 시험 DB 다시 만든 뒤 `db:drift` 어긋남 없음, 타입 검사·전체 시험 5,900개 통과
- 배포 뒤: 로그인 없는 `POST /api/chat` 401·`/login` 200, 응답 `X-Vercel-Id` icn1. 앱 예약 실행기 심장 박동·pg_net 200, 최근 60분 critical·error 없음
- 못 본 것: 운영에서 정산·접수 작업을 돌려 파일을 받아 보지 않음(로그인 필요), 한글에서 열어 보지 않음. 이미 만든 판에는 새 파일이 없다(다음에 파일을 만들 때부터)

## 2026-12-05(밤 2): 보고서의 1쪽 요약 — 마이그레이션 없음

- 무엇: 보고서·사업계획의 선택 산출물 '1쪽 요약' — 판의 파일을 만들 때 `summary` HWPX를 함께(`workflows/report-summary.ts`, 모델 없이 칸의 큰 항목 줄을 표준 보고서 양식에, 숫자는 본문 그대로). 선택 산출물은 못 만들어도 실행·보고서를 실패로 만들지 않고 검토 완료가 요구하지 않음(`requiredOutputKeysOf`). 같은 묶음: 검토 완료 판정이 현행화 판에는 파일 만들기와 같은 목록(주 결과 + 변경 내역표). `tests/batch-0392.test.ts`
- 배포: `81cfed3`(코드)·`c1fd5df`(문서) — 가지 Preview Ready(`dpl_GTQhqupcTigFY7Rbr8BuyGNYWiqH`) 뒤 `main` 푸시 → `dpl_FfSGvoVdYEZYwunPwaS9Xo97F4wQ`(production Ready, 23:25 KST, 운영 주소가 이 배포). 되돌릴 곳은 `dpl_9gBrUx8DUy33iEZ1cU3XhKRNoWpg`
- 배포 전: 적용할 마이그레이션 없음, 시험 DB 다시 만든 뒤 `db:drift` 어긋남 없음, 타입 검사·전체 시험 5,894개 통과
- 배포 뒤: 로그인 없는 `POST /api/chat`·`/api/work/tasks` 401·`/login` 200, 응답 `X-Vercel-Id` icn1. 앱 예약 실행기 심장 박동·pg_net 200, 최근 60분 critical·error 없음
- 못 본 것: 운영에서 보고서를 만들어 요약 파일을 받아 보지 않음(로그인 필요·모델 비용), 한글에서 한 쪽에 드는지 열어 보지 않음. 이미 만든 판에는 요약 파일이 없다(다음에 파일을 만들 때부터)

## 2026-12-05(밤): 업무 작업 넘기기·떠난 직원의 업무 작업 — 마이그레이션 없음

- 무엇: ① 작업 넘기기 — 만든 사람이 같은 기관 동료에게 주인을 넘김(작업 부서도 받는 사람 부서로), 넘긴 사람은 '보기만'으로 남음(`POST /api/work/tasks/[id]/owner`, 사건 `task.owner_changed`) ② 떠난 직원의 업무 작업 — 만든 직원이 사용 중지·탈퇴하면 작업을 아무도 넘기거나 지울 수 없었다. 기관 전체 관리자가 관리자 '업무 관리'에서 목록(제목·업무·상태·만든 사람만)을 보고 사유와 함께 동료에게 넘김(`/api/admin/work-orphans`, 관리자는 내용을 열지 않음, 사건 `task.owner_reassigned`·보안 로그 `work_task_reassigned` high). `tests/batch-0390~0391.test.ts`
- 배포: `59d18ce`(코드)·`8689087`(문서) — 가지 Preview Ready(`dpl_3ArEZXeKvaxqNvJKVUbkqzkRfKFW`) 뒤 `main` 푸시 → `dpl_9gBrUx8DUy33iEZ1cU3XhKRNoWpg`(production Ready, 22:10 KST, 운영 주소가 이 배포). 되돌릴 곳은 `dpl_Gk6z9yMzhnkTd8LC6PfZZjAjxvmU`
- 배포 전: 적용할 마이그레이션 없음, 시험 DB 다시 만든 뒤 `db:drift` 어긋남 없음, 타입 검사·전체 시험 5,889개 통과
- 배포 뒤: 로그인 없는 `POST /api/chat` 401·`/login` 200·새 주소 둘(`/api/admin/work-orphans`·작업 넘기기) 401, 응답 `X-Vercel-Id` icn1. 앱 예약 실행기 심장 박동·pg_net 200, 최근 60분 critical·error 없음
- 못 본 것: 로그인한 화면에서 넘기기 단추(앱 안 브라우저 로그아웃 상태)

## 2026-12-05(오후): 업무 작업 지우기·함께 작업하기·검토할 업무 작업 — 마이그레이션 없음

- 무엇: ① 업무 작업 지우기 — 지울 길이 없어 잘못 만들었거나 개인정보가 든 자료를 올린 작업도 남았다. 작업실 '작업 지우기'(만든 사람만·두 번 눌러 확인, 처리 중이거나 기다리는/도는 실행이 있으면 409), 행 삭제 뒤 저장소 원본 삭제, 기관 단위 사건 `task.deleted`(작업 id·업무·개수만) ② 함께 작업하기 — 구성원 역할은 있었지만 더하는 길이 없어 팀장이 초안을 검토할 수 없었다. 작업실 '함께 작업'(`GET`·`POST`·`DELETE /api/work/tasks/[id]/members` — 만든 사람이 같은 기관의 쓸 수 있는 직원을 이메일로 보기만·함께 고치기·검토로, 20명) ③ 사이드바 '확인할 일'에 '검토할 업무 작업'(내가 검토 역할인 작업 중 검토를 기다리는 것). `tests/batch-0387~0389.test.ts`
- 배포: `df732a3`(코드)·`802054e`(문서) — 가지 Preview Ready(`dpl_oHjcyNP4ALBjms8BLT1wN3uy8o2U`) 뒤 `main` 푸시 → `dpl_Gk6z9yMzhnkTd8LC6PfZZjAjxvmU`(production Ready, 16:01 KST, 운영 주소가 이 배포). 되돌릴 곳은 `dpl_6xQLdDspDyhuc9dwwHQ6DY3ZgeDU`
- 배포 전: 적용할 마이그레이션 없음, 시험 DB 다시 만든 뒤 `db:drift` 어긋남 없음, 타입 검사·관련 시험 통과(전체 5,883개는 앞서 통과)
- 배포 뒤: 로그인 없는 `POST /api/chat` 401·`/login` 200·새 구성원 주소와 작업 `DELETE` 모두 401, 응답 `X-Vercel-Id` icn1. 앱 예약 실행기 심장 박동·pg_net 200, 최근 60분 critical·error 없음
- 못 본 것: 로그인한 화면에서 지우기·함께 작업 단추(앱 안 브라우저가 로그아웃 상태). 시험 업무 작업 `[점검] …`(5c33febb)은 이제 화면에서 지울 수 있지만 지우지 않았다(사용자 결정)

## 2026-12-05: 서버 함수 서울(icn1)·말풍선 id·조문 번호 — 마이그레이션 없음

- 무엇: ① 서버 함수를 DB(서울 ap-northeast-2)와 같은 서울(`vercel.json` `"regions": ["icn1"]`)로. 기본 지역 미국 동부(iad1)에서 DB를 읽을 때마다 태평양을 오가 업무 작업 상세 열기 4~5초·작업 목록 1.5초였다(12-04 운영 점검에서 찾음) ② '답변 다시 받기'·'다듬기' 뒤 질문 말풍선에 답이 보이던 말풍선 id 겹침(`localMessageId`) ③ 기본 앱 '법령 근거 조사'의 조문 번호 칸에 '제15조 제1항'·'제15조의2'·'제15조(목적)'을 적으면 앞 조회를 돈 뒤 멈추던 것(`lookupArticleNumber`가 조 번호만 남김 — 가지 조문은 법령 조회가 같은 조 번호로 함께 돌려줌, 이 PC에서 실제 법령 API로 확인). `tests/batch-0384~0386.test.ts`(0386은 기본 입력형 앱 25개 전부를 보기 입력으로 실행기에 끝까지 태움)
- 배포: `f6c2558`(코드)·`df1df11`(문서) — 가지 Preview Ready(함수 icn1 확인) 뒤 `main` 푸시 → `dpl_6xQLdDspDyhuc9dwwHQ6DY3ZgeDU`(production Ready). 되돌릴 곳은 `dpl_4HoM5wTtgdDbDZts5C71vb6Wuxvq`
- 배포 전: 적용할 마이그레이션 없음, 시험 DB 다시 만든 뒤 `db:drift` 어긋남 없음, 타입 검사·전체 시험 통과
- 배포 뒤: 로그인 없는 `POST /api/chat` 401·`/login` 200, 응답 머리 `X-Vercel-Id`가 `icn1::icn1`, DB를 읽는 공개 끝점 0.2~0.3초. 업무 작업자(`/api/work/worker`)·앱 예약 실행기 200(심장 박동·pg_net 200), 최근 60분 critical·error 없음
- 못 본 것: 로그인이 필요한 업무 작업 상세·대화 목록의 실제 시간(앱 안 브라우저가 로그아웃 상태) — 다음 로그인 때 재 본다

## 2026-12-04(저녁): 대화 화면 기능 운영 점검 — 배포 없음

- 사용자 승인('누르고 확인하기'), 첫 기관·보고서 초안 작성 비서, 시험 대화 하나(20:14~20:20 KST).
- 맞게 돎: 답변 멈추기(받은 데까지 저장 `stopped`·사용 기록 `stopped`·`output_estimated`), 답변 다시 받기(마지막 턴을 지우고 새 답 — 질문·답 한 쌍 그대로), 다듬기 '더 짧게'(이어지는 질문으로 저장·짧아진 답), 한글 파일로 받기(HWPX 7.6KB, `PK`로 시작), 대화 고정·풀기(`pinned_at` 저장·지움)
- 결함: '답변 다시 받기'·'다듬기' 뒤 질문 말풍선에 답 글이 보이고, 그 상태로 '질문 고쳐 묻기'를 누르면 답 글이 입력창에 들어감 — 말풍선 id 겹침(화면 상태만, 저장된 대화는 맞음, 새로 고치면 바로 보임). 코드 고침은 다음 운영반영(`tests/batch-0384.test.ts`)
- 정리: 시험 대화를 지움 — 메시지·만든 한글 파일·대화 행 0 확인

## 2026-12-04(낮): 도구 앞뒤 글 띄우기 — 마이그레이션 없음

- 무엇: 도구를 쓴 답에서 도구 앞 글('…엑셀 파일로 만들겠습니다!')과 뒤 글('완료되었습니다!')이 줄바꿈 없이 붙어 한 문장처럼 보이고 그대로 저장·복사·한글 내보내기에 가던 것(같은 날 아침 운영 엑셀 합계 확인에서 찾음). 대화 실행기가 도구를 돈 뒤 처음 오는 글 앞에만 문단을 띄운다(`toolTextSeparator`), 화면과 저장 글이 같다. `tests/batch-0383.test.ts`
- 배포: `93c5fa9`(코드)·`6b5c5e5`(문서) — 가지 Preview Ready 뒤 `main` 푸시 → `dpl_4HoM5wTtgdDbDZts5C71vb6Wuxvq`(production Ready). 되돌릴 곳은 `dpl_HcGrSXLXARJQtUAa3P32rWoxpuF4`
- 배포 전: 운영 DB 적용할 마이그레이션 없음, 시험 DB 다시 만든 뒤 `db:drift` 어긋남 없음, 타입 검사·전체 시험 5,840개 통과
- 배포 뒤: 로그인 없는 `POST /api/chat` 401·`/login` 200, 앱 예약 실행기 심장 박동·pg_net 200 정상, 최근 60분 critical·error 없음, 앱 안 브라우저로 화면이 열리고 콘솔 오류 없음(로그인 전 화면까지)
- 운영 확인(같은 날 16:54 KST, 사용자 승인): 첫 기관에서 표 정리 비서에 가상 CSV(부서·사업·예산 4줄)를 붙여 '부서별 예산 합계를 엑셀로' — 화면과 저장된 답 모두 '…만들겠습니다!' 뒤 빈 줄, '완료되었습니다!'가 새 문단, 합계(총무과 1,500·기획과 1,250·합계 2,750)와 엑셀 파일. 확인 뒤 대화를 지웠다(메시지·만든 파일·첨부 0 확인). 아침에 만든 엑셀 합계 대화의 저장된 답은 붙은 그대로다(옛 답은 고치지 않음)

## 2026-12-04(아침): 기본 세트의 파일 능력 — 마이그레이션 없음

- 코드 배포 `dpl_HcGrSXLXARJQtUAa3P32rWoxpuF4`(커밋 `c9301b2` + 문서 `eefecbe`, 2026-12-04 08:50 KST, `main` fast-forward — 앞 기록 `fd6f90f`도 함께). 가지 Preview Ready 뒤 `main`. 적용할 마이그레이션 없음·운영 스키마 어긋남 없음. 전체 시험 5,835개 통과.
- 계기: 두 번째 핵심 흐름 점검(첫 기관, 관리자 세션) — 운영 기본 비서·앱 어디에도 표 합치기(`table_merge`)가 없어 대화에서 엑셀 합계를 낼 수 없었고, 파일 필수 기본 앱 셋(문서로 FAQ 만들기·계약서 조항 검토·개인정보 가리기 점검)은 능력이 비어(파일 받아 읽기 없음) 모든 실행이 400이었다. 기본 세트가 파일을 받는 앱에 `file_read`, 문서 요약·엑셀 수식·표 정리 비서에 `file_read`·`table_merge`를 켜게 고침. 업무 작업실 '올릴 자료' 처음 칸을 필수 입력(근거 자료)으로.
- 같은 점검에서 정상 확인: 업무 작업(보고서) — 시험 근거 자료(TXT)로 HWPX 41초, 내려받기·숫자(120,000천원·84,000천원·312명·82점) 원자료와 같음. 기본 앱 '주간보고 종합' — 두 단계 실행·결과 마크다운으로 그려짐(`##`·`**` 없음)·숫자 그대로. 앱 실행 대화는 지움. **시험 업무 작업 `[점검] 2026년 하반기 시민 홍보사업 진행 현황`(5c33febb)은 업무 작업에 지우기 길이 없어 남아 있다**(사용자 결정 대기).
- 확인: 로그인 없이 `/api/chat` 401, `/login` 200. 실행기 heartbeat 08:50 KST·pg_net 200, 최근 60분 critical/error 없음. 관리자 '기본 비서·앱 세트'(`GET /api/admin/preset-agents`)에 정확히 여섯(위 비서 셋·앱 셋)이 '갱신 필요(outdated)', 나머지 34 current.
- 이미 깔린 비서·앱은 관리자 '기본 비서·앱 세트'의 갱신을 해야 바뀐다 — 아래 두 줄로 두 운영 기관 모두 갱신했다.
- 되돌릴 때는 직전 `dpl_CRvr2pFzheUaN99E8zErLe98o525`(e007a4f).
- **첫 운영 기관에 갱신**(같은 날 08:54 KST, 사용자 "두 기관 갱신", 코드 변화 없음): 관리자 '기본 비서·앱 세트'와 같은 `POST /api/admin/preset-agents { names(여섯), mode: 'update' }` → 여섯 모두 갱신(건너뜀·실패 0), 세트 40/40 current. 확인: 표 정리 비서에 파일 첨부 단추가 생김 → 시험 엑셀(부서 3·사업 6줄, `(단위: 천원)`)을 붙여 부서별 합계·합계 행·엑셀 파일을 요청 → 표 합치기로 총무과 70,000/50,500·기획과 45,000/27,000·홍보과 50,000/33,500·합계 165,000/111,000(맞음, 확인 안 된 숫자 없음), 결과 엑셀 8KB 내려받기 됨. 시험 대화(파일·첨부 포함)는 지움. 파일 필수 기본 앱 셋은 갱신만 하고 실행해 보지 않음(같은 `file_read` 판정).
- **두 번째 운영 기관에도 갱신**(같은 날 09:12 KST, 사용자 "두 기관 갱신" — 슈퍼관리자 로그인이 만료돼 사용자가 다시 로그인): 슈퍼관리자 대리 접근(기관 전체 관리자로) → 같은 갱신 요청으로 여섯 갱신(건너뜀·실패 0, 40/40 current) → 대리 접근 끝냄. 운영 DB 확인: 두 기관 모두 여섯이 판 2 — 앱 셋 `file_read`, 비서 셋 `file_read`·`image`·`table_merge`. `impersonation_logs` 한 줄(끝남), `security_logs` `preset_agents_updated` 2줄. 두 번째 기관에서는 실행해 보지 않음.

## 2026-12-01(아침 3): 기록 쓰기는 기다린다 — 마이그레이션 없음

- 코드 배포 `dpl_CRvr2pFzheUaN99E8zErLe98o525`(커밋 `48a1c95` + 문서 `e007a4f`, 2026-12-01 07:45 KST, `main` fast-forward — 앞 기록 `0bf7304`·`9f9fe22`·`d69c55d`도 함께). 가지 Preview(`workon-d3enbi4i0`) Ready 뒤 `main`. 적용할 마이그레이션 없음·운영 스키마 어긋남 없음. 전체 시험 5,828개 통과.
- 계기: 운영 최근 7일 오류 기록에서 07:30 KST '감사 기록을 남기지 못했습니다'(`access_logs`·`login_failed`·오류 코드 '') — 슈퍼관리자 로그인 라우트가 `logAccess`를 기다리지 않아 응답 뒤 함수가 멈추며 쓰기가 끊겼다. 같은 꼴 일곱 곳을 고치고 `src` 전체를 훑는 시험을 더했다.
- 확인: 로그인 없이 `/api/chat` 401, 깨진 몸의 슈퍼관리자 로그인 400, `/login` 200. 실행기 heartbeat 07:45 KST·pg_net 모두 200, 배포 뒤 새 critical/error 없음(남은 한 줄은 배포 전 07:30의 그 기록).
- **해 보지 않은 것**: 운영에서 일부러 틀린 비밀번호로 로그인해 실패 기록이 남는지는 해 보지 않음(비밀번호를 넣지 않는다 — 다음 실제 실패 때 `access_logs`로 확인).
- 되돌릴 때는 직전 `dpl_3jKm8XVbkqyyYCfiFjZjjFy6wd4b`(7605d2a).

## 2026-12-01(아침 2): 앱 실행 결과를 마크다운으로 — 마이그레이션 없음

- 코드 배포 `dpl_3jKm8XVbkqyyYCfiFjZjjFy6wd4b`(커밋 `0ed7335` + 문서 `7605d2a`, 2026-12-01 07:05 KST, `main` fast-forward — 앞 기록 `5c5c396`·`01818b3`도 함께). 가지 Preview(`workon-4z0y2kyec`) Ready 뒤 `main`. 적용할 마이그레이션 없음·운영 스키마 어긋남 없음. 전체 시험 5,825개 통과.
- 담은 것: 핵심 흐름 점검에서 찾은 입력형 앱 실행 화면 '작성 결과'의 `##`·`**` 기호 노출을 대화 화면과 같은 마크다운 그리기로.
- 확인: 로그인 없이 `/api/chat` 401, `/login` 200. 실행기 heartbeat 07:05 KST·pg_net 모두 200, 최근 60분 critical/error 없음. 앱 안 브라우저로 `/apps/run`이 새 코드로 열림(앱 id 없이 열어 400 두 줄은 예상대로).
- **해 보지 않은 것**: 이 기관에 입력형 앱이 없어 결과가 마크다운으로 그려지는 것은 운영 화면으로 보지 않음(다시 실행하면 모델 비용·시험 데이터).
- 되돌릴 때는 직전 `dpl_5kQhwqDwsaxZsPD4M87S6wKSPF59`(a8aec83).
- **운영 기관에 기본 세트 깔기**(같은 날 07:20 KST, 사용자 "모두 깔기", 코드 변화 없음): 핵심 흐름 점검에서 이 기관(관리자 세션의 기관)에 입력형 앱이 0개였던 까닭 — 기본 비서·앱 세트 40개 중 21개(입력형 앱 19·문서 근거 비서 2)가 한 번도 깔리지 않았다. 관리자 '기본 비서·앱 세트'와 같은 `POST /api/admin/preset-agents { names, mode: 'install' }`로 21개 설치(실패·건너뜀 0) → 세트 40/40 current, 업무 앱 목록 36 → 56개. '법령 근거 조사'는 운영 법령 API IP 미등록으로 조회 단계가 막힐 수 있음(알고 깔았다). 운영의 다른 기관은 보지 않음.
- **두 번째 운영 기관에도 기본 세트**(같은 날 07:31 KST, 사용자 "두 번째 기관앱 해줘 — 대리 접근 허락", 코드 변화 없음): 운영 DB 읽기로 두 번째 기관(협회단체, 활성 직원 1명)도 입력형 앱 0개인 것을 찾음. 사용자가 앱 안 브라우저에서 슈퍼관리자로 직접 로그인 → 기관 화면과 같은 `POST /api/super/organizations/{id}/impersonate`(기관 전체 관리자로 들어감) → 같은 설치 요청으로 21개 설치(실패·건너뜀 0, 40/40 current) → 업무 앱 목록에 새 앱 보임 → `POST /api/super/impersonate/end`로 끝냄. 운영 DB 확인: 두 기관 모두 입력형 앱 19개, `impersonation_logs` 한 줄(끝남), `security_logs` `preset_agents_installed` 2줄. 대리 접근 중 업무 앱 화면의 '일부 앱을 불러오지 못했습니다'는 표준 업무(`/api/workflows`)가 대리 접근을 막아서 난 403이라 설계대로(실제 직원에겐 없음). 대리 접근이 끝나며 이 브라우저의 첫 기관 관리자 로그인도 사라졌다.

## 2026-12-01(아침): 답 바로 다듬기 — 마이그레이션 없음

- 코드 배포 `dpl_5kQhwqDwsaxZsPD4M87S6wKSPF59`(커밋 `2428315` + 문서 `a8aec83`, 2026-12-01 06:12 KST, `main` fast-forward — 앞 배포 기록 `104ed2c`도 함께). 가지 Preview(`workon-r2oz12wva`) Ready 뒤 `main`. 적용할 마이그레이션 없음·운영 스키마 어긋남 없음. 전체 시험 5,823개 통과.
- 담은 것: 마지막 답 아래 '다듬기' 단추 넷(더 짧게·개조식으로·음슴체로·표로) — 이어지는 질문을 보낸다.
- 확인: 로그인 없이 `/api/chat` 401, `/login` 200. 실행기 heartbeat 06:10 KST·pg_net 최근 30분 모두 200, 최근 60분 critical/error 없음. 앱 안 브라우저(관리자 세션, 읽기만): 대화 하나를 열어 '다시 받기' 줄에 단추 넷 보임, 콘솔 오류 없음.
- **해 보지 않은 것**: 단추를 눌러 실제로 보내 보지 않음(대화 저장·모델 비용).
- 되돌릴 때는 직전 `dpl_7bdF6HAKvJgVcTfBUAA7G4NSHbc8`(2fc23a2).
- **핵심 흐름 점검**(같은 날 06:40~06:50 KST, 사용자 승인, 관리자 세션·앱 안 브라우저): ① 공식 비서에 질문 → 스트리밍·저장, '개조식으로' 다듬기 단추 → 개조식 답 저장 ② 시험 나만의 비서를 만들어 TXT 문서를 '문서' 탭으로 올림 → NODA 읽음(ready) → 질문에 문서 근거로 맞게 답(취소 2시간 전·30일 예약 불가)·근거 칩·근거 창·'원문에서 보기' 노란 칠 ③ 시험 입력형 나만의 앱 실행 → 결과·'많으면 약 84원' 어림 → 한글(HWPX) 파일 만들기 → `/api/files/{id}` 200·`application/hwp+zip`·8KB(본문에 마크다운 기호 없음) ④ 시험 대화 셋·비서 둘을 지우고 운영 DB 읽기로 문서·대화·만든 파일 0건·비서 지움 확인(사용 기록 4줄은 쌓기만 하는 규칙대로 남음), 점검 중 critical/error 없음. **찾은 것**: 입력형 앱 실행 화면의 '작성 결과'가 결과를 글 그대로(`whitespace-pre-wrap`) 보여 `##`·`**`가 기호째 보인다(대화 화면·한글 파일은 정상). 로그인 화면·비밀번호 로그인은 이미 로그인된 세션이라 해 보지 않음, 이 기관에는 기본 입력형 앱이 깔려 있지 않다(0개).

## 2026-12-01(새벽): 대화 화면 다듬기 일곱 — 마이그레이션 0140 운영 적용

- 0140 운영 적용(코드보다 먼저, 사용자 "운영반영" — `user_chat_instructions` 표·RLS 켬·anon 권한 없음 확인, 운영 스키마 어긋남 없음: 표·뷰 72·칸 909·함수 37).
- 코드 배포 `dpl_7bdF6HAKvJgVcTfBUAA7G4NSHbc8`(커밋 `a6653d2` + 문서 `2fc23a2`, 2026-12-01 04:46 KST, `main` fast-forward — 앞 배포 기록 `f56a285`도 함께). 가지 Preview(`workon-p50rduq1b`) Ready 뒤 `main`. 전체 시험 5,819개 통과.
- 담은 것: 대화 여러 개 지우기·답변 복사에 인용 근거·답을 받는 동안 다음 질문 적기·앞 대화를 덜어 낸 턴 밝히기·쓸 수 없는 비서의 대화 막기·로그인이 끝난 뒤 질문 되돌리기·내 답변 지침(0140).
- 확인: 로그인 없이 `/api/my/instructions`(GET·PUT)·`/api/conversations/{id}`·`/api/my/prompts`·`/api/chat` 401, `/login` 200. 실행기 heartbeat 04:45 KST·pg_net 최근 30분 모두 200, 최근 60분 critical/error 없음. 앱 안 브라우저(관리자 세션, 읽기만): 대화 하나를 열어 입력창 '지침' 단추 → 창이 열리고 `/api/my/instructions` 200·'0 / 1,500자'·저장 단추 막힘, 대화 열기에 `agent_usable: true`, 대화 목록 '여러 개 지우기' 단추 보임, 콘솔 오류 없음.
- **해 보지 않은 것**: 운영에서 지침 저장·질문 보내기·여러 개 지우기·복사는 누르지 않음(저장·모델 비용). 지침이 실제 답에 반영되는지는 실제 모델로 해 보지 않음.
- 되돌릴 때는 직전 `dpl_C8S5kJuphMZsbV2wiQM7Gz1RNrK5`(9b49aeb) — 0140 표는 남아도 옛 코드에 해가 없다.

## 2026-12-01(자정): 대화 화면 다듬기 열일곱 — 마이그레이션 0139 운영 적용

- 0139 운영 적용(코드보다 먼저, 사용자 "운영반영" — `conversations.pinned_at timestamptz`·`conversations_user_pinned_idx` 확인, 운영 스키마 어긋남 없음: 표·뷰 71·칸 906·함수 37).
- 코드 배포 `dpl_C8S5kJuphMZsbV2wiQM7Gz1RNrK5`(커밋 `61ebfea` + 문서 `9b49aeb`, 2026-12-01 00:43 KST, `main` fast-forward). 가지 Preview(`workon-6ftav8cuu`) Ready 뒤 `main`. 전체 시험 524파일 5,784개 통과.
- 담은 것: 답변 복사 서식·파일 끌어 놓기/캡처 붙여 넣기·답변 일부로 이어 묻기·쓰던 질문 지키기·대화 고정(0139)·답변 글자 수·다른 탭 알림·끊긴 답 불러오기·맨 아래로·날짜 구분선/질문 시각·대화 전체 복사·긴 답 이어 쓰기·질문 20,000자 상한/이력 글자 수 예산·실패한 답 다시 보내기·찾은 자리로 가기·긴 글을 파일로 붙이기·대화 목록 더 보기.
- 확인: 로그인 없이 `/api/conversations`(쪽·찾기)·`PUT /api/conversations/{id}`·`/api/chat`·`/last-turn` 401, `/login`·`/chat` 200. 실행기 heartbeat 00:45 KST·pg_net 최근 30분 모두 200, 최근 60분 critical/error 없음. 앱 안 브라우저(관리자 세션, 읽기만): 대화 목록이 새 쪽 주소(`offset=0&pinned=first`)로 200, '맨 위에 고정' 단추, 대화 하나를 열어 날짜 구분선·'대화 전체 복사'·'글자 수' 보임, 콘솔 오류 없음(대화가 80개 아래라 '더 보기'는 안 보임 — 설계대로).
- **해 보지 않은 것**: 운영에서 질문 보내기·고정·복사·끌어 놓기·다시 보내기는 누르지 않음(저장·모델 비용). 긴 답 이어 쓰기·입력 한도는 실제 모델로 해 보지 않음.
- 되돌릴 때는 직전 `dpl_7dmP8YsCqYwk2XBi11x7ShePaXYc`(d106788) — 0139 칸은 남아도 옛 코드에 해가 없다.

## 2026-11-29(아침): 자주 쓰는 문구 — 마이그레이션 0138 운영 적용

- 0138 운영 적용(코드보다 먼저, 사용자 "운영반영" — `saved_prompts` 표·RLS 켬·정책 없음·anon/authenticated 권한 없음·(user_id, title) 유일 색인 확인, 운영 스키마 어긋남 없음).
- 코드 배포 `dpl_7dmP8YsCqYwk2XBi11x7ShePaXYc`(커밋 `49e272c` + 문서 `d106788`, 2026-11-29 09:31 KST, `main` fast-forward). 가지 Preview(`workon-d6hqtif2j`) Ready 뒤 `main`. 전체 시험 507파일 5,668개 통과.
- 확인: 새 API 로그인 없이 401(uuid 아닌 id 404), 실행기 09:30 KST 정상, 최근 60분 critical/error 없음. 앱 안 브라우저(관리자 세션, 읽기만)로 대화 입력창 '문구' 단추 → 목록 200·0개 '저장한 문구가 없습니다', 입력이 비면 저장 단추 막힘. 저장·지우기는 운영에서 눌러 보지 않음.
- 되돌릴 때는 직전 `dpl_9MPdNGXPvd1dhBjAFQtxqXx6R3kR`(aa44d58) — 0138 표는 남아도 옛 코드에 해가 없다.

## 2026-11-28(오후): 답변 멈추기(0137)·확인할 일·지난 대화 찾기·답변 다시 받기·질문 고쳐 묻기·시민 상담 미리 물어보기·업무 앱 넷 — 마이그레이션 0137 운영 적용

- 0137 운영 적용(코드보다 먼저, 사용자 "운영반영" — `conversations.stop_message_id uuid` 칸 확인, 운영 스키마 어긋남 없음: 표·뷰 70·칸 899·함수 37).
- 코드 배포 `dpl_9MPdNGXPvd1dhBjAFQtxqXx6R3kR`(커밋 `5befbfb` + 문서 `aa44d58`, 2026-11-28 17:00 KST, `main` fast-forward). 가지 Preview(`dpl_ERgFSfkuX9VdKBaGk5a4WvrvuVka`) Ready 뒤 `main`. 전체 시험 506파일 5,657개 통과.
- 되돌릴 때는 직전 `dpl_2G3nhWKKeq47rk3aKqAHXeFuexCh`(a5426a7) — 0137 칸은 남아도 옛 코드에 해가 없다.
- 로그인 없이 새 API: `/api/conversations/{id}/stop`·`/last-turn`·`/api/my/attention`·`/api/conversations?q=` 401, `/api/admin/public-ask/test` 403(다른 관리자 라우트와 같음), uuid 아닌 id 404.
- 앱 안 브라우저(관리자 로그인 상태, 읽기만): 지난 대화 찾기 '예산' — 서버 찾기 200·3건(내용에서 맞은 자리 포함), 확인할 일 200·0건이라 사이드바에 안 보임(설계대로).
- **해 보지 않은 것**: 답변 멈추기·답변 다시 받기·질문 고쳐 묻기·시민 상담 미리 물어보기는 운영에 질문을 보내야 해(모델 비용·운영 기록) 눌러 보지 않음. 새 업무 앱 넷은 기존 기관에 아직 안 깔림(관리자 '기본 비서·앱 세트').
- 실행기 heartbeat 17:00 KST, 최근 60분 critical·error 0건.

## 2026-11-28(새벽): 미들웨어 matcher 고침·기본 업무 앱 아홉·문서 근거 비서 둘·대시보드 새 기본 세트 띠 — 마이그레이션 없음

- 코드 배포 `dpl_2G3nhWKKeq47rk3aKqAHXeFuexCh`(커밋 `9157048`·`a5426a7` + 문서 `3033c54`, 2026-11-28 00:50 KST, `main` fast-forward, 사용자 "운영반영"). 가지 Preview(`dpl_CMPVLRvkoadm5Qnu4yKLKna3GGGX`) Ready 뒤 `main`. 전체 시험 501파일 5,617개 통과, 운영 스키마 어긋남 없음.
- 되돌릴 때는 직전 `dpl_GxmR3eeBN2X9BrgQ1VaxYb7Evfrd`(6878510).
- **미들웨어 마지막 matcher**를 백슬래시 두 번으로 고쳐 이제 직원 화면 요청에도 기관 접속 허용 IP·세션 끝내기가 걸린다(예전엔 `/` 하나만). 배포 뒤 관리자 로그인 상태로 `/admin`·`/chat`·`/apps`가 그대로 열리는 것 확인(운영 두 기관은 접속 허용 IP를 쓰지 않음).
- 기본 업무 앱 아홉(알리웍스 core 여섯·later 셋)·문서 근거 비서 둘(기관 규정 안내·업무 분장 안내)은 새 기관에 자동, 기존 기관은 관리자 '기본 비서·앱 세트'에서 — 대시보드 띠가 "아직 깔지 않은 기본 비서 2개·업무 앱 15개"로 보이는 것 확인(운영 기관에는 아직 깔지 않음). 새 앱은 실제 AI로 돌려 보지 않았다.
- 실행기 heartbeat 00:50 KST, 최근 60분 critical·error 0건.

## 2026-11-27(저녁): 시민용 민원 상담 창(0136) — 마이그레이션 0136 운영 적용

- 0136 운영 적용(코드보다 먼저, 사용자 "운영반영" — 적용 전 읽기 전용 확인: tier personal 3·official 42, `agents_tier_check` 셋, `public_ask_*` 없음; 적용 뒤 CHECK 넷·표 둘·함수 `public_ask_claim`·`department_spend_krw`·`organization_chat_tokens` 다시 정의 확인, 운영 스키마 어긋남 없음).
- 코드 배포 `dpl_DCANJ2rtzZBhNGbvi5vvmqJaJVkE`(`350be70` + 문서 `b3a5c23`, 18:27 KST) → 확인 중 `/ask/*`에 `frame-ancestors`가 안 걸린 것을 찾아 미들웨어 matcher에 `/ask/:path*`를 더해 `dpl_GxmR3eeBN2X9BrgQ1VaxYb7Evfrd`(`6878510`, 18:32 KST)로 다시 배포 — `/ask/abc`에 `Content-Security-Policy: frame-ancestors 'self'`·X-Frame-Options 없음, `/login`은 DENY 그대로 확인. 되돌릴 때는 `dpl_8nD41xrwJCtPyYomPUceSn2q5iX7`(a12d169) — 0136은 추가만이라 그대로 둬도 된다.
- **찾은 기존 결함(고치지 않음)**: 미들웨어 마지막 matcher `'/((?!_next|api|static|.*\..*).*)'`는 JS 문자열에서 `\.`이 `.`이 되어 `.*..*`(빈 글 아닌 모든 경로)를 빼므로 **`/`만 맞는다** — `/chat`·`/apps` 같은 직원 화면에서 미들웨어의 기관 접속 허용 IP·세션 끝내기가 화면 요청에는 걸리지 않는다(API `/api/:path*`·`/admin`·`/super`·`/user`는 걸림). 고치면 화면 전체에 IP 차단·세션 리디렉션이 새로 걸리므로 사용자 결정 뒤에.
- 실제 시민 질문은 아직 해 보지 않음(시민 전용 비서·문서·켜기는 관리자 몫). 실행기 18:30~18:32 KST 200, 최근 60분 critical·error 0건.

## 2026-11-27(오후 3): 지방공기업 기본 앱 세트(0343) — 마이그레이션 없음

- 코드 배포 `dpl_8nD41xrwJCtPyYomPUceSn2q5iX7`(커밋 `a12d169` + 문서 `bdde007`, 2026-11-27 17:09 KST, `main` fast-forward, 사용자 "운영반영"). 가지 Preview(`dpl_CeZB4QM4raQrmGtzMfmAir7PtVGn`) Ready 뒤 `main`. 전체 시험 496파일 5,587개 통과, 운영 스키마 어긋남 없음.
- 되돌릴 때는 직전 `dpl_8Hgqh634NicxhLCRJ81JBQGEu58S`(59d8454)로 promote.
- 기관 유형 '지방공기업'에만 입력형 앱 5개(경영평가 실적 문안·계약 방법 검토·위험성평가·안전점검 정리·시설 이용 민원 답변·이사회 안건 작성)를 더 깐다. **운영에는 지방공기업 기관이 없어 아직 깔린 곳은 없다**(협회단체·공공기관 둘). 계약 방법 검토의 법령 조회(지방계약법 시행령 제25조)는 이 PC에서 원문을 받음 — 운영은 법령 API IP 미등록이라 막힐 수 있음.
- 실행기 호출 17:06~17:09 KST 모두 200, 최근 60분 critical·error 0건.

## 2026-11-27(오후 2): 관리자 포털을 직원 화면과 같은 밝은 사이드바·기관 테마 색으로(0342) — 마이그레이션 없음

- 코드 배포 `dpl_8Hgqh634NicxhLCRJ81JBQGEu58S`(커밋 `59d8454` + 문서 `a63c5b0`, 2026-11-27 16:35 KST, `main` fast-forward, 사용자 "운영반영"). 가지 Preview(`dpl_4MJUWPRerzix3GCKXDDgy5kfmDne`) Ready 뒤 `main`. 전체 시험 495파일 5,583개 통과, 운영 스키마 어긋남 없음.
- 되돌릴 때는 직전 `dpl_8Qm9NNSuqTTK6UCxNDqVDBDSh8de`(c62d088)로 promote.
- 앱 안 브라우저로 관리자 로그인 상태에서 확인: 대시보드(밝은 사이드바·로고·고른 메뉴 청록), 700px에서 위쪽 막대·가로 탭(사용자 관리 목록 줄바꿈 그대로), 사이드바 접기(아이콘만)·펼치기, 비서 관리 단추가 청록. 화면에서 바꾼 데이터 없음(접기만 눌렀다가 되돌림).
- 실행기 호출 16:33~16:35 KST 모두 200, 최근 60분 critical·error 0건.

## 2026-11-27(오후): 메일 실패를 운영 기록에(0341) — 마이그레이션 없음

- 코드 배포 `dpl_8Qm9NNSuqTTK6UCxNDqVDBDSh8de`(커밋 `c62d088` + 문서 `90b6502`, 2026-11-27 14:31 KST, `main` fast-forward, 사용자 "운영반영"). 가지 Preview(`dpl_AGAbiYhKUMgp71eGV3X1n8V6xCVK`) Ready 뒤 `main`. 전체 시험 494파일 5,579개 통과, 운영 스키마 어긋남 없음.
- 되돌릴 때는 직전 `dpl_EY6pPobiJ9ZCJpW8qtXQcSSMAdac`(113b01b)로 promote.
- 운영 메일은 보내는 주소(`MAIL_FROM`)의 도메인이 Resend에서 인증되지 않아 모두 실패 중인데, 실패가 함수 로그에만 남았다. 이제 `system_logs`(api) — 설정 문제는 critical(슈퍼관리자 대시보드 띠), 받는 사람 주소 없음, 같은 꼴은 한 서버에서 10분에 한 번. **메일 자체는 여전히 나가지 않는다**(도메인 인증·`MAIL_FROM` 교체는 사용자 몫).
- 실행기 호출 14:28~14:32 KST 모두 200, 최근 60분 critical·error 0건(배포 뒤 아직 메일을 보낸 일이 없어 새 기록도 없음).
- **운영 실제 사용 시험(부서로 함께 쓰기, 0130, 2026-11-27 오후)**: 사용자 승인으로 관리자가 시험용 나만의 앱 '[시험] 부서로 함께 쓰기'를 만들어 '함께 쓰기' 탭에서 총무팀을 고름(PUT 200, 사람 공유 없음) → 홍길동(총무팀) '내 비서'에 '함께 쓰기 · 관리자님이 공유' 카드, 편집·지우기·부서 비서로·신청 단추 없음, 실행 화면 열림(AI는 부르지 않음), 홍길동으로 비서 설정 읽기·공유 목록 읽기는 403 → 관리자로 돌아와 카드 '지우기'로 지움(DELETE 200·목록에서 사라짐).

## 2026-11-27(낮): 사용자 관리 목록 — 좁은 화면에서 줄을 바꿔 단추 글자가 접히지 않게(0340) — 마이그레이션 없음

- 코드 배포 `dpl_EY6pPobiJ9ZCJpW8qtXQcSSMAdac`(커밋 `113b01b` + 문서 `a0b80b7`, 2026-11-27 13:49 KST, `main` fast-forward, 사용자 "운영반영"). 가지 Preview(`dpl_ECK7EnuyscrAmCuX19ujyfAweyBm`) Ready 뒤 `main`. 전체 시험 493파일 5,576개 통과, 운영 스키마 어긋남 없음.
- 되돌릴 때는 직전 `dpl_FGR9FXRKAPStDzsK3ubepvjTiT6p`(e17de41)로 promote.
- 운영 화면 확인에서 찾은 것 — 사이드바를 연 노트북(약 700px)에서 직원 줄의 단추 글자가 한 글자씩 세로로 접혔다. 줄·조작 칸 `flex-wrap`, 단추·표시 `whitespace-nowrap`.
- 실행기 호출 13:46~13:50 KST 모두 200, 최근 60분 critical·error 0건. 좁은 화면 모양은 브라우저로 아직 보지 않았다.

## 2026-11-27(오전 4): 함께 고치는 사람의 편집 창 — 공유 탭 숨김·공유 대상 id 빼기(0339) — 마이그레이션 없음

- 코드 배포 `dpl_FGR9FXRKAPStDzsK3ubepvjTiT6p`(커밋 `e17de41`, 2026-11-27 11:17 KST, `main` fast-forward, 사용자 "운영반영"). 가지 Preview(`dpl_CJ2JKhQsnFNzm8c8wvDZnhfLxbaJ`) Ready 뒤 `main`. 전체 시험 492파일 5,574개 통과(첫 실행에서 시험 DB를 함께 쓰는 `adoption-saved-minutes` 하나가 실패 — 단독·다시 실행 통과).
- 되돌릴 때는 직전 `dpl_GCmqBPkfaoio5DCy695B9jsE85bb`(5be4f5b)로 promote.
- **운영 실제 사용 시험(함께 쓰기·함께 고치기, 2026-11-27)**: 사용자가 만든 시험용 직원 홍길동(총무팀)과 관리자 두 계정으로 앱 안 브라우저에서 — 관리자가 시험용 나만의 앱 '[시험] 함께 쓰기 확인'을 만들어 홍길동에게 함께 쓰기(PUT 200) → 홍길동 화면 '내 비서'에 '함께 쓰기 · 관리자님이 공유', 편집·지우기·부서 비서로·신청 단추 없음, 실행 화면 열림, 빌더 주소는 막힘 → 관리자가 '함께 고치기' 켬(PUT 200) → 홍길동 카드에 편집 단추·'함께 고치기' 표시, 지우기·부서 비서로·신청은 여전히 없음. 이때 편집 창에 주인 전용 '함께 쓰기' 탭이 보여(서버는 403) 이 배포로 고쳤고, 배포 뒤 홍길동 편집 창의 탭이 설정·문서·양식·변경 기록뿐인 것을 확인했다. 부서로 함께 쓰기는 실제로 해 보지 않았다.
- 시험 중 사용자가 초대 주소(`8080`이 붙은 다른 주소)로 로그인을 거듭 시도해 그 주소가 30분 잠김(계정 없음 — 실제 홍길동 계정은 잠기지 않음, 로그인 기록·실패 기록 해시로 확인).
- 실행기 호출 11:15~11:19 KST 모두 200(heartbeat 11:15), 최근 60분 critical·error 0건.
- 시험 뒤 관리자로 돌아와 시험용 앱을 카드 '지우기'로 지웠다(DELETE 200·목록에서 사라짐) — 지우는 동안 단추가 '지우는 중…'으로 바뀌는 것(0337)도 운영에서 확인.

## 2026-11-27(오전 3): 직원 초대 화면 — 복사 실패 알림·메일 실패 까닭·취소 두 번 눌러 확인(0338) — 마이그레이션 없음

- 코드 배포 `dpl_GCmqBPkfaoio5DCy695B9jsE85bb`(커밋 `5be4f5b`, 2026-11-27 10:31 KST, `main` fast-forward, 사용자 "운영반영"). 사용자가 운영에서 시험용 직원을 초대하다 겪은 세 가지 — '복사'가 클립보드를 못 쓰는 브라우저에서 조용히 실패하고 링크가 잘려 옮길 수 없던 것, 메일 보내기 실패를 '설정되지 않음'으로 보이던 것, 초대 '취소'가 확인 창이 막힌 브라우저에서 반응이 없던 것. 가지 Preview(`dpl_8H2sGrukvmfXe8xuV4pRw48r6PTG`) Ready 뒤 `main`. 전체 시험 491파일 5,572개 통과.
- 되돌릴 때는 직전 `dpl_J1RfgZRYTG5gn2ChH4w8zmKqqJD1`(32d93d0)로 promote.
- 배포 뒤 앱 안 브라우저(관리자)로 초대 '취소'를 한 번 눌러 빨간 '취소 확인'으로 바뀌고 다른 곳을 누르면 되돌아오는 것을 확인(초대는 취소하지 않음). 실행기 호출 10:29~10:33 KST 모두 200(heartbeat 10:30), 최근 60분 critical·error 0건.
- **운영 메일이 모두 실패 중**(Vercel 로그 `[mailer] 발송 실패: … The gmail.com domain is not verified`) — `MAIL_FROM`이 인증하지 않은 gmail.com 주소라 Resend가 거절한다. 초대·비밀번호 찾기·임시 비밀번호·예산·앱 예약/일괄 실행·critical 알림 메일이 가지 않는다. 사용자가 Resend에서 도메인을 인증하고 `MAIL_FROM`을 그 도메인 주소로 바꿔야 한다(코드로는 못 고침).
- 보인 것(고치지 않음): 앱 안 브라우저 폭(약 700px)에서 사용자 관리 목록의 단추 글자가 세로로 접힌다.

## 2026-11-27(오전 2): 나만의 비서 지우는 중 표시·카드 단추 글자 접힘(0337) — 마이그레이션 없음

- 코드 배포 `dpl_J1RfgZRYTG5gn2ChH4w8zmKqqJD1`(커밋 `32d93d0`, 2026-11-27 10:01 KST, `main` fast-forward, 사용자 "운영반영"). 오전 운영 화면 확인에서 남긴 두 가지 — 지우는 몇 초 동안 단추를 '지우는 중…'으로 막기, 카드 단추 글자가 두 줄로 접히지 않게. 가지 Preview(`dpl_12TxSDpEFo55xW9SbqYT9hZ2XBLA`) Ready 뒤 `main`. 전체 시험 490파일 5,569개 통과.
- 되돌릴 때는 직전 `dpl_GmsPwksvnAQGEJ7jzN6wKnTGVNUE`(5ef3148)로 promote.
- 배포 뒤 확인: `/`·`/login`·`/chat`·`/api/system/maintenance`·`/api/branding` 200. 실행기 호출 10:02~10:06 KST 모두 200(heartbeat 10:05), 최근 60분 critical·error 0건. **바뀐 카드 모양은 보지 못했다** — 운영에 나만의 비서가 없다(시험용 앱은 오전에 지움).

## 2026-11-27(오전): 앱 결과 바로 보내기·나만의 비서 지우기 단추·안내 글 셋(0335·0336) — 마이그레이션 없음

- 코드 배포 `dpl_GmsPwksvnAQGEJ7jzN6wKnTGVNUE`(커밋 `5ef3148`, 2026-11-27 09:40 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `159a50e`(새벽 기록), 기능 커밋 — 실행이 끝나 넣은 앱 결과 보내기를 그 자리에서 한 번(`deliverNow`, 실패는 5분 실행기)(0335), 운영 화면 확인에서 찾은 것: 직원 화면에 나만의 비서·앱을 지울 단추가 없던 것(카드 '지우기')·SSO 인증 방식·API 키 app-runs·통계 기간의 안내 글(0336). 가지 Preview(`dpl_rZWqAqU2jNhfRhSxPfonHYtb33nF`) Ready 뒤 `main`. 배포 전 전체 시험 490파일 5,569개 통과·tsc 0.
- 되돌릴 때는 직전 `dpl_Gwr3YVDp1mM1V7GZoVguYXR2UnzN`(8df4d26)로 promote.
- **운영 화면 확인(2026-11-27, 앱 안 브라우저 — 사용자가 관리자로 로그인)**: 로그인 없이 기관 전용 로그인 두 곳·비밀번호 찾기·없는 공유 링크 정상. 관리자 '기관 정보'(예산 알림 이력·더 받을 주소·공유 자료함·SSO·API 키, API 8개 200), '사용량 통계'(앱 실행 현황 기간·CSV 단추) 정상. 사용자 승인으로 시험용 나만의 앱 '[시험] 확인용 앱'을 만들어 실행 전 금액('많으면 약 84원')·편집 창 '함께 쓰기' 탭(부서 고르기 포함)을 확인했고, 배포 뒤 새 '지우기' 단추로 지웠다(DELETE 200·목록에서 사라짐). 지우기가 몇 초 걸리는 동안 화면에 진행 표시가 없다(남은 일). 함께 쓰기·문서함 문서 일괄 실행·실제 앱 실행·SSO 로그인·결과 바로 보내기는 실제로 해 보지 않았다.
- 배포 뒤 확인: `/`·`/login`·`/api/system/maintenance`·`/api/branding` 200, `/api/admin/app-overview`·`DELETE /api/agents/{uuid}` 인증 없이 401. 실행기 호출 09:43~09:47 KST 모두 200(heartbeat 09:45), 최근 60분 critical·error 0건.

## 2026-11-27(새벽): 실행 전 금액·멈춘 까닭·공유 대화의 고쳐 쓴 답·예산 알림 더 받을 주소·문서 좁히기 다시 찾기·고쳐 쓰기 이어지는 질문(0329~0334) — 0134·0135 운영 적용

- 코드 배포 `dpl_Gwr3YVDp1mM1V7GZoVguYXR2UnzN`(커밋 `8df4d26`, 2026-11-27 06:53 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `1202eb0`(밤 2 기록), `e1fb59a` 기능 — 입력형 앱 실행 화면의 '많으면 약 N원'(`POST /api/apps/estimate`)(0329), 앱 실행이 멈춘 까닭 코드·관리자 앱 실행 현황 '멈춘 까닭'(0134)(0330), 공유 대화의 '근거로 고쳐 쓴 답'(0331), 기관 예산 알림을 더 받을 주소(0135)(0332), '문서 좁히기'의 넓혀 다시 찾기(0333), 고쳐 쓰기의 이어지는 질문(0334). `8df4d26` 문서. 가지 Preview(`dpl_GK54DWyugMeJb9LTWcBq5QybWZZk`) Ready 뒤 `main`. 배포 전 전체 시험 488파일 5,563개 통과·tsc 0.
- 되돌릴 때는 직전 `dpl_9f8A1dBWkA5JK8safVVuPVSNzJLN`(fa181c0)로 promote — 0134는 같은 함수에 칸 하나 더, 0135는 칸 추가라 옛 코드도 돈다.
- 배포 전 운영 확인(읽기만): 마지막 적용 0133, `budget_alert_emails` 없음, `app_run_states_between`에 까닭 없음, RLS 꺼진 표 0. **0134 → 0135를 코드보다 먼저 적용**(`npm run db:migrate`, 2건 OK) → 다시 읽어 `organizations.budget_alert_emails`(text[] NOT NULL 기본 '{}')·5개 CHECK·함수에 까닭(anon 실행 권한 없음), RLS 꺼진 표 0, `npm run db:drift` 어긋남 없음.
- 배포 뒤 확인: `/`·`/login`·`/api/system/maintenance`·`/api/branding` 200, `/api/admin/budget-alerts` 403·`/api/admin/app-overview`·`POST /api/apps/estimate` 인증 없이 401, 없는 공유 링크 `/api/shared/{uuid}` 404(새 칸 조회가 오류 없이 돎). 실행기 호출 06:55~06:59 KST 모두 200(heartbeat 06:55), 최근 60분 critical·error 0건.
- **확인하지 못한 것**: 실제 모델·NODA·실제 앱 실행으로 금액·까닭·다시 찾기를 보지 않았다. 늘린 찾기 예산(4배)을 NODA가 받는지 모른다(받지 않으면 첫 결과로). 예산 알림 더 받을 주소로 실제 메일을 받아 보지 않았다. 화면은 브라우저로 눌러 보지 않았다.

## 2026-11-26(밤 2): 일괄 실행에 문서함 문서·공유 자료함 하위 부서·예산 알림 이력·앱 실행 현황 기간과 CSV(0325~0328) — 0131~0133 운영 적용

- 코드 배포 `dpl_9f8A1dBWkA5JK8safVVuPVSNzJLN`(커밋 `fa181c0`, 2026-11-26 22:17 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `ab15a9d`(밤 기록), `77fcde2` 기능 — 앱 일괄 실행이 실행 화면에서 고른 문서함 문서를 모든 줄에 함께 쓰고 줄마다 지금 근거 판으로(0131)(0325), 공유 자료함 '하위 부서도 함께'(0132)(0326), 관리자 '기관 정보'의 예산 알림 이력(마이그레이션 없음)(0327), 관리자 '앱 실행 현황'의 기간 고르기·CSV와 기관 통계 API `app-runs`의 `?from=&to=`(0133 `app_run_states_between`)(0328). `c8460a1` 문서. `fa181c0` 고침.
- **첫 가지 Preview(`dpl_8YhRNWyDwqpdTsvcH5CNrG4R8Hf5`)가 빌드 실패**: 앱 실행 현황 라우트가 `GET(request?: NextRequest)`로 첫 인자를 선택 인자로 두어 Next 타입 검사가 거절했다(`tsc`·시험은 통과). 첫 인자를 필수로 고치고, 라우트 처리기의 선택 첫 인자를 막는 시험(`tests/batch-0328.test.ts`)을 더해 `fa181c0`로 다시 올렸다 — Preview `dpl_4AjhnQKh7b3ugbSrsH1hY81ec4ib` Ready 뒤 `main`. 배포 전 전체 시험 482파일 5,543개 통과·tsc 0.
- 되돌릴 때는 직전 `dpl_9ySE6kWk3skE1aeoGmgrLvoUaXNq`(30627ef)로 promote — 0131·0132는 칸 추가, 0133은 새 함수라 옛 코드도 돈다.
- 배포 전 운영 확인(읽기만): 마지막 적용 0130, 두 칸·새 함수 없음, 일괄 실행·공유 자료함 0행, RLS 꺼진 표 0. **0131 → 0132 → 0133을 코드보다 먼저 적용**(`npm run db:migrate`, 3건 OK) → 다시 읽어 `app_batches.document_ids`(uuid[] NOT NULL 기본 '{}')·3개 CHECK·`library_shares.include_descendants`(boolean NOT NULL 기본 false)·`app_run_states_between`(네 인자, anon 실행 권한 없음, 옛 `app_run_states`도 남음), RLS 꺼진 표 0, `npm run db:drift` 어긋남 없음.
- 배포 뒤 확인: `/`·`/login`·`/api/system/maintenance`·`/api/branding` 200, `/api/admin/app-overview?from=…`·`/api/apps/batches`·`/api/v1/app-runs` 인증 없이 401, `/api/admin/budget-alerts`·`/api/admin/library-shares` 인증 없이 403. 실행기 호출 22:19~22:23 KST 모두 200(heartbeat 22:20), 최근 60분 critical·error 0건.
- **확인하지 못한 것**: 운영에 일괄 실행·공유 자료함·예산 알림 기록이 없어 실제 데이터로 보지 않았다. 일괄 실행 문서함 문서·하위 부서 판정은 실제 계정으로 해 보지 않았다. 네 화면은 브라우저로 눌러 보지 않았다.

## 2026-11-26(밤): 나만의 비서 함께 쓰기·함께 고치기·부서로 함께 쓰기·기관 SSO 호환 넓히기(0321~0324) — 0128~0130 운영 적용

- 코드 배포 `dpl_9ySE6kWk3skE1aeoGmgrLvoUaXNq`(커밋 `30627ef`, 2026-11-26 21:12 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `efb23c1`(저녁 기록), `ff3f78c` 기능 — 나만의 비서·앱을 같은 기관 동료에게 쓰기만 공유(0128)(0321), 줄마다 '함께 고치기'(0129, 지우기·공유·올리기·공식 신청은 주인만, 함께 고치는 비서는 저장에 판 번호)(0322), 부서와 하위 부서로 함께 쓰기(0130)(0323), 기관 SSO id_token·logout_token 서명 RS·PS·ES 256/384/512와 토큰 주소 `client_secret_basic`(발견 문서로 고름, 마이그레이션 없음)(0324). `30627ef` 문서. 가지 Preview(`workon-lcldpyyas`, `dpl_Hb5cuQpcsaHfHwKvv3WeHVs1yXjj`) Ready 뒤 `main`. 배포 전 전체 시험 478파일 5,518개 통과·tsc 0.
- 되돌릴 때는 직전 `dpl_5isz8i1AZcAXhaZaGwEYKBcz1fZc`(798829a)로 promote — 0128~0130은 칸 추가만이라 옛 코드도 돈다(공유 칸은 무시되어 공유받은 사람이 못 쓴다).
- 배포 전 운영 확인(읽기만): 마지막 적용 0127, `agents.shared_*` 칸 없음, 비서 42개(나만의 비서 0), RLS 꺼진 표 0. **0128 → 0129 → 0130을 코드보다 먼저 적용**(`npm run db:migrate`, 3건 OK) → 다시 읽어 칸 셋(uuid[] NOT NULL 기본 '{}')·CHECK 셋(20명·20곳·고치는 사람 ⊂ 쓰는 사람)·GIN 색인 둘, RLS 꺼진 표 0, `npm run db:drift` 어긋남 없음.
- 배포 뒤 확인: `/`·`/login`·`/api/system/maintenance`·`/api/branding` 200, `/api/agents?personal=true`·`GET`/`PUT /api/agents/{uuid}/shares` 인증 없이 401, `/api/agents/abc/shares` 404(id 꼴). 실행기 호출 21:14~21:18 KST 모두 200(heartbeat 21:15), 최근 60분 critical·error 0건.
- **확인하지 못한 것**: 함께 쓰기·함께 고치기·부서로 함께 쓰기를 실제 계정 둘로 해 보지 않았다(운영에 나만의 비서가 없다), 편집 창 '함께 쓰기' 탭은 브라우저로 눌러 보지 않았다. SSO 호환은 실제 계정 서비스(Okta·PS256 발급 서비스)로 로그인해 보지 않았다.

## 2026-11-26(저녁): 지난 판 원문 찾기·대화의 적용 기준일·결과 여러 곳에 보내기·자료함 내용 100,000자(0317~0320) — 0127 운영 적용

- 코드 배포 `dpl_5isz8i1AZcAXhaZaGwEYKBcz1fZc`(커밋 `798829a`, 2026-11-26 19:02 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `116b49b`(오후 2 기록), `0e9a688` 기능 — 업무 규정 확인이 과거 기준일에 시행 중이던 지난 판의 원본을 다시 읽어 질문 낱말 문단을 근거로(0317), 앱 결과를 첫 보낼 곳 말고 2곳까지 더(`deliverMore`)(0318), 대화 입력창 '적용 기준일'(미래는 시행 예정 새 판, 과거는 그날의 지난 판 원문 문단까지)(0319), 자료함 내용 찾기 100,000자(0127)(0320). `798829a` 문서. 가지 Preview(`workon-6gh03073c`, `dpl_CCqadKMK354h2NWLXZa6VLyj6hsa`) Ready 뒤 `main`. 배포 전 전체 시험 474파일 5,489개 통과·tsc 0.
- 되돌릴 때는 직전 `dpl_9c7uuDSZ65K4dUrbVGFMf1xg2k63`(bad9b17)로 promote — 0127은 CHECK 넓힘이라 옛 코드도 돈다(옛 코드는 20,000자까지만 담는다).
- 배포 전 운영 확인(읽기만): 마지막 적용 0126, 내용 CHECK 1~20,000자, 자료함 행 0, RLS 꺼진 표 0. **0127을 코드보다 먼저 적용**(`npm run db:migrate`, 1건 OK) → 다시 읽어 CHECK 1~100,000자, 다시 읽을 파일 0, RLS 꺼진 표 0, `npm run db:drift` 어긋남 없음.
- 배포 뒤 확인: `/login`·`/api/system/maintenance`·`/api/branding` 200, `/api/my-library`·`/api/apps/batches`·`POST /api/chat`(기준일 포함) 인증 없이 401. 실행기 호출 19:07~19:11 KST 모두 200(heartbeat 19:10), 최근 60분 critical·error 0건.
- **확인하지 못한 것**: 지난 판 원문 찾기·대화의 적용 기준일을 실제 문서·실제 모델로 해 보지 않았다(운영에 지난 판이 있는 비서 문서가 없다). 여러 곳에 보내기를 실제 받는 시스템으로 보내 보지 않았다. 입력창·빌더 화면은 브라우저로 눌러 보지 않았다.

## 2026-11-26(오후 2): 입력형 앱 데이터 표 계산 조회 단계·비서 데이터 파일 미리 읽어 두기(0315·0316) — 마이그레이션 없음

- 코드 배포 `dpl_9c7uuDSZ65K4dUrbVGFMf1xg2k63`(커밋 `bad9b17`, 2026-11-26 14:40 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `44e7dc0`(오후 기록), `d204310` 기능 — 입력형 앱 조회 단계 `data_table`(앱 비서 문서함의 표 파일로, AI는 계산 지시만·숫자는 표 합치기 엔진, 틀리면 한 번 더·안 되면 정보 공백)(0315), 데이터 파일의 표를 문서 id로 저장소 `data-extracts/`에 읽어 두고 5분 실행기가 두 개씩 미리 읽음·문서와 비서를 지우면 함께 지움(0316). `bad9b17` 문서. 가지 Preview(`workon-gdp2n6ei1`, `dpl_Hz3U3kdcEswDFraXciyFirnqRz4m`) Ready 뒤 `main`. 배포 전 전체 시험 470파일 5,466개 통과·tsc 0.
- 되돌릴 때는 직전 `dpl_9BXcwE2x9Ev7YZbDXbTb1J3yY4Ys`(5d9033c)로 promote — 마이그레이션이 없다. 읽어 둔 표(`data-extracts/`)는 옛 코드가 쓰지 않을 뿐 해가 없다.
- 배포 전 운영 확인(읽기만): 마지막 적용 0126, 적용할 마이그레이션 없음, 데이터 파일을 켠 비서 0, RLS 꺼진 표 0, `npm run db:drift` 어긋남 없음.
- 배포 뒤 확인: `/login`·`/api/system/maintenance`·`/api/branding` 200, `/api/apps/batches`·`/api/agents`·`/api/cron/app-schedules` 인증 없이 401. 실행기 호출 14:43~14:47 KST 모두 200(heartbeat 14:45 — 미리 읽어 두기가 함께 돈다), 최근 60분 critical·error 0건.
- **확인하지 못한 것**: 데이터 표 계산을 실제 Claude로 불러 보지 않았다. 운영에 데이터 파일을 켠 비서가 없어 읽어 두기·미리 읽기가 실제 저장소에 써지는 것은 보지 못했다. 빌더 화면은 브라우저로 눌러 보지 않았다.

## 2026-11-26(오후): SSO 세션 하나만 로그아웃·앱 사용량 예약·일괄 실행 500줄·웹 검색·비서 데이터 파일·일괄 실행 AI 채점과 사람 판정(0307~0314) — 0121~0126 운영 적용

- 코드 배포 `dpl_9BXcwE2x9Ev7YZbDXbTb1J3yY4Ys`(커밋 `5d9033c`, 2026-11-26 13:22 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `b15915c`(새벽 기록), `7a1f282` 기능 — sid가 온 back-channel 로그아웃은 그 세션 하나만 끝냄(`users.sso_ended_sessions`·`sso_sid_logout_at`·`sso_end_session`, 0121)(0307), 입력형 앱 실행 전 사용량 예약(`usage_reservations`·`usage_reserve`, 0122)(0308), 일괄 실행 500줄·일괄 실행 전용 실행기 셋까지 나란히(`/api/cron/app-batches`, 0123)(0309), 비서의 웹 검색(기관 전체 관리자가 켤 때만, 0124)(0310)과 앱 조회·조사 단계의 웹 검색(0311), 비서 문서함의 표 파일로 표 합치기(마이그레이션 없음)(0312), 일괄 실행 AI 채점(0125)(0313)·사람 판정과 맞대기(0126)(0314). `5d9033c` 문서. 가지 Preview(`workon-et6zawtp4`, `dpl_Fptzp8gcHqdk22H3tXtbQHYwqcjY`) Ready 뒤 `main`. 배포 전 전체 시험 468파일 5,445개 통과·tsc 0.
- 되돌릴 때는 직전 `dpl_5jaZxxUht9yYVK9oMZpiP15ULXmh`(0c785ee)로 promote — 0121~0126은 표·칸·함수 추가와 일괄 실행 줄 CHECK 넓힘이라 옛 코드도 돈다(옛 코드는 새 칸을 모르고 100줄 상한을 앱에서 본다).
- 배포 전 운영 확인(읽기만): 마지막 적용 0120, 새 칸·`usage_reservations`·함수 둘 없음, 일괄 실행 CHECK 셋(`app_batches_total_check`·`app_batch_items_position_check`·`organizations_app_batch_max_rows_check`)이 100까지 — 0123이 지우는 이름과 같음, 일괄 실행 줄 0, RLS 꺼진 표 0. **0121~0126을 코드보다 먼저 적용**(`npm run db:migrate`, 6건 OK) → 다시 읽어 칸·표·함수 둘 있음, CHECK 셋 500까지, RLS 꺼진 표 0, `npm run db:drift` 어긋남 없음(표·뷰 68·칸 868·함수 35).
- 배포 뒤 확인: `/login`·`/api/system/maintenance`·`/api/branding` 200, `/api/apps/batches`·`/api/admin/web-search`·`PATCH /api/apps/batches/{id}`(사람 판정)·`POST /api/cron/app-batches` 인증 없이 401, `/api/apps/batches/abc` 404. 실행기 호출 13:25~13:29 KST 모두 200(heartbeat 13:25), 최근 60분 critical·error 0건.
- **확인하지 못한 것**: SSO 세션 하나만 로그아웃을 실제 계정 서비스로 해 보지 않았다. 웹 검색·AI 채점을 실제 Anthropic 호출로 해 보지 않았다(운영에서 웹 검색을 켠 기관이 없다). 사용량 예약·일괄 실행 500줄·전용 실행기를 실제 수백 건으로 돌려 보지 않았다. 일괄 실행 화면(AI 채점 체크칸·줄별 결과·사람 판정)·비서 데이터 파일 설정·웹 검색 설정 화면을 브라우저로 눌러 보지 않았다.

## 2026-11-26(새벽): SSO sid 로그아웃·예약 시간대/5분 단위·앱 되돌아가기와 이어 실행·자료함 내용 채우기(0301~0306) — 0118~0120 운영 적용

- 코드 배포 `dpl_5jaZxxUht9yYVK9oMZpiP15ULXmh`(커밋 `0c785ee`, 2026-11-26 00:03 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `2bb0c1a`(밤 기록), `13b5d60` 기능 — 기관 SSO back-channel 로그아웃이 sid만 와도 받음(로그인 때 sid → 직원 `org_sso_sessions`, 0118)(0301), 앱 예약의 시간대(자주 쓰는 18개 + IANA 정식 이름, 서머타임)·5분 단위 시각(0119)(0302·0305), 앱 갈래의 되돌아가기(1~3번·한 실행 3번, 되돌아온 까닭을 참고 자료로)(0303), 자료함 내용 글을 5분 실행기가 사본에서 다시 읽어 채움(`content_checked_at`, 0120)(0304), 되돌아간 실행의 이어 실행(0306). `0c785ee` 문서. 가지 Preview(`workon-79bmwluno`, `dpl_F8QHL9CM9qvHX8jGcsRPj5k3u4nE`) Ready 뒤 `main`. 배포 전 전체 시험 460파일 5,317개 통과·tsc 0(이 PC는 WSL을 꺼야 메모리가 남는다 — 사용자 승인).
- 되돌릴 때는 직전 `dpl_4NQdKrM94aaw65tx1poU25tBj5jW`(d0c5516)로 promote — 0118~0120은 표·칸 추가와 예약 분 CHECK 넓힘이라 옛 코드도 돈다(옛 코드는 time_zone·content_checked_at을 모른다 — 기본값으로 돈다).
- 배포 전 운영 확인(읽기만): 마지막 적용 0117, `org_sso_sessions`·`time_zone`·`content_checked_at` 없음, 분 CHECK `(0, 30)`, 예약 행 0·자료함 행 0, RLS 꺼진 표 0. **0118~0120을 코드보다 먼저 적용**(`npm run db:migrate`, 3건 OK) → 다시 읽어 표(RLS 켜짐)·칸 둘·분 CHECK 5분 단위·시간대 꼴 CHECK 있음, RLS 꺼진 표 0, `npm run db:drift` 어긋남 없음.
- 배포 뒤 확인: `/login`·`/api/system/maintenance`·`/api/branding` 200, `/api/apps/schedules`·`/api/my-library` 인증 없이 401, `POST /api/sso/backchannel-logout` 틀린 토큰 400. 실행기 호출 00:06~00:10 KST 모두 200(heartbeat 00:10 — 자료함 내용 채우기가 함께 돈다), 최근 60분 critical·error 0건.
- **확인하지 못한 것**: SSO sid 로그아웃을 실제 계정 서비스로 해 보지 않았다(운영에 SSO 설정 행이 없다). 예약 시간대·5분 단위 화면, 앱 되돌아가기의 실제 모델 실행·빌더 화면을 브라우저로 눌러 보지 않았다.

## 2026-11-25(밤): 자료함 파일 내용으로 찾기(0300) — 0117 운영 적용

- 코드 배포 `dpl_4NQdKrM94aaw65tx1poU25tBj5jW`(커밋 `d0c5516`, 2026-11-25 21:04 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `0e6fc95`(저녁 기록), `56932be` 기능 — 담을 때 파일을 글로 읽어(첨부는 읽어 둔 내용, 만든 파일은 원본을 다시 읽음 — 스캔 PDF는 NODA로 보내지 않음) 앞 20,000자를 `content_text`에 두고, 자료함 찾기는 이름 + 내용을 이은 `search_text`(생성 칸)를 `ilike`로, 내용에서 맞으면 맞은 자리 앞뒤만 보임, 보내면 내용 글도 함께 감(0117). `d0c5516` 문서. 가지 Preview(`workon-bq6ki42q6`, `dpl_9gFb85iuUqtuXFqR9S7LEssnRx6a`) Ready 뒤 `main`. 배포 전 전체 시험 454파일 5,263개 통과·tsc 0.
- 되돌릴 때는 직전 `dpl_EwBwqn2YRBjjTVxBt1khfAq8vQYd`(c75306c)로 promote — 0117은 칸 추가라 옛 코드도 돈다.
- 배포 전 운영 확인(읽기만): 마지막 적용 0116, `content_text`·`search_text` 없음, 자료함 행 0, RLS 꺼진 표 0. **0117을 코드보다 먼저 적용**(`npm run db:migrate`, 1건 OK) → 다시 읽어 `content_text`·`search_text`(생성 칸 ALWAYS)·`my_library_files_content_text_check` 있음, RLS 꺼진 표 0, `npm run db:drift` 어긋남 없음.
- 배포 뒤 확인: `/login`·`/api/system/maintenance`·`/api/branding` 200, `/api/my-library?q=여비`·`/api/my-library/shares` 인증 없이 401. 실행기 호출 21:07~21:11 KST 모두 200(heartbeat 21:10), 최근 60분 critical·error 0건.
- **확인하지 못한 것**: 내용 찾기·맞은 자리 표시를 브라우저로 해 보지 않았다(운영 자료함에 아직 파일이 없다).

## 2026-11-25(저녁): 여러 부서만 골라 함께 쓰는 공유 자료함(0299) — 0116 운영 적용

- 코드 배포 `dpl_EwBwqn2YRBjjTVxBt1khfAq8vQYd`(커밋 `c75306c`, 2026-11-25 20:32 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `e67009d`(오후 3 기록), `deaab48` 기능 — 기관 전체 관리자가 '기관 정보' 공유 자료함 칸에서 이름·부서(1~50곳)를 골라 만들고(`/api/admin/library-shares`, 보안 로그 `library_share_changed`), 지금 소속 부서가 든 직원이 결과물 화면·'지난 파일'의 공유 자료함 탭으로 담고 다시 붙이고 다른 자료함과 주고받음(`share_id`, 요청마다 든 공유 자료함을 읽어 못 읽으면 503·고른 것이 밖이면 404). `c75306c` 문서. 가지 Preview(`workon-87jpxvak8`, `dpl_4aJYpyZs6QQvJgAmg9WrNGkXUFqz`) Ready 뒤 `main`. 배포 전 전체 시험 453파일 5,252개 통과·tsc 0.
- 되돌릴 때는 직전 `dpl_8dCgA7r6GEuNVu2pUWmW34pBHmX3`(e4be05d)로 promote — 0116은 표·칸 추가와 자리 CHECK 넓힘이라 옛 코드도 돈다.
- 배포 전 운영 확인(읽기만): 마지막 적용 0115, `share_id`·`library_shares`·`library_share_departments` 없음, 자료함 행 0, RLS 꺼진 표 0. **0116을 코드보다 먼저 적용**(`npm run db:migrate`, 1건 OK) → 다시 읽어 표 둘(RLS 켜짐)·`my_library_files.share_id` 있음, RLS 꺼진 표 0, `npm run db:drift` 어긋남 없음.
- 배포 뒤 확인: `/login`·`/api/system/maintenance`·`/api/branding` 200, `/api/my-library`·`/api/my-library/shares`·`/api/my-library?space=shared&share=…` 인증 없이 401, `/api/admin/library-shares` 인증 없이 403. 실행기 호출 20:35~20:39 KST 모두 200(heartbeat 20:35), 최근 60분 critical·error 0건.
- **확인하지 못한 것**: 공유 자료함 만들기·탭·담기·보내기를 브라우저로 눌러 보지 않았다(운영에 공유 자료함·자료함 파일이 아직 없다).

## 2026-11-25(오후 3): 여러 파일·폴더째 다른 자료함으로(0298) — 마이그레이션 없음

- 코드 배포 `dpl_8dCgA7r6GEuNVu2pUWmW34pBHmX3`(커밋 `e4be05d`, 2026-11-25 16:28 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `273aefd`(오후 2 기록), `9c94223` 기능 — `POST /api/my-library/transfer { ids | fromFolder }`(50개까지, 보내기 전에 권한·받는 자리 개수·폴더 수를 한꺼번에 봄, 폴더째면 구조 그대로, 도중 실패는 건너뛰고 목록으로), 자료함 화면 고르기 칸·고른 파일/폴더째 보내기. `e4be05d` 문서. 가지 Preview(`dpl_CRBM4jxhrVZVupwPME9Y1j56qsTb`) Ready 뒤 `main`. 배포 전 전체 시험 452파일 5,233개 통과·tsc 0.
- 되돌릴 때는 직전 `dpl_B5scAMybQM8wu8f7UQR4b6vPNjgJ`(b7a533f)로 promote.
- 배포 전 운영 확인(읽기만): 마지막 적용 0115, 적용할 마이그레이션 없음, 자료함 칸·CHECK(폴더 100자·자리 셋) 그대로, RLS 꺼진 표 0, `npm run db:drift` 어긋남 없음.
- 배포 뒤 확인: `/login`·`/api/system/maintenance`·`/api/branding` 200, `/api/my-library`·`POST /api/my-library/transfer`·`POST /api/my-library/{uuid}` 인증 없이 401, `GET /api/my-library/transfer` 405. 실행기 호출 16:31~16:35 KST 모두 200(heartbeat 16:35), 최근 60분 critical·error 0건.
- **확인하지 못한 것**: 고르기·폴더째 보내기를 브라우저로 눌러 보지 않았다(운영 자료함에 아직 파일이 없다).

## 2026-11-25(오후 2): 기관 SSO 그룹 → 관리자 역할(0297) — 0115 운영 적용

- 코드 배포 `dpl_B5scAMybQM8wu8f7UQR4b6vPNjgJ`(커밋 `b7a533f`, 2026-11-25 15:59 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `e8b3bdb`(오후 기록), `e598b01` 기능 — 관리자로 들일 그룹 값이 클레임에 든 일반 직원을 기관 계정 로그인 때 관리자로 올리고, 이 길로 올린 관리자(`users.role_from_sso`)가 그룹에서 빠지면 내림(못 내리면 로그인을 막음), 손으로 권한을 바꾸면 표시를 지움(0115). `b7a533f` 문서. 가지 Preview(`workon-hia7xpojz`, `dpl_4H6DcUcYqZENaep13JDxgTzLFo3n`) Ready 뒤 `main`. 배포 전 전체 시험 451파일 5,222개 통과·tsc 0.
- 되돌릴 때는 직전 `dpl_5YEpesarmv15RQv5AVm2mn3KhAC6`(fbc9aa6)로 promote — 0115는 칸 추가라 옛 코드도 돈다.
- 배포 전 운영 확인(읽기만): 마지막 적용 0114, `admin_groups`·`role_from_sso` 없음, SSO 설정 행 0, RLS 꺼진 표 0. **0115를 코드보다 먼저 적용**(`npm run db:migrate`, 1건 OK) → 다시 읽어 두 칸·`org_sso_providers_admin_groups_check`(20개·클레임 필요) 있음, `npm run db:drift` 어긋남 없음(표·뷰 64·칸 834·함수 33).
- 배포 뒤 확인: `/login`·`/api/system/maintenance`·`/api/branding` 200, 관리자 SSO 설정 인증 없이 403, `/api/sso/{없는 경로}/start` → `/signin/…?error=sso_unavailable`, 상태 없는 `/api/sso/callback` → `/login?error=sso_expired`, back-channel 틀린 토큰 400. 실행기 호출 16:02~16:06 KST 모두 200(heartbeat 16:05), 최근 60분 critical·error 0건.
- **확인하지 못한 것**: 실제 계정 서비스의 그룹으로 관리자 올리기·내리기를 해 보지 않았다(운영에 SSO 설정 행이 아직 없다). SSO 설정 화면의 새 칸을 브라우저로 눌러 보지 않았다.

## 2026-11-25(오후): 기관 SSO 그룹·함께 로그아웃·back-channel 로그아웃·자료함 확장(0290~0296) — 0110~0114 운영 적용

- 코드 배포 `dpl_5YEpesarmv15RQv5AVm2mn3KhAC6`(커밋 `fbc9aa6`, 2026-11-25 15:27 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `b2523fe`(아침 기록), `4972b73` 기능 — 기관 SSO 그룹 → 부서 맞추기(0110)(0290), 함께 로그아웃(RP-Initiated, 0111)(0291), 기관 자료함(0112)(0292), 자료함 여러 단계 폴더(0113)(0293)·폴더째 이름 바꾸기/옮기기(0294), 기관 SSO back-channel 로그아웃(0114 — `users.sso_logout_at`·`org_sso_subjects`, `POST /api/sso/backchannel-logout`)(0295), 자료함 사이 복사·옮기기(마이그레이션 없음)(0296). `fbc9aa6` 문서. 가지 Preview(`workon-mgkz2v219`, `dpl_DM1yseaZzgNzXhwEbsLEeqKf8U6q`) Ready 뒤 `main`. 배포 전 전체 시험 450파일 5,205개 통과·tsc 0.
- 되돌릴 때는 직전 `dpl_CnshvY8zUmcrkgU286TibSisFCmu`(580f63c)로 promote — 0110~0114는 추가·값 넓힘이라 옛 코드도 돈다.
- 배포 전 운영 확인(읽기만): 마지막 적용 0109, 새 칸·표 없음, `my_library_files_folder_check` 30자·`space_check` 둘, 자료함 행 0·SSO 설정 행 0, RLS 꺼진 표 0. **0110~0114를 코드보다 먼저 적용**(`npm run db:migrate`, 5건 OK) → 다시 읽어 `group_claim`·`group_mappings`·`single_logout`·`users.sso_logout_at`·`org_sso_subjects` 있음, 폴더 CHECK 100자, 자리 CHECK 셋(`organization`), RLS 꺼진 표 0, `npm run db:drift` 어긋남 없음(표·뷰 64·칸 832·함수 33).
- 배포 뒤 확인: `/login`·`/api/system/maintenance`·`/api/branding` 200, `/api/my-library` 인증 없이 401, 복사·옮기기(`POST /api/my-library/{uuid}`) 인증 없이 401·엉뚱한 id 404, 관리자 SSO 설정 403, `/api/sso/backchannel-logout` 토큰 없음·틀린 토큰 400(GET 405), `/api/sso/logout`·`/api/my-library/folders` GET 405. 실행기 호출 15:30~15:34 KST 모두 200(heartbeat 15:30), 최근 60분 critical·error 0건.
- **확인하지 못한 것**: SSO 그룹 맞추기·함께 로그아웃·back-channel 로그아웃을 실제 계정 서비스(Keycloak·Entra ID)로 해 보지 않았다(운영에 SSO 설정 행이 아직 없다). 기관 자료함·여러 단계 폴더·폴더째 옮기기·자료함 사이 복사/옮기기를 브라우저로 눌러 보지 않았다.

## 2026-11-25(아침): AI 조사 단계·기관 API 직원으로 묻기·기관 SSO 전용(0287~0289) — 0108·0109 운영 적용

- 코드 배포 `dpl_CnshvY8zUmcrkgU286TibSisFCmu`(커밋 `580f63c`, 2026-11-25 08:10 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `40cd8d8`(새벽 기록), `570da80` 기능 셋 — 입력형 앱의 AI 조사 단계(`research` — AI가 라운드마다 조회 도구·조회어를 정해 찾고 실패·근거 없음은 정보 공백, 마이그레이션 없음)(0287), 기관 API 키 범위 `chat_as_user` — `asUser`(직원 이메일)로 그 직원의 권한·한도·대화로 묻기(0108)(0288), 기관 SSO 전용 — 직원 비밀번호 로그인 끄기·비밀번호로 들어와 있던 직원 로그인은 미들웨어가 끝냄·관리자는 그대로(0109)(0289). `580f63c` 문서. 가지 Preview(`workon-d7cglud8f`, `dpl_8op8bMgDSFhRwxqX4bMBciNq4k4A`) Ready 뒤 `main`. 배포 전 전체 시험 5,117개 통과·tsc 0.
- 되돌릴 때는 직전 `dpl_FKSexBiXxdTiddZ1RsqwwCuXvL4o`(4768228)로 promote — 0108은 값만 넓힘·0109는 칸 추가라 옛 코드도 돈다.
- 배포 전 운영 확인(읽기만): 마지막 적용 0107, `org_sso_providers.sso_only` 없음·SSO 설정 행 0, `org_api_keys_scopes_check` 1~6개, RLS 꺼진 표 0. **0108·0109를 코드보다 먼저 적용**(`npm run db:migrate`, 2건 OK) → 다시 읽어 `sso_only` 칸·`org_sso_providers_sso_only_check`(`NOT sso_only OR enabled`)·범위 CHECK 1~7개(`chat_as_user`)·RLS 꺼진 표 0, `npm run db:drift` 어긋남 없음.
- 배포 뒤 확인: `/login`·`/signin/{없는 경로}`·`/api/system/maintenance`·`/api/branding` 200, 관리자 SSO 설정 인증 없이 403, `/api/v1/chat` 키 없이·틀린 키 401, `/api/sso/{없는 경로}/start` 302. 실행기 호출 08:12~08:16 KST 모두 200(heartbeat 08:15), 최근 60분 critical·error 0건.
- **확인하지 못한 것**: SSO 전용을 실제 계정 서비스로 켜서 직원 비밀번호 로그인이 막히고 열린 로그인이 끝나는지(운영에 SSO 설정 행이 아직 없다), 직원으로 묻기를 실제 키로 부르기, AI 조사 단계를 실제 앱으로 돌리기, 바뀐 화면(로그인·SSO 설정·키 만들기·앱 빌더)을 브라우저로 눌러 보기는 하지 않았다.

## 2026-11-25(새벽): 공개 링크 막기·답변 한글 파일·기관 API 문서/묻기·연동 조회·자료함·기관 SSO(0275~0286) — 0098~0107 운영 적용

- 코드 배포 `dpl_FKSexBiXxdTiddZ1RsqwwCuXvL4o`(커밋 `4768228`, 2026-11-25 00:44 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `6345287`(11-23 오후 2 기록), `97a0b0d` 기능 열둘 — 기관 전체 대화 공개 링크 막기(0098), 대화 답변 한글 파일, 기관 API 문서함 목록(0099)·문서 올리기(0100)·비서에게 묻기(0101)·문서 지우기(0104)·묻기 스트리밍·묻기 첨부(0105), 앱 조회 단계 '기관 연동 시스템 조회'(0102), 내 자료함(0103)·부서 자료함(0106), 기관 SSO(OIDC, 0107). `4768228` 문서. 기능이 같은 파일을 여럿 함께 고쳐 열둘을 한 커밋으로 묶었다. 가지 Preview(`workon-k3cgwev4n`, `dpl_7Ba8TLNvJi984usRXZpnutNiNEjQ`) Ready 뒤 `main`. 배포 전 전체 시험 440파일 5,079개 통과·tsc 0.
- 되돌릴 때는 직전 `dpl_DQmKFcPDJtkvvRh8YPWcrmC8zbbH`(9760427)로 promote — 마이그레이션 0098~0107은 추가만이라 옛 코드도 돈다(새 칸·표를 읽지 않음).
- 배포 전 운영 확인(읽기만): 마지막 적용 0097, 새 칸·표 없음, 바꿀 CHECK(`org_api_keys_scopes_check` 1~2개·`org_api_key_calls_endpoint_check` 여섯 값) 확인, RLS 꺼진 표 0·공개 키 표 권한 0. **0098~0107을 코드보다 먼저 적용**(`npm run db:migrate`, 10건 OK) → 다시 읽어 새 칸·표 있음·CHECK가 1~6개·`documents_delete`·`chat`·끝점 열셋으로 넓어짐·RLS 꺼진 표 0·공개 키 권한 0, `npm run db:drift` 어긋남 없음.
- 배포 뒤 확인: `/login`·`/signin/{없는 경로}`·`/api/branding` 200, 새 API는 인증 없이 401(`/api/my-library`·`/api/v1/chat`·`/api/v1/chat/attachments`·`upload-url`·`DELETE /api/v1/documents/{uuid}`·공개 링크 스위치)·관리자 SSO 설정 403, 엉뚱한 id 404, 틀린 키 401, `/api/sso/{없는 경로}/start` → `/signin/…?error=sso_unavailable`, 상태 없는 `/api/sso/callback` → `/login?error=sso_expired`. 실행기 호출 00:47~00:51 KST 모두 200(heartbeat 00:50), 최근 60분 critical·error 0건.
- **확인하지 못한 것**: 기관 SSO는 실제 계정 서비스(Entra ID·Keycloak)로 로그인해 보지 않았다(시험은 실제 RSA·EC 키로 서명한 id_token과 가짜 계정 서비스). 기관 API 문서 올리기·묻기 첨부의 실제 PUT, 묻기 스트리밍을 운영에서 흘려 받기, 연동 시스템 조회를 실제 기관 시스템으로 부르기, 새 화면(자료함·SSO 설정·공개 링크 스위치)을 브라우저로 눌러 보기는 하지 않았다.

## 2026-11-23(오후 2): 대화에서 태그로 문서 좁혀 찾기(0274) — 마이그레이션 없음

- 코드 배포 `dpl_DQmKFcPDJtkvvRh8YPWcrmC8zbbH`(커밋 `9760427`, 2026-11-23 16:27 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `64193be`(오후 기록), `9a5b362` 기능 — 문서 찾기가 켜진 비서의 입력창 위 '문서 좁히기'(태그 5개까지)로 고른 태그 문서에서만 근거를 찾는다(비서 보관함만 예산 두 배로 찾은 뒤 거름·공통 자료실 뺌·모델에는 남긴 블록만·남는 것이 없으면 그렇다고 답하게·답변 행 `doc_tags`), `GET /api/agents/[id]/document-tags`(쓸 수 있는 사람만, 태그와 문서 수만), 요청 `doc_tags`가 틀리면 400. `9760427` 문서. 가지 Preview(`workon-5hapo4em3`, `dpl_3nj72eYHeXjnrePkw1BSaurRZxXT`) Ready 뒤 `main`. 배포 전 전체 시험 428파일 4,921개 통과·tsc 0.
- 되돌릴 때는 직전 `dpl_8UJ4QdQvGGjUDiPjirSeVRiEejz5`(4196a01)로 promote.
- 배포 전 운영 확인(읽기만): `documents.tags`·`retired_at`·`noda_status`·`agent_id` 있음, RLS 꺼진 표 0·공개 키 표 권한 0·마지막 적용 마이그레이션 0097. **운영에는 아직 태그가 붙은 읽힌 문서가 0개** — 관리자가 문서에 태그를 붙이기 전까지 '문서 좁히기' 줄은 보이지 않는다(태그가 없으면 그리지 않음 — 의도).
- 배포 뒤 확인: `/login`·`/api/system/maintenance`·`/api/branding` 200, 새 `document-tags` uuid id는 인증 401·엉뚱한 id는 미들웨어 404, `/api/chat`(doc_tags 실음) 인증 없이 401. 실행기 호출 16:30~16:34 KST 모두 200(heartbeat 16:30), 최근 24시간 critical 0건·20분 warning 이상 0건. 화면은 브라우저로 눌러 보지 않았다(태그 붙은 문서가 없어 운영에서도 아직 볼 수 없음).

## 2026-11-23(오후): 깨진 요청 400·엉뚱한 id 404·환경 변수·늦은 응답·두 번 누름(0269~0273) — 마이그레이션 없음

- 코드 배포 `dpl_8UJ4QdQvGGjUDiPjirSeVRiEejz5`(커밋 `4196a01`, 2026-11-23 14:35 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `c0164de`(낮 기록), `b5991ac` 다섯 묶음 — 깨진 요청 몸을 500 대신 400(라우트 열셋, `readJsonObject`)(0269), 주소의 id 자리가 uuid 꼴이 아니면 미들웨어가 404(`api-route-ids.ts` 라우트 214개 목록 — 예전엔 DB 22P02 거절이 읽기 실패로 잡혀 503)·시험 DB 경합으로 가끔 실패하던 0090 시험 안정화(0270), 슈퍼관리자 라우트 여섯의 환경 변수를 config.ts로(0271), 늦게 온 앞 응답이 새 결과를 덮던 화면 여덟(`latestGate`)(0272), 처리 중에도 열려 있던 조작 단추(`useInFlight`)(0273). `d64b1b5` 문서, `4196a01` 줄바꿈 정리(편집 도구가 넣은 `\r\r\n` 때문에 글 파일로 인식되지 않고 커밋된 파일 아홉을 되돌림 — 내용 같음). 가지 Preview(`workon-b6b0adjzs`, `dpl_7hvQ4reAHw1fSKgWv6DstknU4A6D`) Ready 뒤 `main`. 배포 전 전체 시험 427파일 4,907개 통과·tsc 0.
- 되돌릴 때는 직전 `dpl_7ySutAaN8ZPH9UiHwbaceqLhhb3s`(f61bf18)로 promote.
- 배포 전 운영 확인(읽기만): 새 칸·표 없음, RLS 꺼진 표 0·공개 키 표 권한 0·마지막 적용 마이그레이션 0097.
- 배포 뒤 확인: `/login`·`/api/system/maintenance`·`/api/branding`·`/api/auth/session` 200, `/api/agents/abc`·`/api/super/organizations/not-an-id` 404 '찾을 수 없습니다'(바뀐 동작 — 미들웨어), uuid 꼴 id·고정 이름 `agents/personal`은 그대로 인증 401, 공유 열쇠는 라우트의 404, 슈퍼관리자 로그인에 깨진 몸 400(바뀐 동작). 실행기 호출 14:38~14:42 KST 모두 200(heartbeat 14:40), 최근 24시간 critical 0건·20분 warning 이상 0건. 바꾼 화면은 브라우저로 눌러 보지 않았다(시험·원본 확인만).

## 2026-11-23(낮): 읽기 실패를 '없음'으로 보이지 않기·조작 실패를 늘 알리기(0214~0268) — 마이그레이션 없음

- 코드 배포 `dpl_7ySutAaN8ZPH9UiHwbaceqLhhb3s`(커밋 `f61bf18`, 2026-11-23 12:03 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `c5a454e`(11-20 밤 기록), `82c4f05` 쉰다섯 묶음 — 서버: 저장소 '없음'과 '못 읽음'을 가름(`isStorageNotFound` — 예약·일괄 실행이 잠깐의 저장소 장애로 멈추지 않게), 부서 계통·접근 범위를 못 읽으면 503(`managedDepartmentIdsOr503` 라우트 17곳), 초대 차지·로그인 인증 서비스 장애를 실패로 세지 않음, 다른 비서 문서 찾기 단계·문서함 문서의 읽기 실패 503, 초대 미리보기 실패를 200 대신 400·404·410·503, 기관 로고 읽기 실패 503, 앱 실행 대화 제목을 읽기 실패로 덮지 않음, 공개 키로 표를 쓰던 죽은 금지어 함수 다섯 제거. 화면: 목록 읽기 실패를 '없습니다' 대신 '지금 불러오지 못했습니다'(`fetchOkJson`·`emptyListText` — 관리자·슈퍼관리자·직원 화면 수십 곳), 고르기 목록의 '불러오지 못함' 줄, 조작 오류 글 `actionErrorText`(화면 29곳 + 관리자 화면들), 던지지 않는 `requestJson`·`serverErrorText`(슈퍼관리자 계정 관리·API 키·계약·초대, 직원 가입). 재발 막는 시험: 화면의 `x instanceof Error ? x.message`, 실패를 200으로 답하는 API, 공개 키로 표를 부르는 코드. `f61bf18` 문서. 가지 Preview(`workon-eev2becnv`, `dpl_Ha9YHuwF3JSuoZMB29Syy28sQtfW`) Ready 뒤 `main`. 배포 전 전체 시험 422파일 4,880개 통과·tsc 0.
- 되돌릴 때는 직전 `dpl_4EhHLEFKs57KFnfj33EmsVrhbQHa`(22268d7)로 promote.
- 배포 전 운영 확인(읽기만): 새 칸·표 없음. 새 코드가 읽는 칸(`invitations.token`·`accepted_at`·`expires_at`, `conversations.title`, `organizations.logo_url`·`status`, `access_logs.department_id`, `agent_categories.name`, `chat_attachments.conversation_id`, `documents.tags`·`replaces_id`, `rag_eval_sets.name`, `org_api_keys.name` 등) 모두 있음. RLS 꺼진 표 0·공개 키 표 권한 0·마지막 적용 마이그레이션 0097.
- 배포 뒤 확인: `/login`·`/api/system/maintenance`·`/api/branding`·`/shared/…` 200, 초대 미리보기 토큰 없음 400·없는 초대 404(바뀐 동작), 기관 로고 잘못된 id 400·없는 기관 404, 인증 없는 `/api/agents`·슈퍼관리자 대시보드·실행기 401. 실행기 호출 12:07~12:11 KST 모두 200(heartbeat 12:10), 최근 24시간 critical 0건·20분 warning 이상 0건. 바꾼 화면은 브라우저로 눌러 보지 않았다(시험·원본 확인만).

## 2026-11-20(밤): 슈퍼관리자 숫자·감사·되돌리기·알림의 읽기 실패(0206~0213) — 마이그레이션 없음

- 코드 배포 `dpl_4EhHLEFKs57KFnfj33EmsVrhbQHa`(커밋 `22268d7`, 2026-11-20 20:35 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `9a25832`(낮 기록), `b706ac1` 여덟 묶음 — 슈퍼관리자 대시보드 토큰 한도·Top 5·요금제 분포(0206)와 나머지 숫자·차트·최근 기관/로그를 못 읽으면 '읽지 못함'(0207), 로그 관리 오류 수·계정 관리 이번 달 신규(0208), 감사 화면 직원 목록 읽기 실패 503·CSV는 받아 본 뒤 저장(0209), 공통 문서 지우기는 감사 기록 값을 못 읽으면 지우지 않음·API 키 화면 통계(0210), 비서 저장·앱 배포 뒤 다시 읽기 실패 503(0211), 되돌리기·일괄 실행 만들기 읽기 실패 503·규정 확인은 기관 유형을 못 읽으면 다시 시도(0212), 앱 결과 보내기 알림은 받는 사람을 못 읽으면 차지를 되돌림(0213). `22268d7` 문서. 가지 Preview(`workon-60vhb0cgh`) Ready 뒤 `main`. 배포 전 전체 시험 367파일 4,564개 통과·tsc 0.
- 되돌릴 때는 직전 `dpl_GdYysCAjynAb5YYrHxCq8UhNcUyY`(77f47c0)로 promote.
- 배포 전 운영 확인(읽기만): 새 칸·표 없음. 새 코드가 읽는 함수 `organization_chat_tokens`와 칸 `organizations.type`·`monthly_token_limit`·`plan`·`app_outbound_endpoints.failure_notified_at`·`app_outbound_deliveries.approval_notified_at`·`agent_history.snapshot`·`common_documents.usage_terms` 등 모두 있음. 확인 기다리는 보내기 0건.
- 배포 뒤 확인: `/login`·`/super/login`·`/api/system/maintenance`·`/api/branding` 200, 인증 없는 슈퍼관리자 대시보드·시스템 로그·계정·API 키·앱 일괄 실행·비서 되돌리기 401(관리자 감사 403·공지 빈 목록 — 원래 그렇다). 실행기 호출 20:37~20:41 KST 모두 200(heartbeat 20:40), 최근 24시간 critical 0건·20분 warning 이상 0건. 바꾼 화면은 브라우저로 눌러 보지 않았다(시험·원본 확인만).

## 2026-11-20(낮): 읽기 실패를 '없음'으로 보이지 않기·멈춘 기관의 나머지 길(0187~0205) — 마이그레이션 없음

- 코드 배포 `dpl_GdYysCAjynAb5YYrHxCq8UhNcUyY`(커밋 `77f47c0`, 2026-11-20 14:11 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `835418f`(밤 2 기록), `92dcab8` 열아홉 묶음 — API 키 검증 셋 판정·저장한 시스템 키를 서버가 풀어 확인(0187), 슈퍼관리자 예상 비용을 모든 활동의 원가로(0188), 기한 지난 활성 계약 표시(0189), 정지·종료한 기관에 가입 막기·도메인 가입은 소속 먼저(0190·0191), 비서·요청자 범위 읽기 실패 503 — `actorScopeOr503` 라우트 38곳(0192·0193·0199), 즐겨찾기 읽기 실패에 덮어쓰지 않음·행 잠그는 DB 함수(0194·0195), 쓰지 않던 `POST /api/conversations` 지움(0196), 공지 띠 기관 읽기 실패 503(0197), 브랜딩 읽기 실패를 기본값으로 꾸미지 않음(0198), 종료 기관 문서 올리기 안내·기관 통계 API 403(0200), 멈춘 기관의 예약은 넘김(0201)·연동 호출은 차지 전 403(0202)·직원 목록이 까닭을 가름(0203), 이용통계 이름 사전·문서 붙이기·지우기 읽기 실패 503(0204), 일괄 실행 결과 엑셀이 보낸 기록·앱을 못 읽으면 503(0205). `77f47c0` 문서. 가지 Preview(`workon-khc4rx60p`) Ready 뒤 `main`. 배포 전 전체 시험 359파일 4,527개 통과·tsc 0.
- 되돌릴 때는 직전 `dpl_5wWJuXLMqTCdoVDp5CVK6ekg6mcP`(f54b260)로 promote.
- 배포 전 운영 확인(읽기만): 새 칸·표 없음. 새 코드가 쓰는 함수 `set_user_app_favorite`(0042)·`organization_chat_tokens`·`user_spend_krw`·`department_spend_krw`와 칸 `organizations.status`·`allowed_ips`·`app_webhooks_disabled_at`·`app_schedules_disabled_at`·`app_outbound_deliveries.receipt_ref` 모두 있음. 운영 기관 2곳 모두 활성(이번 배포로 막히는 기관 없음), 기한 지난 활성 계약 0건.
- 배포 뒤 확인: `/login`·`/super/login`·`/api/system/maintenance`·`/api/branding` 200, 인증 없는 앱 이력·예약·연동·일괄 실행 엑셀·기관 통계 API·슈퍼관리자 대시보드 401(관리자 이용통계 403·공지 빈 목록 — 원래 그렇다). 실행기 호출 14:12~14:16 KST 모두 200(heartbeat 14:15), 최근 24시간 critical 0건·20분 warning 이상 0건. 바꾼 화면은 브라우저로 눌러 보지 않았다(시험·원본 확인만).

## 2026-11-19(밤 2): 대리 접근은 최상위 부서의 관리자부터·읽기 실패 503 — 마이그레이션 없음

- 코드 배포 `dpl_5wWJuXLMqTCdoVDp5CVK6ekg6mcP`(커밋 `f54b260`, 2026-11-19 21:14 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `71eaadc`(밤 기록), `637d6ed` 대리 접근이 가장 먼저 만든 관리자(5명 중)로 들어가 하위 부서 관리자면 그 부서 아래만 보이던 것 — `pickImpersonationTarget`(`src/lib/impersonation-target.ts`)이 최상위 부서의 관리자부터, 없으면 하위 부서 관리자로 들어가되 응답 `warning`·`data.wholeOrganization`(화면이 알림), 부서·관리자 읽기 실패는 '없습니다'(404) 대신 503(토큰 없음), 후보 200명까지. `f54b260` 문서. 가지 Preview(`workon-drg83btjb`) Ready 뒤 `main`. 배포 전 전체 시험 340파일 4,423개 통과·tsc 0.
- 되돌릴 때는 직전 `dpl_C4A8mVLNEsSx3gdWtzTabSN2CjBp`(c29e946)로 promote.
- 배포 전 운영 확인(읽기만): 새 칸·표 없음. 운영 기관 2곳 모두 활성 관리자가 한 명이고 최상위 부서 소속 — 예전과 같은 관리자로 들어간다(이번 배포로 바뀌는 대리 접근 없음).
- 배포 뒤 확인: `/login`·`/super/login`·`/api/system/maintenance`·`/api/branding` 200, 인증 없는 대리 접근·기관 목록 401. 업무 작업자·실행기 호출 21:17~21:21 KST 모두 200(실행기 heartbeat 21:20), 최근 24시간 critical 0건·20분 warning 이상 0건. 대리 접근은 실제로 눌러 보지 않았다(시험·원본 확인만).

## 2026-11-19(밤): 슈퍼관리자 기관 화면의 종료 상태 표시·정지 단추 확인 — 마이그레이션 없음

- 코드 배포 `dpl_C4A8mVLNEsSx3gdWtzTabSN2CjBp`(커밋 `c29e946`, 2026-11-19 20:52 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `e046f88`(저녁 2 기록), `7afb6e4` 기관 목록·상세가 '기관 종료'한 기관을 '활성'으로 보이던 것 — 상태 이름 `orgStatusLabel`(체험·활성·정지·종료, `src/lib/org-status.ts`), 목록 상태 거르기에 체험·종료, 대시보드 '정지·종료 N개'(`STOPPED_ORG_STATUSES`), 정지 단추 셋(목록·상세 위험 구역·사용량 초과 '서비스 정지')은 먼저 묻고(`orgSuspendConfirmText`) `requestOrgStatusChange`로 보내 실패·계약 경고를 알림(예전엔 응답을 보지 않거나 실패해도 말이 없었다), 기관 목록을 못 읽으면 '등록된 기관이 없습니다' 대신 그렇다고. `c29e946` 문서. 가지 Preview(`workon-dkuutpc1w`) Ready 뒤 `main`. 배포 전 전체 시험 339파일 4,415개 통과·tsc 0(시험 DB 폴더가 임시 폴더 정리로 깨져 다시 만든 뒤).
- 되돌릴 때는 직전 `dpl_AhJ9rXZTvLvazc2zD9Jun33QiJ7m`(0cb3bfb)로 promote.
- 배포 전 운영 확인: 새 칸·표 없음(화면·대시보드 세기만 바뀜).
- 배포 뒤 확인: `/login`·`/super/login`·`/api/system/maintenance`·`/api/branding` 200, 인증 없는 기관 목록·대시보드·사용량·기관 상태 바꾸기 401. 업무 작업자·실행기 호출 20:57~21:01 KST 모두 200(실행기 heartbeat 21:00), 최근 24시간 critical 0건·20분 warning 이상 0건. 바꾼 화면은 브라우저로 눌러 보지 않았다(시험·원본 확인만). 문서 올리기 거절 문구는 종료한 기관에도 '정지되어…' 그대로.

## 2026-11-19(저녁 2): 슈퍼관리자 새 기관 등록의 입력 검사·계약 저장 실패 알림 — 마이그레이션 없음

- 코드 배포 `dpl_AhJ9rXZTvLvazc2zD9Jun33QiJ7m`(커밋 `0cb3bfb`, 2026-11-19 18:03 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `bf8be46`(저녁 기록), `438035a` 새 기관 등록 입력을 아무것도 만들기 전에 검사 `parseOrgCreateInput`(기관명·로그인 경로·관리자 이메일·유형·요금제·날짜·한도·이용료 1억 원 미만·메모 — 틀리면 400, 예전엔 틀린 날짜가 기관을 만든 뒤 던져 반쪽 기관 500), 계약 저장 실패는 `org_contract_create` 경고(예전엔 `console.warn`뿐), 기관 목록 예비 길의 읽기 실패는 500·숫자 아닌 page·limit은 기본값, 등록 화면은 실패 응답을 알림. `0cb3bfb` 문서. 가지 Preview(`workon-cr9cunsxl`) Ready 뒤 `main`. 배포 전 전체 시험 338파일 4,405개 통과·tsc 0.
- 되돌릴 때는 직전 `dpl_8aoZ8eqH6LQnd6iV3uKGmtP84ekr`(8bd886d)로 promote.
- 배포 전 운영 확인: 새 칸·표 없음.
- 배포 뒤 확인: `/login`·`/super/login`·`/api/system/maintenance`·`/api/branding` 200, 인증 없는 기관 목록·등록 401. 업무 작업자·실행기 호출 18:05~18:07 KST 모두 200, 최근 24시간 critical 0건·20분 warning 이상 0건. 등록 화면은 브라우저로 눌러 보지 않았다(시험·원본 확인만). 등록 화면의 요금제 프리셋 숫자가 `plans.ts`와 다른 것은 그대로(가격 결정 필요).

## 2026-11-19(저녁): '기관 종료'한 기관을 정지처럼 막기·종료할 때 계약 해지 — 마이그레이션 없음

- 코드 배포 `dpl_8aoZ8eqH6LQnd6iV3uKGmtP84ekr`(커밋 `8bd886d`, 2026-11-19 17:14 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `cdd41bf`(오후 기록), `c1e6c7c` 대화 한도·문서 올리기·예산 알림이 정지(`suspended`)만 보아 종료(`terminated`)한 기관의 직원이 AI를 계속 쓰던 것 — 판정 한 곳 `isStoppedOrgStatus`(`src/lib/org-status.ts`), 종료면 `org_terminated`·'기관 이용이 종료되었습니다', 기관 종료도 정지처럼 active 계약 해지(실패면 `contract_cancel_after_org_terminate` 경고), 기관 PATCH의 깨진 요청·상태 값·메모(1,000자, 빈 글은 지움) 400·못 읽으면 503·없으면 404(GET도). `8bd886d` 문서. 가지 Preview(`workon-ou4q13h67`) Ready 뒤 `main`. 배포 전 전체 시험 337파일 4,397개 통과·tsc 0.
- 되돌릴 때는 직전 `dpl_BoeE8gAMWRQrTs8SzyCo13W1ASWR`(f6444a6)로 promote.
- 배포 전 운영 확인(읽기만): 새 칸·표 없음. 기관 2곳 모두 `active` — 종료·정지 기관이 없어 이번 배포로 막히는 기관 없음, 멈춘 기관의 active 계약 0.
- 배포 뒤 확인: `/login`·`/super/login`·`/api/system/maintenance`·`/api/branding` 200, 인증 없는 기관 조회·고치기·대화 401. 업무 작업자·실행기 호출 17:19~17:21 KST 모두 200, 최근 24시간 critical 0건·20분 warning 이상 0건. 슈퍼관리자 화면은 브라우저로 눌러 보지 않았다(시험·원본 확인만). 문서 올리기 거절 문구는 종료한 기관에도 '정지되어…' 그대로.

## 2026-11-19(오후): 슈퍼관리자 공지의 만료일·입력 검사·발행 시각 — 마이그레이션 없음

- 코드 배포 `dpl_BoeE8gAMWRQrTs8SzyCo13W1ASWR`(커밋 `f6444a6`, 2026-11-19 15:31 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `c7a2701`(낮 3 기록), `a81f3f4` 공지 만들기·고치기 입력 검사 `parseNoticeInput`(만료일은 그날 한국 23:59:59까지 — 예전엔 그날 UTC 0시 = 한국 오전 9시에 내려감, 중요도 셋·대상 둘만, '특정 기관'은 기관 하나 이상, 기관 id는 uuid, 제목 200자·본문 20,000자 — 틀리면 400), 발행 시각은 새로 발행할 때만·발행 취소는 비움, 고치기·지우기는 없으면 404·못 읽으면 503, 화면은 만료일을 한국 날짜로 읽고 발행·삭제·저장 실패를 알림. `f6444a6` 문서. 가지 Preview(`workon-oejy61glv`) Ready 뒤 `main`. 배포 전 전체 시험 336파일 4,387개 통과·tsc 0.
- 되돌릴 때는 직전 `dpl_CjcKFLYS28gS6RUXraE3ipXzq9NE`(a142e9c)로 promote.
- 배포 전 운영 확인: 새 칸·표 없음.
- 배포 뒤 확인: `/login`·`/super/login`·`/api/system/maintenance` 200, 인증 없는 공지 목록·만들기 401. 업무 작업자·실행기 호출 15:34~15:36 KST 모두 200, 최근 24시간 critical 0건·20분 warning 이상 0건. 이미 저장된 공지의 만료 시각은 바꾸지 않았다(다시 저장하면 하루 끝으로). 공지 화면은 브라우저로 눌러 보지 않았다(시험·원본 확인만).

## 2026-11-19(낮 3): 계약 갱신·해지의 입력 검사·끝난 계약 — 마이그레이션 없음

- 코드 배포 `dpl_CjcKFLYS28gS6RUXraE3ipXzq9NE`(커밋 `a142e9c`, 2026-11-19 13:53 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `116a33a`(낮 2 기록), `84448e2` 계약 갱신·해지(`PATCH /api/super/contracts/[id]`) 입력 검사 `parseContractPatch`(상태는 해지만·요금제 표 안만·이용료 0~99,999,999 정수·날짜·메모·연간 예산·경고 비율 1~100 정수 — 틀리면 400), 새 계약의 월 이용료 상한도 99,999,999(price_per_month numeric(10,2)), 계약을 못 읽으면 503·없으면 404·종료일이 시작일보다 앞서면 400, 이미 끝난 계약 해지 409(기관 정지 안 함), 요금제 변경은 계약 행 한도도 맞추고 기관 한도는 지금 계약일 때만, 갱신 창은 빈 메모를 보내지 않음·실패 이유 표시. `a142e9c` 문서. 가지 Preview(`workon-eksln2mgh`) Ready 뒤 `main`. 배포 전 전체 시험 335파일 4,375개 통과·tsc 0.
- 되돌릴 때는 직전 `dpl_AunQ48ZvbNSp2mp2AeAAyS3KWPTS`(4e5def0)로 promote.
- 배포 전 운영 확인: 새 칸·표 없음(계약 행 한도 칸은 계약 만들기가 이미 쓰는 칸).
- 배포 뒤 확인: `/login`·`/super/login`·`/api/system/maintenance`·`/api/branding` 200, 인증 없는 계약 목록·계약 바꾸기 401. 업무 작업자·실행기 호출 13:59~14:01 KST 모두 200, 최근 24시간 critical 0건·20분 warning 이상 0건. 계약 화면은 브라우저로 눌러 보지 않았다(시험·원본 확인만).

## 2026-11-19(낮 2): 슈퍼관리자 기관 상세 탭·API 키·업무 화면 설정의 읽기 실패 — 마이그레이션 없음

- 코드 배포 `dpl_AunQ48ZvbNSp2mp2AeAAyS3KWPTS`(커밋 `4e5def0`, 2026-11-19 13:28 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `180d7c6`(낮 기록), `3553696` 기관 사용자·초대 링크는 부서를 못 읽으면 503(빈 목록이 아님)·사용자 탭 부서는 쪽마다 끝까지, 기관·시스템 API 키는 키를 못 읽으면 503·풀지 못하는 암호문은 '(풀지 못함)', 기관 API 키 저장은 깨진 요청·글이 아닌 키 400·앞뒤 공백 뗌, 업무 화면 설정은 기관을 못 읽으면 503·저장소 오류는 한국어 500, 화면은 실패를 따로 보이고 '보관 안 함'은 응답을 봄. `4e5def0` 문서. 가지 Preview(`workon-rad04r13g`) Ready 뒤 `main`. 배포 전 전체 시험 334파일 4,363개 통과·tsc 0.
- 되돌릴 때는 직전 `dpl_Dj63VYQG1U3XtMvRHvSyfNBmTtmk`(feb4afd)로 promote.
- 배포 전 운영 확인: 새 칸·표 없음.
- 배포 뒤 확인: `/login`·`/super/login`·`/api/system/maintenance`·`/api/branding` 200, 인증 없는 기관 사용자·초대 링크·API 키·시스템 API 키·업무 화면 설정 401. 업무 작업자·실행기 호출 13:29~13:31 KST 모두 200, 최근 24시간 critical 0건·20분 warning 이상 0건. 화면은 브라우저로 눌러 보지 않았다(시험·원본 확인만).

## 2026-11-19(낮): 슈퍼관리자 추가가 기존 계정을 덮어쓰지 않게·슈퍼관리자가 0명이 되지 않게 — 마이그레이션 없음

- 코드 배포 `dpl_Dj63VYQG1U3XtMvRHvSyfNBmTtmk`(커밋 `feb4afd`, 2026-11-19 12:51 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `db0bfda`(오전 기록), `a418ad2` 슈퍼관리자 추가 — 등록 여부를 못 읽으면 503·있으면 409·users는 insert로만·실패하면 이번에 만든 Auth 계정 지움·Auth 계정 찾기는 쪽마다 끝까지·비밀번호 바꾸기 실패 503(첫 설정도 같은 찾기), 슈퍼관리자 사용 중지 — `isActive` 꼴 검사·대상 없으면 404·끈 뒤 다시 세어 0명이면 되돌리고 409, 직원 계정 PATCH는 슈퍼관리자 계정을 받지 않음·전 값을 못 읽으면 503, 계정 화면은 응답을 보고 실패 문구. `feb4afd` 문서. 가지 Preview(`workon-5oi7n1gkw`) Ready 뒤 `main`. 배포 전 전체 시험 333파일 4,350개 통과·tsc 0.
- 되돌릴 때는 직전 `dpl_4cb9K1K1xGziF98ex2gFzKp2KHsJ`(9f619d5)로 promote.
- 배포 전 운영 확인: 새 칸·표 없음(`password_must_change`는 0093).
- 배포 뒤 확인: `/login`·`/super/login`·`/api/system/maintenance` 200, 인증 없는 슈퍼관리자 추가·사용 중지·직원 계정 PATCH 401. 업무 작업자·실행기 호출 12:54~12:56 KST 모두 200, 최근 24시간 critical 0건·20분 warning 이상 0건. 슈퍼관리자 계정 화면은 브라우저로 눌러 보지 않았다(시험·원본 확인만).

## 2026-11-19(오전): CSV 수식 막기·이력/일괄 실행 읽기 실패·대화 이름 바꾸기/지우기·기관 상세 새 계약 — 마이그레이션 없음

- 코드 배포 `dpl_4cb9K1K1xGziF98ex2gFzKp2KHsJ`(커밋 `9f619d5`, 2026-11-19 10:14 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `7e30ca7`(밤 11 기록), `88fc940` ① CSV 칸을 `csvCell`·`csvLine` 한 곳으로 — `=`·`+`·`-`·`@`·탭·CR로 시작하는 칸이 엑셀에서 수식으로 실행되던 것(감사 기록·이용통계·도입 현황·평가·직원 등록 결과·슈퍼관리자 로그·사용량, 직원 등록 결과는 쉼표가 든 이름이 칸을 밀던 것도) ② 이어지는 대화의 이력을 못 읽으면 답하지 않음(503 — 빈 이력으로 앞 대화 없이 답하던 것), 대화 준비의 비서·대화 읽기 실패와 일괄 실행 묶음·줄 읽기 실패도 '없음' 대신 503 ③ 대화 이름 바꾸기·지우기는 서버가 한 것만 화면에(실패해도 바뀐 척하던 것), 이름 1~100자, 남의·없는 대화 404·읽기 실패 503 ④ 슈퍼관리자 기관 상세의 '새 계약'이 계약 만들기로(요금제 이름만 바꾸고 계약이 바뀐 척하던 것), 계약 만들기는 표 밖 요금제·틀린 이용료·날짜를 지금 계약을 끝내기 전에 400. `9f619d5` 문서. 가지 Preview(`workon-hxjj367r8`) Ready 뒤 `main`. 배포 전 전체 시험 331파일 4,325개 통과·tsc 0.
- 되돌릴 때는 직전 `dpl_3AnWpx8Xxc7mmEKnArJEQJM8TpgD`(741371b)로 promote.
- 배포 전 운영 확인: 새 칸·표 없음.
- 배포 뒤 확인: `/login`·`/super/login`·`/api/branding`·`/api/system/maintenance`·`/api/notices` 200, 인증 없는 계약 만들기·대화 열기 401. 업무 작업자·실행기 호출 10:19~10:21 KST 모두 200, 최근 24시간 critical 기록 없음·최근 20분 warning 이상 없음. 기관 상세 계약 창은 브라우저로 눌러 보지 않았다(시험·원본 확인만).

## 2026-11-18(밤 11): 양식·나만의 비서·앱 시험 판의 읽기 실패 — 마이그레이션 없음

- 코드 배포 `dpl_3AnWpx8Xxc7mmEKnArJEQJM8TpgD`(커밋 `741371b`, 2026-11-18 23:06 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `17c1daa`(밤 10 기록), `7776830` 비서 양식 더하기가 지금 양식을 못 읽으면 파일을 올리지도 저장하지도 않음(예전엔 빈 목록으로 보아 `template_ids`를 새 양식 하나로 덮어써 있던 양식이 모두 비서에서 빠졌다), 양식 목록·빼기의 읽기 실패 503, 나만의 비서 저장·앱 시험 판 저장·배포도 지금 값을 못 읽으면 503. `741371b` 문서. 가지 Preview(`workon-1wpah29jz`) Ready 뒤 `main`. 배포 전 전체 시험 327파일 4,282개 통과·tsc 0.
- 되돌릴 때는 직전 `dpl_AUKCRVfShdJWhyitHMU74ZKmma4n`(76ca53b)로 promote.
- 배포 전 운영 확인: 새 칸·표 없음.
- 배포 뒤 확인: `/login`·`/super/login`·`/api/branding`·`/api/system/maintenance`·`/api/notices`·`/apps` 200, 인증 없는 양식 목록·나만의 비서 저장·앱 시험 판 저장 401. 업무 작업자·실행기 호출 23:08~23:10 KST 모두 200, 최근 24시간 critical 0건·20분 warning 이상 0건. 실패 경로는 운영에서 일으킬 수 없어 시험으로 대신.

## 2026-11-18(밤 10): 관리자의 공개 링크 목록·중단 — 마이그레이션 없음

- 코드 배포 `dpl_AUKCRVfShdJWhyitHMU74ZKmma4n`(커밋 `76ca53b`, 2026-11-18 22:50 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `9d5a8d1`(밤 9 기록), `554909c` 관리자 설정 화면 '공개 링크로 공유 중인 대화'(`SharedLinksPanel`) + `GET /api/admin/shared-conversations`(관리 범위 부서의 공유 중인 대화 200건 — 누가·어느 부서·언제 공유했는지만, 제목·내용·링크 주소 없음, 못 읽으면 503) + `DELETE /api/admin/shared-conversations/[id]`(사유 5~300자, 관리 범위·공유 중일 때만, 주소와 `shared_at`을 버림, 보안 로그 `conversation_unshared_by_admin` high). `76ca53b` 문서. 새 라우트가 든 묶음이라 가지 Preview(`workon-1oyc5vdkd`) Ready를 먼저 본 뒤 `main`. 배포 전 전체 시험 326파일 4,274개 통과·tsc 0.
- 되돌릴 때는 직전 `dpl_DFS9DRhxSm5GbsBfx9s3RFx2CDwo`(6eadcf7)로 promote.
- 배포 전 운영 확인: 새 칸·표 없음(밤 9 확인에서 `conversations` 칸 확인, 공유 중인 대화 0 — 배포해도 목록은 비어 있다).
- 배포 뒤 확인: `/login`·`/super/login`·`/api/branding`·`/api/system/maintenance`·`/api/notices` 200, `/admin/settings`는 로그인으로 보냄, 인증 없는 `GET`·`DELETE /api/admin/shared-conversations` 403. 업무 작업자·실행기 호출 22:53~22:55 KST 모두 200, 최근 24시간 critical 0건·20분 warning 이상 0건. **새 패널이 든 설정 화면은 브라우저로 보지 못했다**(관리자 로그인 없음) — 배치는 사용자가 한 번 열어 확인.

## 2026-11-18(밤 9): 대화 공개 공유의 범위·기록 — 마이그레이션 없음

- 코드 배포 `dpl_DFS9DRhxSm5GbsBfx9s3RFx2CDwo`(커밋 `6eadcf7`, 2026-11-18 22:30 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `ab82251`(밤 8 기록), `23f2ffb` 대화 공개 공유 — 공유한 때(`conversations.metadata.shared_at`)까지의 메시지만 공개 조회에 보임(`messagesUntil`, 옛 공유는 전부), '공유 링크 복사'를 다시 누르면 같은 주소로 범위만 갱신, 공유·중단을 보안 로그에(`conversation_shared`·`conversation_unshared` — 대화 id만), 대화 주인의 계정이 사용 중지·탈퇴면 공개 조회 404(확인하지 못해도 404), 공개 응답은 정해 둔 칸만, 사이드바 안내. `6eadcf7` 문서. 가지 Preview(`workon-nrbk549lg`) Ready 뒤 `main`. 배포 전 전체 시험 325파일 4,263개 통과·tsc 0.
- 되돌릴 때는 직전 `dpl_sAUYewNmggAicGfuP8J9a38fJ4M5`(dcbf8c1)로 promote.
- 배포 전 운영 확인(읽기 전용): `conversations`에 코드가 쓰는 칸(`share_token`·`is_shared`·`metadata`·`user_id`·`department_id`)이 있음. 대화 14개 중 공유 중 0·토큰만 남은 대화 0·주인 없는 대화 0 — 옛 방식(전체가 보이는)으로 열려 있는 링크는 없다.
- 배포 뒤 확인: `/login`·`/super/login`·`/api/branding`·`/api/system/maintenance`·`/api/notices` 200, 없는 토큰의 공개 조회 `GET /api/shared/{token}` 404(공유 화면 껍데기는 200), 인증 없는 공유 시작·중단 401. 업무 작업자·실행기 호출 22:33~22:35 KST 모두 200, 최근 24시간 critical 0건·20분 warning 이상 0건. 실제로 공유해 범위가 잘리는 것은 운영에서 해 보지 못했다(로그인 없음·운영에 쓰지 않음) — 시험으로 대신.

## 2026-11-18(밤 8): 필터에 걸린 것의 보안 로그·카드번호·주민등록번호 꼴 — 마이그레이션 없음

- 코드 배포 `dpl_sAUYewNmggAicGfuP8J9a38fJ4M5`(커밋 `dcbf8c1`, 2026-11-18 22:14 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `24982af`(밤 7 기록), `23705c7` 대화 준비가 필터에 사람 id를 넘김(`actor.userId` — 예전 `undefined`라 대화에서 걸린 금지어·개인정보가 보안 로그에 한 번도 남지 않았다), 값을 한 번 더 보는 개인정보 규칙(`CHECKED_PATTERNS` — 붙여 쓰거나 띄어 쓴 카드번호는 발급사 첫 자리·Luhn, 띄어 쓴 주민등록번호는 날짜 꼴·뒤 첫 자리 1~8), 겹친 주민등록번호 규칙 하나로, 걸린 글 목록 겹침 없이, 감사 화면 상세 '개인정보 꼴 N곳'. `dcbf8c1` 문서. 가지 Preview(`workon-se7rcs0mv`) Ready 뒤 `main`. 배포 전 전체 시험 324파일 4,246개 통과·tsc 0.
- 되돌릴 때는 직전 `dpl_E2pcX6eQJyK4C8nGdW3HorkkbZCy`(f24e063)로 promote.
- 배포 전 운영 확인(읽기 전용): 보안 로그(`security_logs`) 0건 — 대화에서 걸린 것이 남은 적이 없다. 새 칸·표 없음.
- 배포 뒤 확인: `/login`·`/super/login`·`/api/branding`·`/api/system/maintenance`·`/api/notices` 200, `/admin/audit`는 로그인으로 보냄, 인증 없는 `POST /api/chat` 401·`GET /api/admin/audit-logs` 403. 업무 작업자·실행기 호출 22:13~22:15 KST 모두 200, 최근 24시간 critical 0건·20분 warning 이상 0건. 대화에서 실제로 걸려 보안 로그에 남는 것은 운영에서 해 보지 못했다(로그인 없음) — 시험으로 대신. 다음에 누가 금지어·개인정보에 걸리면 `security_logs`에 첫 줄이 생긴다.
- 그대로 둔 것(결정 필요): 긴 숫자 규칙이 나라장터 공고번호(`20261112345-00`)를 막는 것, 사업자등록번호 꼴(`123-45-67890`)을 막는 것.

## 2026-11-18(밤 7): 입력 필터의 읽기 실패·보이지 않는 글자·금지어 저장 — 마이그레이션 없음

- 코드 배포 `dpl_E2pcX6eQJyK4C8nGdW3HorkkbZCy`(커밋 `f24e063`, 2026-11-18 21:53 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `255bd2a`(밤 6 기록), `84376d3` 대화 입력 필터(`src/lib/filter.ts`·`forbidden-match.ts`) — 금지어를 읽지 못해도 개인정보 패턴 검사는 그대로(예전엔 함께 꺼짐), 금지어 검사만 건너뛰고 `system_logs`(error·security, 부서마다 10분에 한 번), 맞춰 볼 때 보이지 않는 서식 글자(`\p{Cf}`)를 금지어·글·개인정보 패턴 검사에서 뺌, 금지어 저장은 다듬어서 2~50자·설명 200자·부서마다 300개, 설정 화면은 켜고 끈 응답을 앞 값에 합침. `f24e063` 문서. 가지 Preview(`workon-pq5xwrgdi`) Ready 뒤 `main`. 배포 전 전체 시험 323파일 4,234개 통과·tsc 0.
- 되돌릴 때는 직전 `dpl_8Pphjv5nwFC6wwE6kzcQZZu6iMyH`(11b53f2)로 promote.
- 배포 전 운영 확인(읽기 전용): 금지어 6개(모두 켜짐), 한 글자 금지어 0·50자 넘는 금지어 0·보이지 않는 글자가 든 금지어 0, 부서마다 가장 많은 곳 2개 — 새 규칙에 걸리는 기존 금지어 없음.
- 배포 뒤 확인: `/login`·`/super/login`·`/api/branding`·`/api/system/maintenance`·`/api/notices` 200, `/admin/settings`는 로그인으로 보냄, 인증 없는 `GET`·`POST /api/forbidden-words`·`POST /api/chat` 401. 업무 작업자·실행기 호출 21:53~21:55 KST 모두 200, 최근 24시간 critical 0건·20분 warning 이상 0건. 대화에서 금지어·개인정보가 실제로 걸리는지는 운영에서 해 보지 못했다(로그인 없음) — 시험으로 대신.

## 2026-11-18(밤 6): 내 사용현황에 이번 달 부서 한도 — 마이그레이션 없음

- 코드 배포 `dpl_8Pphjv5nwFC6wwE6kzcQZZu6iMyH`(커밋 `11b53f2`, 2026-11-18 21:38 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `bcd75ae`(밤 5 기록), `d89e604` 내 사용현황(`/my/stats`)에 부서 월 한도 카드 — `myDepartmentBudget`(내 부서의 `monthly_budget_krw`와 `department_spend_krw`, 판정의 부서 부분과 같은 규칙·한국 시간 이번 달, 부서 합계만), 한도가 없으면 카드 없음·못 읽으면 `departmentBudgetUnknown`. `11b53f2` 문서. 가지 Preview(`workon-f6n6q9lwy`) Ready 뒤 `main`. 배포 전 전체 시험 322파일 4,216개 통과·tsc 0.
- 되돌릴 때는 직전 `dpl_2yrkLUa3M4EPoHNb7EAtDnxgQr62`(9e6068e)로 promote.
- 배포 전 운영 확인(읽기 전용): `department_spend_krw(uuid, timestamptz, timestamptz)`가 있고 `service_role`이 실행할 수 있으며 실제 호출이 값을 돌려줌. 부서 4개 중 부서 한도를 정한 곳 0·1인당 기본값을 정한 곳 0(당장 이 카드가 보이는 직원은 없다).
- 배포 뒤 확인: `/login`·`/super/login`·`/api/branding`·`/api/system/maintenance`·`/api/notices`·`/my/stats` 200, 인증 없는 `/api/my/stats` 401. 업무 작업자·실행기 호출 21:38~21:40 KST 모두 200, 최근 24시간 critical 0건·20분 warning 이상 0건. 카드가 실제로 보이는 모습은 확인하지 못했다(로그인 없음·운영에 부서 한도가 없음) — 시험으로 대신.

## 2026-11-18(밤 5): 본인 부서 옮기기 막기·관리자 지정/해제 단추 — 마이그레이션 없음

- 코드 배포 `dpl_2yrkLUa3M4EPoHNb7EAtDnxgQr62`(커밋 `9e6068e`, 2026-11-18 21:22 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `3c2bf98`(밤 4 기록), `c9fbd8a` 사용자 관리 — `PATCH /api/users/[id]`가 본인의 소속 부서 옮기기를 400으로 막음(옮기는 순간 관리 범위가 줄어 스스로 되돌릴 수 없다 — 같은 부서 다시 보내기·본인 한도는 그대로), 깨진 요청 400, `GET /api/users` 응답에 `me`, 화면은 본인 줄 '(나)'·부서 드롭다운 막기, **'관리자로 지정/관리자 해제' 단추**(본인·사용 중지 계정 제외, 확인 뒤 `role` — API는 있었지만 화면에 없었다). `9e6068e` 문서. 가지 Preview(`workon-ql5zzthj4`) Ready 뒤 `main`. 배포 전 전체 시험 321파일 4,209개 통과·tsc 0.
- 되돌릴 때는 직전 `dpl_49o5bixFccnvZZza3MZsrjcckDr9`(b21851d)로 promote.
- 배포 전 운영 확인: 새 칸·표 없음.
- 배포 뒤 확인: `/login`·`/super/login`·`/api/branding`·`/api/system/maintenance`·`/api/notices` 200, `/admin/users`는 로그인으로 보냄, 인증 없는 `GET /api/users`·`PATCH /api/users/{id}` 403. 업무 작업자·실행기 호출 21:23~21:25 KST 모두 200, 최근 24시간 critical 0건·20분 warning 이상 0건. **새 단추가 든 사용자 관리 화면은 브라우저로 보지 못했다**(관리자 로그인 없음) — 줄 배치는 사용자가 한 번 열어 확인.

## 2026-11-18(밤 4): 기관 업무 설정 권한·업무 현황 범위 — 마이그레이션 없음

- 코드 배포 `dpl_49o5bixFccnvZZza3MZsrjcckDr9`(커밋 `b21851d`, 2026-11-18 21:07 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `8483edc`(밤 3 기록), `fa048d3` 기관 업무 관리(`src/lib/work/admin.ts`) — 바꾸는 일 여섯(업무 켜고 끄기·기관 양식 등록·시험 생성·확인 기록·사용 중지·대화 양식 가져오기)은 기관 전체 관리자만(`requireWholeOrgWorkAdmin`, `WorkActor.managesWholeOrganization`), 보기는 관리자 누구나(양식 목록 `canManage`·화면은 단추를 막고 안내, 대화 비서의 양식 목록은 기관 전체 관리자에게만), 업무 현황은 관리 범위로(`workStats(org, since, departmentIds)` — Postgres 직결·Supabase 두 저장소). `b21851d` 문서. 가지 Preview(`workon-4631ktaop`) Ready 뒤 `main`. 배포 전 전체 시험 320파일 4,201개 통과·tsc 0.
- 되돌릴 때는 직전 `dpl_C2rRASFhYB8q2r5hT2RJCBhiVUGn`(37306a9)로 promote.
- 배포 전 운영 확인: 새 칸·표 없음(`work_tasks.department_id`는 저녁 확인에서 부서 외래 키로 확인, 활성 관리자 4명 모두 최상위 부서 소속 — 이번 변경으로 막히는 관리자 없음).
- 배포 뒤 확인: `/login`·`/super/login`·`/api/branding`·`/api/system/maintenance`·`/api/notices` 200, `/admin/work`는 로그인으로 보냄, 인증 없는 업무 관리 API 넷(목록 둘·현황·켜고 끄기) 403, 비밀값 없는 업무 작업자 401. 업무 작업자(1분)·실행기(5분) 호출 21:08~21:10 KST 모두 200, 최근 24시간 critical 0건·20분 warning 이상 0건. 업무 관리 화면은 운영에서 해 보지 못했다(관리자 로그인 없음·운영에 쓰지 않음) — 시험으로 대신.

## 2026-11-18(밤 3): 비서 공식 등록 신청·반려 기록 — 마이그레이션 없음

- 코드 배포 `dpl_C2rRASFhYB8q2r5hT2RJCBhiVUGn`(커밋 `37306a9`, 2026-11-18 20:50 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `34743d4`(밤 2 기록), `c268fde` 공식 등록 신청(`POST /api/agents/personal/[id]/request-approval`)·반려(`POST /api/admin/agents/[id]/reject`) — 신청(누가·어느 판·메모)과 반려(누가·사유)를 비서 변경 기록에(`agent_history` `kind: 'tier'`의 `detail.event` — `official_requested`·`official_rejected`, 기록 탭 문장 `describeHistoryItem`), 반려는 아직 승인 대기일 때만(`.eq('approval_status', 'pending')` — 바뀐 줄이 없으면 409, 예전엔 그 사이 승인된 비서의 상태를 '반려'로 덮었다), 반려 응답은 id·상태·사유만, 사유 500자·깨진 요청 400, 신청은 그 사이 지워졌으면 404. `37306a9` 문서. 가지 Preview(`workon-mlmlk9rjs`) Ready 뒤 `main`. 배포 전 전체 시험 319파일 4,185개 통과·tsc 0.
- 되돌릴 때는 직전 `dpl_77Wdbgq97AYnzQDe8ePJcDGJihPg`(8a4680a)로 promote.
- 배포 전 운영 확인(읽기 전용): `agent_history.kind` CHECK에 `tier`가 있고(판 번호 없는 종류라 사본 CHECK도 통과), 코드가 쓰는 칸이 모두 있음. 지우지 않은 비서 42개 모두 승인 상태 없음(NULL — 신청·반려가 한 번도 없었다), 변경 기록은 `migrated` 42·`settings` 3·`document_added` 2·`document_removed` 1.
- 배포 뒤 확인: `/login`·`/super/login`·`/api/branding`·`/api/system/maintenance`·`/api/notices` 200, `/admin/agents`는 로그인으로 보냄, 인증 없는 반려 403·신청 401. 실행기 호출 20:55 KST 200, 최근 24시간 critical 0건·20분 warning 이상 0건. 신청·반려는 운영에서 해 보지 못했다(로그인 없음·운영에 쓰지 않음) — 시험으로 대신.

## 2026-11-18(밤 2): 기관 정보 저장 응답·접속 허용 IP 변경 기록 — 마이그레이션 없음

- 코드 배포 `dpl_77Wdbgq97AYnzQDe8ePJcDGJihPg`(커밋 `8a4680a`, 2026-11-18 20:33 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `4132125`(밤 기록), `2766a87` 기관 정보 저장(`PATCH /api/admin/organization`) — 저장 응답을 조회와 같은 칸으로(`organizationPayload`·`ORG_COLUMNS` — 예전 응답에는 `allowed_ips`·`currentIp`·`availableModels`가 없어 저장 뒤 IP 칸이 비고 모델 목록이 사라졌고, 그대로 한 번 더 저장하면 접속 허용 IP가 지워졌다), 화면은 응답을 앞 값에 합침, 접속 허용 IP 변경 `org_access_ips_changed`(high·전후 목록)·기관 정보 변경 `organization_updated`(low)를 보안 로그에, 모델 정책 이력은 실제로 달라졌을 때만, 고치기 전 값·요청자 부서를 못 읽으면 저장하지 않음(503). `8a4680a` 문서. 가지 Preview(`workon-10zn56i71`) Ready 뒤 `main`. 배포 전 전체 시험 318파일 4,174개 통과·tsc 0.
- 되돌릴 때는 직전 `dpl_CXxWfXxohUxHi4bmbxsP7bj2rvKJ`(268f32d)로 promote.
- 배포 전 운영 확인(읽기 전용): `organizations`에 코드가 읽는 칸 열둘이 모두 있음. 기관 2곳 중 접속 허용 IP를 정한 곳 0·허용 모델을 정한 곳 1·로고 1. 모델 정책 이력 2줄 중 전후가 같은 줄 1(이름만 고쳐도 쌓이던 것). 기관 정보 보안 로그 0.
- 배포 뒤 확인: `/login`·`/super/login`·`/api/branding`·`/api/system/maintenance`·`/api/notices` 200, `/admin/organization`은 로그인으로 보냄, 인증 없는 `GET`·`PATCH /api/admin/organization` 403. 실행기 호출 20:35 KST 200, 최근 24시간 critical 0건·20분 warning 이상 0건. 기관 정보 화면의 저장은 운영에서 해 보지 못했다(관리자 로그인 없음·운영에 쓰지 않음) — 시험으로 대신.

## 2026-11-18(밤): CSV 일괄 등록 관리 범위·계정 만들기 기록 — 마이그레이션 없음

- 코드 배포 `dpl_CXxWfXxohUxHi4bmbxsP7bj2rvKJ`(커밋 `268f32d`, 2026-11-18 20:18 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `c8c8285`(저녁 기록), `3125c45` CSV 일괄 등록(`POST /api/admin/bulk-register`) — 있는 부서·상위로 적은 부서는 관리 범위 안일 때만(예전엔 기관 안의 아무 부서나 이름으로 찾아, 하위 부서 관리자가 기관 직속 부서에 관리자 계정을 만들 수 있었다), 새 부서는 기관 직속 관리자가 아니면 자기 부서 아래로, 부서·등록 여부 읽기 실패는 그 줄만 실패·요청자 부서 읽기 실패는 503. 계정 만들기를 보안 로그에 — `POST /api/users`는 `user_created`(관리자 high·직원 low), 일괄 등록은 관리자 계정마다 `user_created` + 수만 한 줄 `users_bulk_created` + 새 부서마다 `department_created`(이메일·임시 비밀번호 없음). 대리 접근 중 관리자 계정 만들기는 두 길 모두 막음. `POST /api/users`는 등록 여부 읽기 실패 500·이메일 꼴·겹침(23505) 안내. `268f32d` 문서. 가지 Preview(`workon-b41mt8az5`) Ready 뒤 `main`. 배포 전 전체 시험 317파일 4,157개 통과·tsc 0.
- 되돌릴 때는 직전 `dpl_8DFX87UKzpcaU6mZJRAUhJVZNwbu`(5ab8efb)로 promote.
- 배포 전 운영 확인: 새 칸·표 없음(저녁 배포 전 확인에서 `departments.parent_id`·`security_logs` 칸 확인, 활성 관리자 4명 모두 최상위 부서 소속 — 관리 범위 검사로 막히는 관리자 없음).
- 배포 뒤 확인: `/login`·`/super/login`·`/api/branding`·`/api/system/maintenance`·`/api/notices` 200, `/admin/users`는 로그인으로 보냄, 인증 없는 `GET`·`POST /api/users`·`POST /api/admin/bulk-register` 403. 실행기 호출 20:20 KST 200, 최근 24시간 critical 0건·20분 warning 이상 0건. 일괄 등록·직원 등록은 운영에서 해 보지 못했다(관리자 로그인 없음·운영에 쓰지 않음) — 시험으로 대신.

## 2026-11-18(저녁): 비서 카테고리 바꾸기 권한·부서 삭제 판정·부서 변경 기록 — 마이그레이션 없음

- 코드 배포 `dpl_8DFX87UKzpcaU6mZJRAUhJVZNwbu`(커밋 `5ab8efb`, 2026-11-18 19:52 KST, `main` fast-forward, 사용자 "운영반영"). 세 묶음을 모아 한 번에. 들어간 커밋: `c4c9941`(오후 4 기록), `ed74ac6` 비서 카테고리(`/api/admin/agent-categories`) — 바꾸기(추가·이름·순서·삭제)는 기관 전체 관리자만(목록은 관리자 누구나·응답 `canEdit`으로 화면이 단추를 숨김), 이름만 바뀌고 비서를 못 옮기면 이름을 되돌림(예전엔 '다시 시도'가 아무 일도 안 하고 성공), 순서 저장이 카테고리를 못 읽으면 성공 대신 500, 묶인 비서 수는 지운 비서·나만의 비서를 빼고 못 세면 null, 부서·대상 읽기 실패는 503, 이름 다듬기. `48a4b0d` 부서(`/api/departments`·`[id]`) — 삭제는 `checkDepartmentDelete`가 남은 것을 본 뒤에만(못 세면 503 — 예전엔 조회 오류가 '없음'이 되어 지웠다, 이 부서로 남은 기록이 있으면 409), 부서 목록의 직원·비서 수는 탈퇴 계정·지운 비서를 빼고 못 세면 null, 부서 만들기·고치기(실제로 달라진 것만 전후 값 — 상위 부서 high·한도 medium·이름 low)·삭제를 보안 로그에(`department_created`·`department_updated`·`department_deleted`)·감사 화면 상세. `5ab8efb` 문서. 가지 Preview(`workon-khhh755dr`) Ready 뒤 `main`. 배포 전 전체 시험 316파일 4,140개 통과·tsc 0.
- 되돌릴 때는 직전 `dpl_BjmJPSzP3fM9BtJ2CboRGnzS15Uj`(9b188c9)로 promote.
- 배포 전 운영 확인(읽기 전용): 새 코드가 읽는 칸(부서·비서·카테고리·직원·초대·보안 로그, 기록 표 열둘의 `department_id`)이 모두 있음. 부서를 가리키는 외래 키 표 18개가 시험 DB와 같고 다루지 않는 표 없음. 부서 4개 모두 최상위, 활성 관리자 4명 모두 최상위 부서 소속(카테고리를 못 바꾸게 되는 하위 부서 관리자 0), 카테고리 11개(기관 2), 예전 검사로 지울 수 있던 부서 0, 부서 사건 보안 로그 0.
- 배포 뒤 확인: `/login`·`/super/login`·`/api/branding`·`/api/system/maintenance`·`/api/notices` 200, `/admin/departments`·`/admin/agents`는 로그인으로 보냄, 인증 없는 `GET /api/departments`·`DELETE /api/departments/{id}`·`GET /api/admin/agent-categories`·`PATCH /api/admin/agent-categories/{id}` 403. 실행기 호출 19:55 KST 200, 최근 24시간 critical 0건·20분 warning 이상 0건. 카테고리 창·부서 화면·감사 화면의 새 기록은 운영에서 해 보지 못했다(관리자 로그인 없음·운영에 쓰지 않음) — 시험으로 대신.

## 2026-11-18(오후 4): 기관 관리자의 직원 초대·취소 기록 — 마이그레이션 없음

- 코드 배포 `dpl_BjmJPSzP3fM9BtJ2CboRGnzS15Uj`(커밋 `9b188c9`, 2026-11-18 17:10 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `40214be`(오후 3 기록), `a7900f9` 기관 관리자의 직원 초대(`/api/admin/invite`) — 만들기 `user_invited`(관리자 초대는 high, 초대 열쇠 없음)·취소 `user_invite_canceled`를 보안 로그에, 취소는 수락하지 않은 초대만(지운 것이 없으면 404 — 예전엔 수락된 초대까지 지워 마지막 흔적이 사라짐), 대리 접근 중 관리자 초대 403, 가입·초대 여부 읽기 실패는 '없음' 대신 500, 이메일 꼴·권한 값 확인, 사용자 수 상한에 닿았으면 만들지 않음(확인을 못 하면 만듦), 목록·취소는 관리 범위, 화면은 취소 응답을 봄, `9b188c9` 문서. 가지 Preview(`workon-bwsptrs84`) Ready 뒤 `main`. 배포 전 전체 시험 313파일 4,080개 통과·tsc 0.
- 되돌릴 때는 직전 `dpl_EH3VYyvDUeGMRXVRVcQegmqwYbVm`(ea162a1)로 promote.
- 배포 전 운영 확인(읽기 전용): `invitations`에 코드가 쓰는 칸(id·email·department_id·role·token·invited_by·expires_at·accepted_at·created_at)이 모두 있고 CHECK 없음, 1행(수락된 관리자 초대 — 이제 취소로 지워지지 않는다), 부서 없는 초대 0.
- 배포 뒤 확인: `/login`·`/super/login`·`/api/branding`·`/api/system/maintenance`·`/api/notices` 200, 인증 없는 `GET /api/admin/invite`·`DELETE /api/admin/invite/{id}` 403·`/admin/users`는 로그인으로 보냄. 실행기 호출 17:15 KST 200, 최근 24시간 critical 0건·20분 warning 이상 0건. 사용자 관리 화면의 초대는 운영에서 해 보지 못했다(관리자 로그인 없음·운영에 쓰지 않음) — 시험으로 대신.

## 2026-11-18(오후 3): 설정 화면 보안 이벤트 로그가 기록 원문을 내보내지 않음 — 마이그레이션 없음

- 코드 배포 `dpl_EH3VYyvDUeGMRXVRVcQegmqwYbVm`(커밋 `ea162a1`, 2026-11-18 15:51 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `1f13ed5`(오후 2 기록), `e98c53b` 관리자 설정 화면 '보안 이벤트 로그'(`GET /api/security-logs`)가 기록 원문(`details` — 금지어 기록에는 직원 질문 앞 100자)을 싣지 않고 사건 이름·심각도(한국어)와 상세 한 줄(`securityDetailParts`)만, 범위는 관리 범위(예전엔 자기 부서만), 수·대상 이름을 못 읽으면 500, 화면은 원문 펼치기를 없애고 실패를 '없음'으로 보이지 않음, 이름표는 감사 화면과 한 곳(`SECURITY_EVENT_LABELS` — `src/lib/security-event-text.ts`), `ea162a1` 문서. 가지 Preview(`workon-7yqdlzpgk`) Ready 뒤 `main`. 배포 전 전체 시험 312파일 4,060개 통과·tsc 0.
- 되돌릴 때는 직전 `dpl_6jyTpmPu3uyQoLuuVxWWbDT76nhj`(7f9e2b4)로 promote.
- 운영 `security_logs`는 0행(오후 2 배포 전 확인) — 운영에서 이 길로 보인 질문은 없다.
- 배포 뒤 확인: `/login`·`/super/login`·`/api/branding`·`/api/system/maintenance`·`/api/notices` 200, 인증 없는 `/api/security-logs` 401·`/api/admin/audit-logs` 403·`/admin/settings`는 로그인으로 보냄. 실행기 호출 15:55 KST 200, 최근 24시간 critical 0건·20분 warning 이상 0건. 설정 화면은 운영에서 보지 못했다(관리자 로그인 없음) — 시험으로 대신.

## 2026-11-18(오후 2): 직원 권한·부서·한도 변경 기록과 감사 화면 보안 이벤트 — 마이그레이션 없음

- 코드 배포 `dpl_6jyTpmPu3uyQoLuuVxWWbDT76nhj`(커밋 `7f9e2b4`, 2026-11-18 15:06 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `049dc26`(오후 기록), `0e4e1de` 기관 관리자의 직원 정보 수정(`PATCH /api/users/[id]`)이 권한(`user_role_changed`, high)·부서(`user_department_changed`)·개인 월 한도(`user_budget_changed`)를 전후 값과 함께 보안 로그에(달라진 것만, 부서는 그때의 이름도), 슈퍼관리자·탈퇴 계정은 대상에서 빼고 대상을 못 읽으면 500, 대리 접근 중 권한 변경 403, 너무 큰 한도 400. 감사 화면 '보안 이벤트' 이름표를 실제 사건 종류에 맞추고(금지어·개인정보 감지·업로드 차단·IP 차단 등이 코드 그대로 보였다) 상세에 대상 이름(관리 범위 안만)·사유·전후 값(`securityDetailParts`), `7f9e2b4` 문서. 가지 Preview(`workon-g3h8yxp1e`) Ready 뒤 `main`. 배포 전 전체 시험 311파일 4,049개 통과·tsc 0.
- 되돌릴 때는 직전 `dpl_GPk4kTymvDyFnv1jDxNM1EBVgcfs`(c7f9d5f)로 promote.
- 배포 전 운영 DB(읽기 전용): `security_logs`에 사건 종류·심각도를 막는 CHECK 없음(기본 키·외래 키 둘뿐) — 새 사건 종류가 거절되지 않는다. `users.is_super_admin`·`deleted_at`·`monthly_budget_krw` 있음. `security_logs`는 0행(표가 2026-11-16에 생김).
- 배포 뒤 확인: `/login`·`/super/login`·`/api/branding`·`/api/system/maintenance`·`/api/notices` 200, 인증 없는 `/api/admin/audit-logs`·`PATCH /api/users/{id}` 403·`/admin/audit`은 로그인으로 보냄. 실행기 호출 15:10 KST 200, 최근 24시간 critical 0건·20분 warning 이상 0건. 감사 화면·실제 기록은 운영에서 보지 못했다(관리자 로그인 없음, 운영 DB에 쓰지 않음) — 시험으로 대신.

## 2026-11-18(오후): 관리자 대시보드·통계 첫 카드를 관리 범위로 — 마이그레이션 없음

- 코드 배포 `dpl_GPk4kTymvDyFnv1jDxNM1EBVgcfs`(커밋 `c7f9d5f`, 2026-11-18 14:45 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `d11067d`(낮 3 기록), `52bfeb0` 기관 관리자 대시보드(`/admin`)·통계(`/admin/stats`)의 첫 카드(`GET /api/stats`)를 관리 범위(자기 부서 + 하위, 기관 직속 부서 관리자는 기관 전체)로 — 문서(지난 판 제외)·비서(지운 비서·나만의 비서 제외)·사용자(사용 중·탈퇴 안 함)·대화·메시지, 토큰은 이번 달(한국 시간)만(`monthlyTokens`), 읽기 실패는 0 대신 503, 옛 보고서 템플릿 수·늘 '정상'인 시스템 상태 카드 뺌, 최근 활동 이름표 채움(`chat_message` 등), '사용량 추이'(`/api/stats/usage`)도 읽기 실패는 503·토큰은 숫자만, `c7f9d5f` 문서. 가지 Preview(`workon-86urez0i0`) Ready 뒤 `main`. 배포 전 전체 시험 310파일 4,031개 통과·tsc 0.
- 되돌릴 때는 직전 `dpl_6iEpMy1WjCq3uS8anZMFsczfrAHd`(85801e7)로 promote.
- 배포 전 운영 DB(읽기 전용, 수만): 새 코드가 읽는 칸(`documents.retired_at`·`agents.deleted_at`·`agents.tier`·`users.deleted_at`·`users.is_active`) 있음. 부서 3곳인 기관의 최상위 부서 관리자 기준 — 비서 21(옛 규칙: 자기 부서·지운 것 포함) → 23(새 규칙: 기관 전체·지운 것·나만의 비서 제외), 문서 3·사용자 4·대화 14는 같음, 토큰을 세는 기록은 전 기간 36건 → 이번 달 2건. 부서 1곳인 기관은 같음(비서 19·사용자 1).
- 배포 뒤 확인: `/login`·`/super/login`·`/api/branding`·`/api/system/maintenance`·`/api/notices` 200, 인증 없는 `/api/stats` 401·`/api/stats/usage` 403·`/admin`은 로그인으로 보냄. 실행기 호출 14:50 KST 200, 최근 24시간 critical 0건·20분 warning 이상 0건. 관리자 화면은 운영에서 보지 못했다(관리자 로그인 없음) — 시험으로 대신.

## 2026-11-18(낮 3): 내 사용현황에 이번 달 개인 한도 — 마이그레이션 없음

- 코드 배포 `dpl_6iEpMy1WjCq3uS8anZMFsczfrAHd`(커밋 `85801e7`, 2026-11-18 13:20 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `10813ef`(낮 2 기록), `5a842ea` 직원 '내 사용현황'에 이번 달 개인 한도 카드(사용액 / 한도·%·한도에 닿으면 멈춤 안내 — `myMonthlyBudget`, 판정과 같은 규칙: 개인 값 우선·부서 기본값·`user_spend_krw`), 한도가 없으면 카드 없음, 못 읽으면 0원 대신 '확인하지 못함'(나머지 통계는 그대로), `85801e7` 문서. 가지 Preview(`workon-10qa2vl2n`) Ready 뒤 `main`. 배포 전 전체 시험 309파일 4,013개 통과·tsc 0.
- 되돌릴 때는 직전 `dpl_6AqakBC6XY5X6mVXEedxDMzSb2eL`(79dec02)로 promote.
- 배포 전 운영 DB(읽기 전용): `users.monthly_budget_krw`·`departments.user_monthly_budget_krw`·함수 `user_spend_krw`(service_role 실행 권한) 있음. **개인 한도·부서 기본값·부서 한도를 정한 곳이 0** — 지금은 누구에게도 카드가 뜨지 않는다.
- 배포 뒤 확인: `/login`·`/super/login`·`/api/branding`·`/api/system/maintenance`·`/api/notices`·`/my/stats` 200, 인증 없는 `/api/my/stats` 401. 실행기 호출 13:20 KST 200, 최근 24시간 critical 0건·20분 warning 이상 0건. 카드가 뜬 모습은 운영에서 보지 못했다(한도가 걸린 직원 없음·직원 로그인 없음) — 시험으로 대신.

## 2026-11-18(낮 2): 내 사용현황 토큰을 기록한 실제 사용량으로 — 마이그레이션 없음

- 코드 배포 `dpl_6AqakBC6XY5X6mVXEedxDMzSb2eL`(커밋 `79dec02`, 2026-11-18 13:06 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `9d22865`(낮 기록), `f8d836e` 직원 '내 사용현황'(`/api/my/stats`)의 토큰을 대화 글자 수 ÷ 4 어림 대신 본인의 사용 기록(`usage_logs` — 토큰을 쓴 모든 활동, `sumMyTokens`)으로, 비서별 토큰도 기록(`details.agent_id`) 기준, 메시지 글 전체를 읽던 두 조회를 없앰, 읽기 실패는 0건·0토큰 대신 503, `79dec02` 문서. 가지 Preview(`workon-lmnxb2q39`) Ready 뒤 `main`. 배포 전 전체 시험 308파일 4,002개 통과·tsc 0.
- 되돌릴 때는 직전 `dpl_F1HKP3VcGiJyYbQWeVqYMAjyrD8y`(f307d8c)로 promote.
- 배포 뒤 확인: `/login`·`/super/login`·`/api/branding`·`/api/system/maintenance`·`/api/notices`·`/my/stats` 200, 인증 없는 `/api/my/stats` 401. 실행기 호출 13:07 KST 200, 최근 24시간 critical 0건·20분 warning 이상 0건. 운영 DB(읽기 전용·숫자만): 이번 달 쓴 직원 1명 — 기록한 토큰 10,820, 옛 어림(글자 수 ÷ 4)으로는 135(약 80분의 1로 보였다). 직원 화면은 직원 로그인이 없어 직접 보지 않았다.

## 2026-11-18(낮): 사용량 화면 한도 사용률을 이번 달 토큰으로 — 마이그레이션 없음

- 코드 배포 `dpl_F1HKP3VcGiJyYbQWeVqYMAjyrD8y`(커밋 `f307d8c`, 2026-11-18 12:48 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `ec764f0`(오전 2 기록), `8a3f4af` 슈퍼관리자 사용량 화면의 기관별 한도 사용률을 고른 기간이 아니라 이번 달 토큰(`loadChatTokensByOrg` — 한도 판정과 같은 셈)으로, 기관 목록을 못 읽으면 '알 수 없음'·'한도 없음' 대신 500·화면 안내, 실시간 카드는 못 읽으면 503·토큰은 숫자만, `f307d8c` 문서. 가지 Preview(`workon-fu3gzazob`) Ready 뒤 `main`. 배포 전 전체 시험 307파일 3,993개 통과·tsc 0.
- 되돌릴 때는 직전 `dpl_DCXztmSDQj7d7t1kuAFVDLN6cpgf`(7817c3b)로 promote.
- 배포 뒤 확인: `/login`·`/super/login`·`/api/branding`·`/api/system/maintenance`·`/api/notices` 200, 인증 없는 `/api/super/usage`·`/realtime` 401. 실행기 호출 12:49 KST 200, 최근 24시간 critical 0건·20분 warning 이상 0건. 슈퍼관리자 화면(읽기만): 열 이름 '이번 달 한도 사용률', '이번 달' 기본 기관 10,697토큰 = 한도 판정 값(1%), 직접 고른 2026-09-01~11-18은 기간 토큰 582,825(옛 셈이면 58%)인데 이제 이번 달 10,697로 1%, 실시간 200.

## 2026-11-18(오전 2): 한도를 읽지 못해 연 것을 알림 — 마이그레이션 없음

- 코드 배포 `dpl_DCXztmSDQj7d7t1kuAFVDLN6cpgf`(커밋 `7817c3b`, 2026-11-18 11:08 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `9fb9f77`(오전 기록), `4fa5c28` 사용 한도 판정이 읽기 실패로 허용한 단계를 `unverified`로 돌려주고 운영 기록(error·payment, 부서·단계만)에 부서마다 10분에 한 번(`reportLimitGaps`) — 예전엔 부서·기관·계약·부서/개인 한도 읽기 오류를 보지 않아 기관 미연결·한도 없음과 같게 열었고(기관 정지 확인도 건너뜀) 어디에도 안 남았다. 관리자 예산 현황은 그때 사용 0 대신 503·화면 안내, 예산 알림(`organizationBudgetStatus`)은 계약을 못 읽으면 던짐(보내지 않음). 대화는 그대로 막지 않음. `7817c3b` 문서. 가지 Preview(`workon-nl5lwlkb4`) Ready 뒤 `main`. 배포 전 전체 시험 306파일 3,985개 통과·tsc 0.
- 되돌릴 때는 직전 `dpl_7KeC2mmXRnKkKFQrGtxciFNGpwsC`(9926c19)로 promote.
- 배포 뒤 확인: `/login`·`/super/login`·`/api/branding`·`/api/system/maintenance`·`/api/notices` 200, 인증 없는 `/api/admin/budget` 403. 실행기 호출 11:08 KST 200, 최근 24시간 critical 0건·20분 warning 이상 0건(새 '한도를 확인하지 못해' 기록 없음). 읽기 실패 경로는 운영에서 일부러 일으킬 수 없어 시험으로 대신.

## 2026-11-18(오전): 계약 화면 요약 카드 — 마이그레이션 없음

- 코드 배포 `dpl_7KeC2mmXRnKkKFQrGtxciFNGpwsC`(커밋 `9926c19`, 2026-11-18 10:17 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `dea6cce`(아침 3 기록), `2441df0` 슈퍼관리자 계약 화면 요약 카드를 대시보드와 같은 규칙으로(`contractsSummary` — 활성 = 끝날 날이 지나지 않은 활성 계약, 만료 임박 = 그중 30일 안, '이번 달 매출' = 이번 달(한국 시간)에 유효했던 계약, 쪽마다 끝까지 읽고 못 읽으면 503; 예전엔 상태가 활성인 계약을 모두 세고 더해 끝난·시작 전 계약까지 들고 이번 달 해지 계약은 빠졌으며 못 읽으면 0), `9926c19` 문서. 가지 Preview(`workon-3ary45kn4`) Ready 뒤 `main`. 배포 전 전체 시험 305파일 3,972개 통과·tsc 0.
- 되돌릴 때는 직전 `dpl_G5DN9XFYxVgHuimNaDQKptXsFu69`(28eb99d)로 promote.
- 배포 뒤 확인: 운영 브라우저(슈퍼관리자) 계약 화면 요약 2건·0건·1,090,000원('이번 달 매출'), API `summary` 같음 — 운영 계약 둘 다 끝날 날 없는 활성이라 고치기 전과 숫자가 같다. 인증 없는 `/api/super/contracts` 401. `/login`·`/super/login`·`/api/branding`·`/api/system/maintenance`·`/api/notices` 200. 실행기 호출 10:27 KST 200, 최근 24시간 critical 0건·20분 warning 이상 0건.

## 2026-11-18(아침 3): 여러 턴 대화 이력 순서 — 마이그레이션 없음

- 코드 배포 `dpl_G5DN9XFYxVgHuimNaDQKptXsFu69`(커밋 `28eb99d`, 2026-11-18 08:54 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `0b01488`(아침 2 기록), 고침 — 한 턴의 질문·답은 `created_at`이 같아(운영 10턴 모두) 시각만으로 줄 세우면 이력(`loadHistory`)이 질문1 → 답2처럼 한 칸씩 밀린 채 모델에 가던 것(첫 답은 빠짐, 오류 없음)을 같은 시각이면 역할로 가르게(이력은 `created_at desc, role asc`, 대화 열기·공유 화면은 `created_at asc, role desc`), `28eb99d` 문서. 가지 Preview(`workon-duw73khce`) Ready 뒤 `main`. 배포 전 전체 시험 304파일 3,962개 통과·tsc 0.
- 되돌릴 때는 직전 `dpl_J2XTcvJ7F4QPhGx7R1VQSRZX4gTy`(f0e4b22)로 promote.
- 배포 전 확인(운영, 읽기 전용): 옛 순서로 3턴 대화 최신순이 `uauaua`(= 뒤집으면 밀림), 새 순서로 이력·화면 모두 `uauaua` 시간순(질문 → 그 답). 배포 뒤: `/login`·`/super/login`·`/api/branding`·`/api/system/maintenance`·`/api/notices` 200, 없는 공유 토큰 404. 실행기 호출 08:54 KST 200, 최근 24시간 critical 0건·20분 warning 이상 0건. 운영에 공유된 대화가 없어 공유 화면은, 직원 로그인이 아니라 대화 열기는 실제로 보지 못함(배포 전 같은 조회로 확인).

## 2026-11-18(아침 2): 읽기 실패를 판정에 쓰지 않기 — 마이그레이션 없음

- 코드 배포 `dpl_J2XTcvJ7F4QPhGx7R1VQSRZX4gTy`(커밋 `f0e4b22`, 2026-11-18 08:40 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `b655395`·`87a2e74`(아침 기록·화면 확인), 고침 — 부서 이동 순환 검사가 하위 부서를 `departmentDescendantsStrict`로 읽어 못 읽으면 503(예전엔 실패가 '하위 없음'이 되어 자기 하위 밑으로 옮기는 이동을 통과), 관리자 부서 읽기 실패 503, 비서 설정 저장은 지금 값을 못 읽으면 503(예전엔 빈 값으로 보고 판정), 슈퍼관리자 공지 목록 못 읽으면 503, `f0e4b22` 문서. 가지 Preview(`workon-b24umiz5y`) Ready 뒤 `main`. 배포 전 전체 시험 303파일 3,958개 통과·tsc 0(시험 DB가 꺼져 있어 다시 켜고 돌림).
- 되돌릴 때는 직전 `dpl_43V145QjanEUdrj9w9azsA12v2nK`(e12fc62)로 promote.
- 배포 뒤 확인: 운영 브라우저(슈퍼관리자)에서 공지 목록 API 200·1건·대시보드 200. `/login`·`/super/login`·`/api/branding`·`/api/system/maintenance`·`/api/notices` 200. 실행기 호출 08:40 KST 200, 최근 24시간 critical 0건·20분 warning 이상 0건. 부서 이동·비서 저장은 운영 데이터를 바꾸는 일이라 돌려 보지 않음(시험으로 대신).

## 2026-11-18(아침): 한도 증량 저장·직원 공지·찾기 글 감싸기 — 마이그레이션 없음

- 코드 배포 `dpl_43V145QjanEUdrj9w9azsA12v2nK`(커밋 `e12fc62`, 2026-11-18 08:09 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `66b6c1f`(새벽 2 기록), `bc2d881` 사용량 화면 '한도 증량' 저장(기관 PATCH `monthly_token_limit` 0~1조 정수·조작 기록 전·후, 요금제 값 검사, 화면 실패 이유, 사용량 CSV 감싸기·수식 주입 막기), `7bf4fc4` 직원 공지가 보이게(`/api/notices`가 대상 칸을 고르지 않은 채 그 칸으로 걸러 모든 공지가 빠지던 것 — 대상·발행·기한을 DB 조회에서, 못 읽으면 503), `5d6bb01` 찾기 글을 PostgREST 필터에 큰따옴표로 감싸 넣기(`src/lib/postgrest-search.ts` — 슈퍼관리자 계정 관리·기관 상세 사용자 찾기가 쉼표 하나로 깨지던 것)·업무 작업 목록 커서 ISO 시각·uuid만·기관 상세 사용량 예상 비용은 기록한 원가, `e12fc62` 문서. 가지 Preview(`workon-pihkcw6ho`) Ready 뒤 `main`. 배포 전 전체 시험 302파일 3,952개 통과·tsc 0.
- 되돌릴 때는 직전 `dpl_DwrauwuDzH3dQfgFeheSbTYc1Jn5`(c3934c1)로 promote.
- 배포 전 확인(운영, 읽기 전용): 발행된 전체 공지 1건('제목 테스트', 2026-04-27)·읽음 0건 — 배포로 모든 직원 화면 띠에 뜬다. 큰따옴표 감싼 `.or()` 필터를 운영 PostgREST에 직접 — 옛 꼴(`email.ilike.%a,b%`) 오류, 새 꼴은 쉼표·점·괄호가 든 값도 정상(점 5건·쉼표 0건·괄호 0건).
- 배포 뒤 확인: `/login`·`/super/login`·`/api/branding`·`/api/system/maintenance` 200, `/api/notices` 무인증 200 빈 목록. 실행기 호출 08:10 KST 200, 최근 24시간 critical 0건·20분 warning 이상 0건. 사용자가 다시 로그인한 뒤 운영 브라우저(읽기 전용): 계정 관리 찾기 `a,b`·`x)y(` 200(0건, 예전엔 오류)·`.` 3건(이메일 점 그대로 찾힘)·한글 이름 1건, 기관 상세 사용자 찾기 `.` 4건, 기관 목록 찾기 `기본,` 200, 기관 상세 사용량 비용 $0.0381·10,697 토큰(사용량 모니터링과 같음), 사용량 화면 정상. '한도 증량' 창은 경고·초과 기관이 없어 열리지 않았고, 잘못된 값으로 PATCH를 보내 400을 보려던 확인은 운영 쓰기 요청이라 권한 확인에서 막혀 하지 않았다(시험 `batch-0146`으로 대신). 직원 공지 띠는 직원 로그인이 아니라 보지 못했다.

## 2026-11-18(새벽 2): 슈퍼관리자 대시보드·사용량 숫자 — 마이그레이션 없음

- 코드 배포 `dpl_DwrauwuDzH3dQfgFeheSbTYc1Jn5`(커밋 `c3934c1`, 2026-11-18 00:31 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `b9aadd5`(새벽 기록), `0531f21` 고침 — 대시보드 '오늘 활성'은 서로 다른 사람 수(예전엔 오늘 대화 기록 수)·'전체 사용자'·'이번달 신규'에서 탈퇴 처리한 계정 빼기·예상 비용은 기록한 원가(`sumCostUsd`, 대시보드·사용량 모니터링 전체·기관별)·토큰은 숫자만, `c3934c1` 문서. 가지 Preview(`workon-hkb93udq8`) Ready 뒤 `main`. 배포 전 전체 시험 299파일 3,934개 통과·tsc 0.
- 되돌릴 때는 직전 `dpl_2ub3GC9uiwqUkM5Wa5dvi3vbmkEq`(4f35c77)로 promote.
- 배포 뒤 확인(운영 브라우저, 읽기 전용): 대시보드 전체 사용자 3·오늘 활성 0·이번 달 토큰 10,697·예상 비용 $0.0381, 사용량 모니터링 요약·기관별(기본 기관 10,697 토큰·$0.0381)과 같음. `/login`·`/super/login`·`/api/branding`·`/api/system/maintenance` 200, 대시보드 무인증 401. 실행기 호출 00:31 KST 200, 최근 24시간 critical 0건·20분 warning 이상 0건.

## 2026-11-18(새벽): 계약 매출 한 규칙 — 마이그레이션 없음

- 코드 배포 `dpl_2ub3GC9uiwqUkM5Wa5dvi3vbmkEq`(커밋 `4f35c77`, 2026-11-18 00:13 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `ea79c0a`(밤 7 기록), `272f891` 고침 — `src/lib/contract-revenue.ts`(그달(한국 시간)에 하루라도 유효했던 계약, 해지는 해지한 때까지)를 대시보드 '이번달 매출'·계약 '매출 현황'(그해 전 시작한 계약도·앞날의 달 제외)이 씀, `4f35c77` 문서. 가지 Preview(`workon-gbiewb644`) Ready 뒤 `main`. 배포 전 전체 시험 298파일 3,929개 통과·tsc 0.
- 되돌릴 때는 직전 `dpl_AoKf6kr9rKLfze2UaYSuNrgRVRcB`(0456e86)로 promote.
- 배포 뒤 확인(운영 브라우저, 읽기 전용): 대시보드 이번 달·지난달 매출 1,090,000원(배포 전 0원)·전월 대비 0%. 2026년 매출 현황 4~11월 각 1,090,000원·12월 0(앞날)·연간 8,720,000원. `/login`·`/super/login`·`/api/branding`·`/api/system/maintenance` 200, 매출 API 무인증 401. 실행기 호출 00:12 KST 200, 최근 24시간 critical 0건·20분 warning 이상 0건.

## 2026-11-17(밤 7): 기관 이번 달 토큰 한 규칙 — 마이그레이션 없음

- 코드 배포 `dpl_AoKf6kr9rKLfze2UaYSuNrgRVRcB`(커밋 `0456e86`, 2026-11-17 23:24 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `8ecd0bb`(밤 6 기록), `38d5da6` 고침 — `src/lib/org-chat-tokens.ts`(한도 판정 `organization_chat_tokens`와 같은 셈)를 기관 목록(뷰 값 대신)·대시보드(이번 달 기록 한 번만)·사용량 경보(못 읽으면 503)가 씀, `0456e86` 문서. 가지 Preview(`workon-25uucghc7`) Ready 뒤 `main`. 배포 전 전체 시험 297파일 3,920개 통과·tsc 0.
- 되돌릴 때는 직전 `dpl_4EWKm6dRupvwBLysu5yMZfpdfpaF`(c157bcd)로 promote.
- 배포 뒤 확인(운영 브라우저, 읽기 전용): 기관 목록·기관 상세·대시보드 Top 5의 이번 달 토큰이 같음 — '기본 기관' 10,697(배포 전 목록은 10,820)·'해외농업자원개발협회' 0, 사용량 경보 200. `/login`·`/super/login`·`/api/branding`·`/api/system/maintenance` 200, 경보 무인증 401. 실행기 호출 23:25 KST 200, 최근 24시간 critical 0건·20분 warning 이상 0건.

## 2026-11-17(밤 6): 기관 로그인 경로(slug) — 마이그레이션 없음

- 코드 배포 `dpl_4EWKm6dRupvwBLysu5yMZfpdfpaF`(커밋 `c157bcd`, 2026-11-17 23:13 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `564e5ce`(밤 5 기록), `a68394e` 고침 — 슈퍼관리자 기관 등록이 입력한 Slug를 `organizations.slug`에 저장(규칙 `org-slug.ts` — 기관 관리자와 같음, 다른 기관과 겹치면 409), 기관 상세 '로그인 주소'가 `/signin/{slug}`를 보이고 복사(예전 `/org/{slug}`는 404), `c157bcd` 문서. 가지 Preview(`workon-f1s8rcw6p`) Ready 뒤 `main`. 배포 전 전체 시험 296파일 3,913개 통과·tsc 0.
- 되돌릴 때는 직전 `dpl_EY692sfSYSj5TwDU87L5PFeQwYsg`(998ad99)로 promote.
- 배포 뒤 확인: 운영 브라우저의 기관 상세 '로그인 주소'가 `/signin/org-eb36b9e4`. `/signin/org-eb36b9e4`·`/signin/org-101488a4` 200·브랜딩 응답이 그 기관, 옛 `/org/org-eb36b9e4`는 404(그래서 고침). `/login`·`/super/login`·`/api/branding` 200. 실행기 호출 23:14 KST 200, 최근 24시간 critical 0건·20분 warning 이상 0건. 실제 기관 등록은 돌려 보지 않음(운영 기관이 생기므로). 운영 두 기관의 로그인 경로는 0020 자동 값(`org-…`) 그대로.

## 2026-11-17(밤 5): 슈퍼관리자 임시 비밀번호는 바꾸기부터 — 마이그레이션 없음

- 코드 배포 `dpl_EY692sfSYSj5TwDU87L5PFeQwYsg`(커밋 `998ad99`, 2026-11-17 23:00 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `f1db76d`(밤 4 기록), `6363bb2` 기능 — '슈퍼관리자 추가'가 `generateTempPassword`·`password_must_change: true`로 만들고, 미들웨어가 `superMustChange`면 `/super/password`·비밀번호 바꾸기 API·로그인·로그아웃만 열고(화면은 그리로, API는 403 `password_change_required`), 기억보다 새 토큰이면 다시 읽음, `998ad99` 문서. 가지 Preview(`workon-52h2a4wo1`) Ready 뒤 `main`. 배포 전 전체 시험 295파일 3,904개 통과·tsc 0.
- 되돌릴 때는 직전 `dpl_H28ezMrbGx8At6ZZMs518gxnFnV4`(7bea09f)로 promote.
- 배포 전 확인(읽기 전용): 운영 슈퍼관리자 둘 다 `password_must_change` 거짓 — 배포로 막히는 사람 없음. 배포 뒤: 운영 브라우저에서 `/super/password` 화면(지금 비밀번호·새 비밀번호·확인·규칙 글) 보임, 기존 로그인은 `/super`에 그대로·대시보드 API 200(다른 곳으로 보내지 않음). `/login`·`/super/login`·`/api/branding`·`/api/system/maintenance` 200, `/super/password` 무인증 307(로그인으로). 실행기 호출 23:00 KST 200, 최근 24시간 critical 0건·20분 warning 이상 0건. 실제 슈퍼관리자 추가는 돌려 보지 않음(운영 계정이 생기므로).

## 2026-11-17(밤 4): 슈퍼관리자 본인 비밀번호 바꾸기 — 마이그레이션 없음

- 코드 배포 `dpl_H28ezMrbGx8At6ZZMs518gxnFnV4`(커밋 `7bea09f`, 2026-11-17 22:33 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `9ae2667`(밤 3 기록), `0a5daab` 기능 — `/api/super/accounts/me/password`가 직원과 같은 `changeOwnPassword`(`scope: 'super'` — 규칙·틀리면 슈퍼관리자 로그인 실패로 셈·Auth와 `password_hash` 둘 다·바꾼 때 0092), 미들웨어가 그보다 앞서 받은 슈퍼관리자 토큰(`iat`)을 끝냄(`readSuperAdminState`·`superTokenIat`), 이 브라우저 쿠키 지우고 로그인으로, 조작 기록 `super_admin_password_changed`, `7bea09f` 문서. 가지 Preview(`workon-l2zz85q8i`) Ready 뒤 `main`. 배포 전 전체 시험 294파일 3,897개 통과·tsc 0.
- 되돌릴 때는 직전 `dpl_G7i219ExoNDhz8P5PCxvVh3QxNFu`(e7d808d)로 promote.
- 배포 뒤 확인: 운영 브라우저의 기존 슈퍼관리자 로그인이 끊기지 않음(대시보드·조작 기록 API 200 — 바꾼 때가 토큰보다 앞섬). `/login`·`/super/login`·`/api/branding`·`/api/system/maintenance` 200, 비밀번호 바꾸기 무인증 401. 실행기 호출 22:34 KST 200, 최근 24시간 critical 0건·20분 warning 이상 0건. 실제 비밀번호 바꾸기는 돌려 보지 않음(운영 계정 비밀번호를 바꾸게 되므로).

## 2026-11-17(밤 3): 비밀값 암호화 v2(GCM) — 마이그레이션 없음

- 코드 배포 `dpl_G7i219ExoNDhz8P5PCxvVh3QxNFu`(커밋 `e7d808d`, 2026-11-17 22:18 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `b684db9`(밤 2 기록), `0c0b133` 기능 — `src/lib/crypto.ts` 새 암호문 `v2:`(AES-256-GCM), 옛 CBC 꼴은 `ENCRYPTION_KEY` → 옛 비밀값 순으로 그대로 읽음, 운영에서 키가 없으면 고정 값으로 저장하지 않고 저장 세 곳 503, `@ts-nocheck` 뺌, `e7d808d` 문서(운영 `ENCRYPTION_KEY`가 비었다던 기록 정정). 가지 Preview(`workon-lcskbi2y0`) Ready 뒤 `main`. 배포 전 전체 시험 293파일 3,885개 통과·tsc 0.
- 되돌릴 때는 직전 `dpl_2n69VVcVvepfqhXPcqkq3GZo8H21`(af8bc96)로 promote — 단 이 배포 뒤에 저장한 키(v2)는 옛 코드가 못 푼다(그때는 다시 저장).
- 배포 전 확인(읽기 전용): 운영 암호문은 시스템 Anthropic 키 1건(옛 CBC 꼴)·보낼 곳 비밀값 0건. 그 1건은 고정 키·로컬 키로 안 풀리고 운영 런타임은 푼다 → 운영 `ENCRYPTION_KEY`는 Sensitive 변수로 실제 값이 있다(`vercel env pull --environment=production`이 빈 값을 줌).
- 배포 뒤 확인: 새 코드가 그 옛 꼴 키를 푼다(슈퍼관리자 API 키 화면 가린 값이 `sk-`로 시작 — 운영 브라우저). `/login`·`/super/login`·`/api/branding`·`/api/system/maintenance` 200. 실행기 호출 22:20 KST 200, 최근 24시간 critical 0건·20분 warning 이상 0건.

## 2026-11-17(밤 2): 계약·API 키·공지·초대 링크 조작 기록 — 마이그레이션 없음

- 코드 배포 `dpl_2n69VVcVvepfqhXPcqkq3GZo8H21`(커밋 `af8bc96`, 2026-11-17 21:49 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `022eb26`(밤 배포 기록), `2f5b0e4` 기능 — 계약 등록·변경·해지(달라진 칸만), 시스템·기관 API 키 교체(키 값 없음), 공지 작성·수정·삭제(본문 없음), 관리자 초대 링크 만들기(초대 열쇠 없음), 기관 종료(`org_terminated`)를 `super_admin_logs`에, 초대 링크 역할 ADMIN·USER만·최상위 부서·부서 없으면 400·주소 config 경유, 기관 상태 넷만, '기관 삭제' 단추 응답 확인, `af8bc96` 문서. 가지 Preview(`workon-fqkawkph7`) Ready 뒤 `main`. 배포 전 전체 시험 292파일 3,873개 통과·tsc 0.
- 되돌릴 때는 직전 `dpl_ArbBFS648gWr3oZDNwFjrsCG8o1j`(ae708b6)로 promote.
- 배포 뒤 확인(읽기 전용): 운영 슈퍼관리자 창에서 조작 기록 API·계약 목록·기관 초대 링크 목록 200(초대 주소 호스트 `workon-ai.vercel.app`). `/login`·`/super/login`·`/api/branding`·`/api/system/maintenance` 200, 슈퍼관리자 API 무인증 401. 실행기 호출 21:50 KST 200, 최근 24시간 critical 0건.
- 관찰: 배포 전 21:36 KST 운영 기록에 `시스템 API 키 변경: anthropic`(warning) — 슈퍼관리자 화면에서 시스템 키를 바꾼 것으로 보인다. 옛 코드라 조작 기록에는 없다. 이 화면에 저장한 키는 모델 호출에 쓰이지 않는다(호출은 서버 환경 변수 `ANTHROPIC_API_KEY`), (운영 `ENCRYPTION_KEY`가 비어 있다고 적었던 것은 틀렸다 — 아래 '오후 7' 항목의 정정.)

## 2026-11-17(밤): 슈퍼관리자 조작 기록 보이기 — 마이그레이션 없음

- 코드 배포 `dpl_ArbBFS648gWr3oZDNwFjrsCG8o1j`(커밋 `ae708b6`, 2026-11-17 21:33 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `5df4a0b`(오후 7 기록), `c38cd1d` 기능 — `GET /api/super/logs/admin`(`super_admin_logs`를 처음으로 읽음 — 종류 거르기·쪽 나누기·대상 기관·계정 이름·짧은 요약, 못 읽으면 503)·로그 관리 '관리자 조작' 탭·설정 보안 탭 최근 10건(예전엔 없는 `/api/super/logs`를 불러 늘 비어 있었다)·계정 사용 중지·권한 변경·슈퍼관리자 추가·사용 중지 기록·세 로그 API는 못 읽으면 503, `ae708b6` 문서. 가지 Preview(`workon-34opn69sz`) Ready 뒤 `main`. 배포 전 전체 시험 291파일 3,857개 통과·tsc 0.
- 되돌릴 때는 직전 `dpl_HNEfiab9vYKWmVt8ULBhTL1giz6B`(2f23775)로 promote.
- 배포 전·뒤 확인(읽기 전용): 운영 `super_admin_logs` 칸·외래 키 이름(`super_admin_logs_admin_user_id_fkey`)이 새 조회와 같음, 기록 11건(업무 화면 전환 10·기관 등록 1). 운영 브라우저(슈퍼관리자 로그인)에서 '관리자 조작' 탭 11건 — '업무 화면 전환 · 기관 · 기본 기관 · 업무 홈 끔 · 새 작업 켬', '기관 등록 · 해외농업자원개발협회 · 요금제 enterprise' — 과 설정 보안 탭 최근 10건을 봄. `/login`·`/super/login`·`/api/branding`·`/api/system/maintenance` 200, 새 API 무인증 401. 실행기 하트비트 21:35 KST·pg_cron 호출 200, 최근 24시간 critical 0건·20분 warning 이상 0건.
- 좁은 창에서는 표 칸이 좁아 대상 글이 글자마다 줄바뀜(다른 로그 탭과 같은 꼴 — 가로 넘김 없음).

## 2026-11-17(오후 7): 운영 SUPER_JWT_SECRET 넣기 — 코드·마이그레이션 없음

- **발견**: 운영 슈퍼관리자 로그인이 "서버 오류가 발생했습니다"(500). Vercel 함수 로그 `[super/auth/login] Error: SUPER_JWT_SECRET이 설정되지 않았습니다.` — `vercel env ls`에는 이름이 있었지만(206일 전) `vercel env pull`로 길이만 재 보니 0. 2026-11-13 `super-secret.ts`가 운영의 빈 값을 거절하게 바꾼 뒤(`dpl_3xSQhSMwhu3xd55PV9peH1QBLkXJ`)부터 슈퍼관리자 로그인이 막혀 있었다. 그 전에는 소스의 고정 값으로 서명했다(토큰을 누구나 만들 수 있는 상태였음). 기관 관리자 로그인(NextAuth — `NEXTAUTH_SECRET` 44자)은 그대로였다.
- **조치**(사용자 "넣고 다시 배포"): Production `SUPER_JWT_SECRET`을 지우고 64자 무작위 16진수(화면·기록에 찍지 않음)로 다시 넣음, 길이 64 확인. `2f23775`(오후 6 배포 기록)를 가지 Preview(`workon-9tqigpwy2`) Ready 뒤 `main`으로 올려 `dpl_HNEfiab9vYKWmVt8ULBhTL1giz6B`(2026-11-17 17:05 KST)로 다시 배포. 살아 있던 슈퍼관리자 토큰이 없어 끊긴 사람은 없다.
- 되돌릴 때 이 값을 비우면 다시 로그인이 막힌다(코드가 빈 값을 거절) — 되돌리지 않는다.
- **같이 비어 있는 값**: `SUPER_ADMIN_SETUP_KEY`(비면 최초 설정이 막힘 — 안전), `ENCRYPTION_KEY`(비면 `crypto.ts`가 소스의 고정 키로 API 키·보낼 곳 서명 비밀값을 암호화 — 넣으려면 기존 암호문을 다시 암호화해야 한다, 다음 묶음). Preview 환경의 `SUPER_JWT_SECRET`은 넣지 않았다. — **정정(2026-11-17 밤)**: 두 값은 Sensitive 변수라 `vercel env pull`이 빈 값으로 내려준 것이다. 운영 런타임이 저장한 API 키를 풀고(슈퍼관리자 API 키 화면의 가린 값이 `sk-`로 시작) 그 암호문은 고정 키로 안 풀리므로 운영 `ENCRYPTION_KEY`에는 진짜 키가 있다. 다시 암호화할 일은 없다.

## 2026-11-17(오후 6): 대시보드 사용자 수 상한 띠 — 마이그레이션 없음

- 코드 배포 `dpl_GxDGprJJbhLgkyAwVLFHSbg3qdpK`(커밋 `2a61316`, 2026-11-17 16:41 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `3045cd6`(오후 5 배포 기록), `c60bf59` 기능 — 슈퍼관리자 대시보드 `alerts.seats`(`seatAlerts` — 활성 기관 상한 + 활성·탈퇴 안 한 계정의 기관을 `pagedRows`로, 닿은 기관 먼저·90% 이상 가까움, 못 읽으면 null)와 띠(기관 상세로 잇기), `2a61316` 문서. 가지 Preview(`workon-b2bxc72c5`) Ready 뒤 `main`. 배포 전 전체 시험 290파일 3,841개 통과·tsc 0.
- 되돌릴 때는 직전 `dpl_5EDGrJuuzjnB5YMcZJKyDeHQgdK8`(2133e2b)로 promote.
- 배포 전·뒤 확인(읽기 전용): 새 계정 쿼리(`departments!inner(organization_id)`)를 운영에 그대로 돌려 기관별 4·1명(상한 20·200 — 띠가 뜨지 않는 것이 맞음). `/login`·`/super/login`·`/api/branding`·`/api/system/maintenance` 200, 대시보드 API 무인증 401. 실행기 하트비트 16:45 KST·pg_cron 호출 200. 최근 24시간 critical 0건·최근 20분 warning 이상 0건. 같은 날 앞 배포의 기관 관리자 '사용자 관리' 머리 줄('기관 사용자 4 / 20명 · 16명 더 만들 수 있음')을 운영 브라우저에서 확인.

## 2026-11-17(오후 5): 슈퍼관리자 응답의 DB 원문 — 마이그레이션 없음

- 코드 배포 `dpl_5EDGrJuuzjnB5YMcZJKyDeHQgdK8`(커밋 `2133e2b`, 2026-11-17 16:21 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `31b2c05`(오후 4 배포 기록), `c0ba81b` 기능 — 슈퍼관리자 라우트 26곳의 `error: err.message`를 `dbErrorText`(`src/lib/db-error-text.ts` — Postgres 코드 23505·23503·23514·23502·22P02로 가른 한국어, 그 밖은 기본 문구)로, DB 오류를 `new Error(x.message)`로 감싸던 던지기를 그대로 던지기로(코드가 남게), 최초 설정·대리 접근 기관 조회 실패도 안내로, `tests/batch-0133.test.ts`가 `src/app/api` 전체를 훑음. `2133e2b` 문서. 가지 Preview(`workon-3k84drub0`) Ready 뒤 `main`. 배포 전 전체 시험 289파일 3,837개 통과·tsc 0.
- 되돌릴 때는 직전 `dpl_EvfGkrqnpGtHQDAxY4Bp6U6hLyGg`(f308c5a)로 promote.
- 배포 뒤 확인(로그인 없이 + 읽기 전용): `/login`·`/forgot-password`·`/super/login`·`/api/branding`·`/api/system/maintenance` 200, `/api/super/dashboard`·`/organizations`·`/contracts` 무인증 401, `/api/super/auth/setup` 키 없이 403(한국어 안내). 실행기 하트비트 16:25 KST·pg_cron 호출 200. 최근 24시간 critical 0건·최근 20분 warning 이상 0건.
- **확인하지 못한 것**: 실제 DB 오류 때의 슈퍼관리자 화면 문구(로그인·오류가 필요).

## 2026-11-17(오후 4): 응답에 오류 원문을 싣지 않음 — 마이그레이션 없음

- 코드 배포 `dpl_EvfGkrqnpGtHQDAxY4Bp6U6hLyGg`(커밋 `f308c5a`, 2026-11-17 15:33 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `f4d7411`(오후 3 배포 기록), `d866563` 기능 — 대화·문서 라우트의 `details: error`, 가입의 Auth 영문 원문(`authErrorMessage`), 일괄 등록 줄 원문(`RowError`만 보임), 대화·문서 붙이기·공지 읽음의 원문을 한국어 안내로, 가입 리디렉트 주소는 `config.ts` `APP_URL`, `tests/batch-0133.test.ts`가 슈퍼관리자 밖 라우트 전체를 훑음. `f308c5a` 문서. 가지 Preview(`workon-247vtpoak`) Ready 뒤 `main`. 배포 전 전체 시험 289파일 3,835개 통과·tsc 0.
- 되돌릴 때는 직전 `dpl_GpFMCBkM1e6Ug3M7e5nM74pncVjp`(a42e8fe)로 promote.
- 배포 뒤 확인(로그인 없이 + 읽기 전용): `/login`·`/forgot-password`·`/signup`·`/super/login`·`/api/branding`·`/api/system/maintenance` 200, `/api/conversations`·`/api/documents` 무인증 401, `/api/signup` 빈 몸 400(한국어 안내). 실행기 하트비트 15:35 KST·pg_cron 호출 200. 최근 24시간 critical 0건·최근 20분 warning 이상 0건.
- **확인하지 못한 것**: 실제 DB·Auth 오류 때의 화면 문구(오류가 나야 보임). 슈퍼관리자 라우트 26곳은 그대로.

## 2026-11-17(오후 3): 인원 상한을 화면에 — 마이그레이션 없음

- 코드 배포 `dpl_GpFMCBkM1e6Ug3M7e5nM74pncVjp`(커밋 `a42e8fe`, 2026-11-17 15:18 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `c0bed11`(오후 2 배포 기록), `b3859b0` 기능 — 사용자 목록 API에 `seats`(`seatUsage` — 기관 전체 활성 계정·상한, 못 읽으면 null)·'사용자 관리' 머리에 N / M명·남은 자리, 슈퍼관리자 기관 상세 `user_count`(활성 계정)·`agent_count`(지우지 않은 비서 — 예전 막대는 부서 수)·`tokens_this_month`(`organization_chat_tokens`), 못 읽으면 '—'. `a42e8fe` 문서. 가지 Preview(`workon-i7qvtixkt`) Ready 뒤 `main`. 배포 전 전체 시험 288파일 3,830개 통과·tsc 0.
- 되돌릴 때는 직전 `dpl_kzNfFha36aZruJP67ZubjPmZGPbe`(b9e7670)로 promote.
- 배포 전·뒤 확인(읽기 전용): 새 PostgREST 읽기(비서 수 head count·토큰 RPC)를 운영에 그대로 돌려 SQL 수와 같음(비서 23·19). `/login`·`/forgot-password`·`/super/login`·`/api/branding`·`/api/system/maintenance` 200, `/api/users` 무인증 403·슈퍼관리자 기관 상세 401. 실행기 하트비트 15:20 KST·pg_cron 호출 200. 최근 24시간 critical 0건·최근 20분 warning 이상 0건.
- **확인하지 못한 것**: 로그인한 두 화면('사용자 관리' 머리·슈퍼관리자 기관 상세 한도 막대).

## 2026-11-17(오후 2): 기관의 사용자 수 상한 — 마이그레이션 없음

- 코드 배포 `dpl_kzNfFha36aZruJP67ZubjPmZGPbe`(커밋 `b9e7670`, 2026-11-17 13:56 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `e6f4d6d`(오후 배포 기록), `8b04f6f` 기능 — `src/lib/user-seats.ts` `checkUserSeats`가 그 기관 부서의 활성·탈퇴 안 한 계정을 세어 `organizations.max_users`를 넘으면 403 `SEAT_LIMIT`·못 세면 503 `SEAT_UNKNOWN`. 관리자 등록(역할 USER·ADMIN만·오류 원문 `details` 뺌)·CSV 일괄 등록(남은 자리만큼·500명 상한)·초대 가입 두 곳(초대 차지 전에, 도메인 가입은 users 행 전에)·기관 관리자의 다시 사용(꺼진 계정을 켤 때). `b9e7670` 문서. 가지 Preview(`workon-n6km8vhvv`) Ready 뒤 `main`. 배포 전 전체 시험 287파일 3,826개 통과·tsc 0.
- 되돌릴 때는 직전 `dpl_8hqF9MAuMMi2t2XRG1pujY4XEyyr`(30eb188)로 promote.
- 배포 전·뒤 확인(읽기 전용): 새 PostgREST 읽기 둘(부서 → 기관 상한 내장, `departments!inner` 계정 수 head count)을 운영에 그대로 돌려 SQL로 센 값과 같음 — 기관 두 곳 4/20·1/200(지금 막히는 기관 없음). `/login`·`/forgot-password`·`/super/login`·`/signup`·`/api/branding`·`/api/system/maintenance` 200, `POST /api/users`·`/api/admin/bulk-register` 무인증 403, `/api/register` 빈 몸 400. 실행기 하트비트 14:00 KST·pg_cron 호출 200. 최근 24시간 critical 0건·최근 20분 warning 이상 0건.
- **확인하지 못한 것**: 실제 상한에 닿았을 때의 등록 화면(상한에 닿은 기관이 없고, 운영 DB에 계정을 만들지 않는다). 비서 수 상한(`max_agents`)은 아직 지키지 않는다(한 기관 23/10).

## 2026-11-17(오후): 시스템 설정을 사실대로 — 마이그레이션 없음

- 코드 배포 `dpl_8hqF9MAuMMi2t2XRG1pujY4XEyyr`(커밋 `30eb188`, 2026-11-17 13:07 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `e9a669d`(낮 배포 기록), `0dc4b03` 기능 — 슈퍼관리자 '시스템 설정' 저장을 `system-settings-spec.ts`의 다섯 열쇠만(실행기 자리 덮어쓰기 막음)·값 꼴 검사·바꿀 때마다 `super_admin_logs` `system_setting_changed`(전·후 값), 읽기 실패 503, 쓰이지 않던 '로그인 실패 허용 횟수'·'허용 IP 목록'·'세션 유지 시간'·'최대 파일 크기'·'신규 기관 기본 플랜'을 빼고 실제 로그인 보호 규칙을 읽기 전용으로, 바깥 IP 조회(api.ipify.org) 뺌, `30eb188` 문서. 가지 Preview(`workon-hk80abnrn`) Ready 뒤 `main`. 배포 전 전체 시험 286파일 3,815개 통과·tsc 0.
- 되돌릴 때는 직전 `dpl_26PQ9QqBjGrE4jqo353Mw2P6qoZv`(d31ac4b)로 promote.
- 배포 뒤 확인(로그인 없이 + 읽기 전용): `/login`·`/forgot-password`·`/super/login`·`/api/branding`·`/api/system/maintenance` 200, `/api/super/settings` GET·PATCH 무인증 401. 실행기 하트비트 13:10 KST·pg_cron 호출 200. 최근 24시간 critical 0건·최근 20분 warning 이상 0건.
- **확인하지 못한 것**: 로그인한 슈퍼관리자 화면(설정 탭 셋·저장·감사 기록) — 슈퍼관리자 로그인이 필요하다. DB의 옛 설정 행 다섯은 그대로 남아 있다(읽는 곳 없음).

## 2026-11-17(낮): IP 잠금을 운영자가 알게 — 마이그레이션 없음

- 코드 배포 `dpl_26PQ9QqBjGrE4jqo353Mw2P6qoZv`(커밋 `d31ac4b`, 2026-11-17 11:21 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `2eb1650`(오전 배포 기록), 기능 커밋 — 실패를 남긴 뒤 그 IP의 30분 창 실패가 꼭 30번이면 `system_logs` warning·security `IP_LOCK_STARTED`(가린 IP·범위만), 슈퍼관리자 대시보드 '지금 로그인이 막힌 인터넷 주소(IP) N곳' 띠(30분 창 실패의 IP 해시를 `pagedRows`로 끝까지 읽어 30번 넘은 것 — `lockedIpCount`, 최근 잠긴 가린 IP 다섯, 계정 관리로 잇기), `d31ac4b` 문서. 가지 Preview(`workon-nz4unlhjq`) Ready 뒤 `main`. 배포 전 전체 시험 285파일 3,806개 통과·tsc 0(첫 전체 시험에서 `.limit(10000)`을 `paged-select` 시험이 잡아 `pagedRows`로 고침).
- 되돌릴 때는 직전 `dpl_EtSZZgfcf6GPewyg9NcXaUxcKove`(41cd36d)로 promote.
- 배포 뒤 확인(로그인 없이 + 읽기 전용): `/login`·`/forgot-password`·`/super/login`·`/api/branding`·`/api/system/maintenance` 200, 대시보드 API 무인증 401. 운영 DB 최근 30분 IP 실패 0줄·잠긴 IP 0(띠가 뜨지 않는 것이 맞음). 실행기 하트비트 11:25 KST·pg_cron 호출 200. 최근 24시간 critical 0건·최근 20분 warning 이상 0건.
- **확인하지 못한 것**: 실제 IP 잠금 때의 기록·대시보드 띠(로그인한 화면, 잠금이 걸려야 보임).

## 2026-11-17(오전): IP 잠금 안내 — 마이그레이션 없음

- 코드 배포 `dpl_EtSZZgfcf6GPewyg9NcXaUxcKove`(커밋 `41cd36d`, 2026-11-17 10:10 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `38b2e67`(아침 5 배포 기록), 기능 커밋 — `signInLock`(무엇이 잠겼나 `'ip'`·`'account'`, 둘 다면 `'ip'`)·직원 로그인은 IP 잠금이면 `IP_LOCKED`(로그인 화면이 '이 인터넷 주소에서 … 서비스 운영자에게 잠금 풀기를 요청' 안내)·슈퍼관리자 로그인도 같은 갈래·접속 기록 `details.lock`, `41cd36d` 문서. 가지 Preview(`workon-2gwmwwu52`) Ready 뒤 `main`. 배포 전 전체 시험 284파일 3,800개 통과·tsc 0.
- 되돌릴 때는 직전 `dpl_GWdyh7rShbk74VtYfQcfhVmBBef4`(cd377ec)로 promote.
- 배포 뒤 확인(로그인 없이 + 읽기 전용): `/login`·`/forgot-password`·`/super/login`·`/api/branding`·`/api/system/maintenance` 200, 운영 로그인 화면 JS 묶음에 `IP_LOCKED` 갈래가 들어 있음. 실행기 하트비트 10:15 KST(배포 뒤 첫 차례)·pg_cron 호출 200. 최근 24시간 critical 0건·최근 20분 warning 이상 0건.
- **확인하지 못한 것**: 실제 IP 잠금 때 화면에 안내가 뜨는 것(30번 틀려야 걸린다 — 운영에서 일부러 걸지 않음).

## 2026-11-17(아침 5): 슈퍼관리자 IP 로그인 잠금 확인·풀기 — 마이그레이션 없음

- 코드 배포 `dpl_GWdyh7rShbk74VtYfQcfhVmBBef4`(커밋 `cd377ec`, 2026-11-17 09:45 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `7b74b83`(아침 4 배포 기록), 기능 커밋 — `GET`·`DELETE /api/super/sign-in-ip-lock`(슈퍼관리자만, IP를 넣어 30분 안 실패 수·풀리는 때를 보고 그 IP 해시의 실패 기록을 지움, `super_admin_logs` `sign_in_ip_unlocked`에 가린 IP·지운 수만), 계정 관리 화면 위 'IP 로그인 잠금' 칸, `normalizeIp`·`maskIp`(잎 파일), `cd377ec` 문서. 가지 Preview(`workon-ag8y9nvq1`) Ready 뒤 `main`. 배포 전 전체 시험 283파일 3,796개 통과·tsc 0.
- 되돌릴 때는 직전 `dpl_43gfqdms1idttRnmDfb9ndj1GYJe`(01ef727)로 promote.
- 배포 뒤 확인(로그인 없이 + 읽기 전용): `/login`·`/forgot-password`·`/super/login`·`/api/branding`·`/api/system/maintenance` 200, IP 잠금 GET·DELETE 무인증 401, `/super/accounts` 무인증 307. 실행기 하트비트 09:50 KST(배포 뒤 첫 차례)·pg_cron 호출 200. 최근 24시간 critical 0건·최근 20분 warning 이상 0건.
- **확인하지 못한 것**(사용자 몫): 슈퍼관리자 계정 관리 화면의 'IP 로그인 잠금' 칸(로그인한 화면) — 아무 IP나 넣고 '확인'(읽기만).

## 2026-11-17(아침 4): 대리 접근 기록 없이는 들어가지 않음 — 마이그레이션 없음

- 코드 배포 `dpl_43gfqdms1idttRnmDfb9ndj1GYJe`(커밋 `01ef727`, 2026-11-17 09:21 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `12d1fa6`(아침 3 배포 기록), 기능 커밋 — 대리 접근은 `impersonation_logs`를 못 남기면 503(쿠키·세션 토큰 전에 끝냄, security·error 기록), 기관 만들기에서 기본 부서를 못 만들면 소속 없는 초대를 만들지 않고 경고(`org_default_department`, payment·critical), 일괄 실행 묶음 멈춤·마침 쓰기 오류를 던짐(멈춤을 못 쓰면 줄을 건너뛰지 않음), 결과를 받되 `error`를 받지 않는 쓰기(`const { data } = await …`)도 찾개가 잡음(`tests/batch-0126.test.ts`), `01ef727` 문서. 가지 Preview(`workon-gusp1akyy`) Ready 뒤 `main`. 배포 전 전체 시험 282파일 3,787개 통과·tsc 0.
- 되돌릴 때는 직전 `dpl_7vPwJSM4mH2qRXgqb6BQTrdcWbuu`(1499495)로 promote.
- 배포 뒤 확인(로그인 없이 + 읽기 전용): `/login`·`/forgot-password`·`/super/login`·`/api/branding`·`/api/system/maintenance` 200, 대리 접근·기관 만들기 무인증 401. 실행기 하트비트 09:25 KST(배포 뒤 첫 차례)·pg_cron 호출 200. 최근 24시간 critical 0건·최근 20분 warning 이상 0건.
- **확인하지 못한 것**(사용자 몫): 슈퍼관리자 화면에서 대리 접근이 평소처럼 들어가는지(기록이 남는 정상 경로) — 로그인한 화면.

## 2026-11-17(아침 3): 결과를 버리는 DB 쓰기 막기 — 마이그레이션 없음

- 코드 배포 `dpl_7vPwJSM4mH2qRXgqb6BQTrdcWbuu`(커밋 `1499495`, 2026-11-17 08:58 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `b2c04f9`(아침 2 배포 기록), `df1de00` — `tests/batch-0125.test.ts`가 `src` 전체에서 `await supabaseAdmin.from(…).insert|update|upsert|delete(…)` 문장(결과를 버림)을 찾아(`tests/helpers/discarded-writes.ts`) 이유를 적은 8곳 밖이면 실패, 끝낸 일괄 실행의 기다리던 줄 건너뛰기(`skipPendingItems` — 그만두기·실행기 멈춤·관리자 멈춤, 한 번 더·실패면 warning), 공지 읽음 저장 실패 500, 시스템 API 키 저장은 옛 키를 못 끄면 넣지 않음·오류 원문 대신 안내, 배포한 시험 판 비우기 실패 warning, `1499495` 문서. 가지 Preview(`workon-4csokexa9`) Ready 뒤 `main`. 배포 전 전체 시험 281파일 3,782개 통과·tsc 0.
- 되돌릴 때는 직전 `dpl_3rgAiWRjn4tBnoBkRfFFnfnD4BwD`(da13300)로 promote.
- 배포 뒤 확인(로그인 없이 + 읽기 전용): `/login`·`/forgot-password`·`/super/login`·`/api/branding`·`/api/system/maintenance` 200, 공지 읽음·시스템 키·일괄 실행 무인증 401. 실행기 하트비트 09:00 KST(배포 뒤 첫 차례)·pg_cron 호출 200(08:58~09:00 KST). 최근 24시간 critical 0건·최근 20분 warning 이상 0건.
- **확인하지 못한 것**: 새 기록·오류 응답은 해당 쓰기가 실패해야 나온다.

## 2026-11-17(아침 2): 로그인·비밀번호 쓰기 실패를 운영 기록에 — 마이그레이션 없음

- 코드 배포 `dpl_3rgAiWRjn4tBnoBkRfFFnfnD4BwD`(커밋 `da13300`, 2026-11-17 08:42 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `bf93de8`(아침 배포 기록), `d8537b3` — 로그인 실패 기록(`sign_in_failures`) 쓰기 실패를 `system_logs` security·error로(예전엔 돌려준 오류를 보지 않아 쓰기가 막히면 **잠금이 조용히 꺼졌다**), 성공 뒤 실패 기록 지우기 실패 warning, 마지막 로그인 시각을 못 적음 auth·error(장기 미접속 잠금이 잘못 걸릴 수 있음), 비밀번호 재설정 뒤 남은 링크를 못 끝냄·실패 뒤 열쇠를 못 돌려놓음·초대 차지를 못 풂 auth·warning(사람 id만), 슈퍼관리자 기관 API 키 저장은 세 쓰기 중 하나라도 실패하면 500, `logSystem`이 `system_logs`마저 못 쓰면 함수 로그(문구·코드만), `da13300` 문서. 가지 Preview(`workon-gstx96urt`) Ready 뒤 `main`. 배포 전 전체 시험 280파일 3,775개 통과·tsc 0(첫 전체 시험은 도중 시험 DB가 꺼져 업무 흐름 시험 32개가 연결 거부로 실패 — 다시 띄워 다시 돌림).
- 되돌릴 때는 직전 `dpl_2BwTFMpkQMfZBuhyi6UqxNF7Nwfs`(2d80737)로 promote.
- 배포 뒤 확인(로그인 없이 + 읽기 전용): `/login`·`/forgot-password`·`/super/login`·`/api/branding`·`/api/system/maintenance` 200, 슈퍼관리자 기관 API 키 PATCH 무인증 401, `/api/users` 403, 잘못된 재설정 링크 400. 실행기 하트비트 08:45 KST(배포 뒤 첫 차례)·pg_cron 호출 200(08:41~08:44 KST). 최근 24시간 critical 0건·최근 20분 warning 이상 0건.
- **확인하지 못한 것**: 새 운영 기록은 해당 쓰기가 실패해야 남는다(지금 운영에는 실패 없음).

## 2026-11-17(아침): 조용히 사라지던 쓰기 실패를 운영 기록에·슈퍼관리자 critical 알림 — 마이그레이션 없음

- 코드 배포 `dpl_2BwTFMpkQMfZBuhyi6UqxNF7Nwfs`(커밋 `2d80737`, 2026-11-17 08:02 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `7c118f4`(새벽 2 배포 기록), `d2304ff` — 사용 기록 쓰기 실패를 `system_logs` critical·payment로(`writeUsageLog`·업무 `writeUsage`, 비서·금지어 라우트가 직접 쓰던 곳도), 슈퍼관리자 조작·모델 정책 변경·로그인 기록 쓰기는 `writeAuditRow`(돌려준 오류를 실패로), 계약·기관 맞추기(옛 계약을 끝내지 못하면 새 계약 안 만듦·맞추기 실패는 화면 경고와 critical·다시 활성화는 계약 하나만·초대 저장 실패 안내), 앱 결과 보내기의 결과 기록 실패는 한 번 더·그래도 안 되면 critical, 대리 접근 끝낸 때 기록 오류, 슈퍼관리자 대시보드 최근 24시간 critical 띠·운영 기록 화면 주소 거르기(payment 카테고리), 5분 실행기의 critical 메일 알림(`src/lib/critical-alert.ts` — 한 시간에 한 번까지, `system_settings` `critical_log_alert` 조건부 차지), `2d80737` 문서. 가지 Preview(`workon-2tl7ofjqs`) Ready 뒤 `main`. 배포 전 전체 시험 279파일 3,763개 통과·tsc 0.
- 되돌릴 때는 직전 `dpl_GdB3cPcMcp3CrPmkEvKRU3uo4CuP`(688b022)로 promote.
- 배포 뒤 확인(로그인 없이 + 읽기 전용): `/login`·`/forgot-password`·`/super/login`·`/api/branding`·`/api/system/maintenance` 200, `/api/super/dashboard`·`/api/cron/app-schedules`·`/api/chat` 무인증 401. 실행기 하트비트 08:10 KST(배포 뒤 첫 차례)·pg_cron 호출 200(08:10~08:13 KST). 최근 24시간 critical 기록 0건이라 알림 행(`critical_log_alert`)은 아직 없음(보낼 것이 없어 차지하지 않음 — 기대대로), 최근 20분 warning 이상 0건.
- **확인하지 못한 것**(사용자 몫): 슈퍼관리자 대시보드 띠·운영 기록 화면 주소 거르기·계약/기관 화면 경고(로그인한 화면), critical 알림 메일의 실제 도착(critical 기록이 생겨야 감).

## 2026-11-17(새벽 2): 보안 로그 한 곳·실패를 운영 기록에·설정 화면 보안 로그 조회 고침 — 마이그레이션 없음

- 코드 배포 `dpl_GdB3cPcMcp3CrPmkEvKRU3uo4CuP`(커밋 `688b022`, 2026-11-17 00:27 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `3e54a07`(새벽 배포 기록), `08168fe` 보안 로그를 `logSecurityEvent`(`src/lib/security-log.ts`) 한 곳으로(직접 insert 11곳 — 돌려준 `{ error }`를 보지 않아 `security_logs`가 없던 동안 모두 조용히 버려졌다), 실패하면 `system_logs`(security, error)에 종류·코드, IP 차단 기록은 실제로 남겼을 때만 `logged:true`, 관리자 설정 화면 '보안 로그' 조회가 없는 `users.name`을 고르던 것을 `full_name`으로, 코드 쪽 스키마 검사가 내장 관계 칸·여러 줄 백틱 select도 봄, `688b022` 문서. 가지 Preview(`workon-p27ja38y0`) Ready 뒤 `main`. 배포 전 전체 시험 273파일 3,724개 통과·tsc 0(처음 돌린 전체 시험에서 원문 문자열을 보던 옛 시험 4개가 걸려 고친 뒤 다시 돌림).
- 되돌릴 때는 직전 `dpl_Hm5NiTn73wmwCUCJ7UDB9g1MZJH9`(48d3a0e)로 promote.
- 배포 뒤 확인(로그인 없이 + 읽기 전용): `/`·`/login`·`/forgot-password`·`/api/system/maintenance`·`/api/branding` 200, `/admin` 307, `/api/users` 403, `/api/security-logs` 401. 운영 DB에서 새 조회(`users:user_id (full_name, email)`)는 됨, 옛 조회(`name`)는 42703 — 이 화면은 늘 실패했었다. 0097 뒤 보안 로그 0행·기록 실패 0. pg_cron 호출 200(00:26~00:28 KST).
- **확인하지 못한 것**(사용자 몫): 관리자 설정 화면의 '보안 로그' 목록이 실제로 뜨는지, 보안 사건(비밀번호 바꾸기 등) 뒤 감사 화면에 쌓이는지 — 로그인한 화면.

## 2026-11-17(새벽): 코드 쪽 스키마 이름 검사 — 시험·문서만, 마이그레이션 없음

- 코드 배포 `dpl_Hm5NiTn73wmwCUCJ7UDB9g1MZJH9`(커밋 `48d3a0e`, 2026-11-17 00:08 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `43bb96b`(밤 8 배포 기록), `869097c` 시험 `tests/batch-0116.test.ts`·`tests/helpers/code-schema-refs.ts`(코드가 부르는 표·칸·함수가 시험 DB = 마이그레이션 전부에 있는지 — 앱 동작은 바뀌지 않음), `48d3a0e` 문서. 가지 Preview(`workon-7xypgwk4p`) Ready 뒤 `main`. 배포 전 전체 시험 272파일 3,715개 통과·tsc 0. 시험 DB에서 `users.password_hash`를 빼 보면 이 시험이 그 칸과 쓰는 파일을 짚고 실패하는 것을 확인(다시 넣음).
- 되돌릴 때는 직전 `dpl_8Up8xsGcuas2fgoKa5PczKJNEYtf`(bef20e7)로 promote.
- 배포 뒤 확인(로그인 없이): `/`·`/login`·`/forgot-password`·`/api/system/maintenance`·`/api/branding` 200, `/admin` 307, `/api/users` 403. pg_cron 호출 200(00:06~00:09 KST).

## 2026-11-16(밤 8): 운영 스키마 어긋남 검사(db:drift) — 마이그레이션 없음

- 코드 배포 `dpl_8Up8xsGcuas2fgoKa5PczKJNEYtf`(커밋 `bef20e7`, 2026-11-16 23:57 KST, `main` fast-forward, 사용자 "운영반영"). 들어간 커밋: `fa4f63f`(0097 파일·재발 방지 시험 — 운영 DB에는 밤 7에 이미 적용), `5484b00`(밤 7 배포 기록), `d42e7f9` `npm run db:drift`(`src/lib/schema-drift.ts`·`scripts/db-drift.mjs` — 운영자 명령, 앱 동작은 바뀌지 않음), `bef20e7` 문서. 가지 Preview(`workon-dmodhs442`) Ready 뒤 `main`. 배포 전 전체 시험 271파일 3,711개 통과·tsc 0.
- 되돌릴 때는 직전 `dpl_Fkt8PfjRqM4kQWLDhNHKmvacyjEB`(72e4551)로 promote.
- 배포 뒤 확인(로그인 없이): `/`·`/login`·`/forgot-password`·`/reset-password`·`/api/system/maintenance`·`/api/branding` 200, `/admin` 307, `/api/users` 403, 잘못된 링크의 재설정 400. **`npm run db:drift`**(시험 DB를 `work:testdb -- reset`으로 마이그레이션 97개 전부로 다시 만든 뒤): 기준·운영 모두 표·뷰 61·칸 798·함수 33, 빠진 것·형식 다름·RLS 꺼짐·운영에만 있는 것 모두 없음. pg_cron 호출 200(23:56~23:59 KST).
- **확인하지 못한 것**(사용자 몫, 밤 7과 같음): 실제 직원 주소로 비밀번호 찾기 메일·링크, 로그인한 화면의 비밀번호 바꾸기·관리자 재발급·직원 등록, 감사 화면 '보안 이벤트'.

## 2026-11-16(밤 7): 직원 비밀번호 찾기(0096) + 운영 스키마 어긋남 메우기(0097)

- **먼저 운영 DB에 0096 적용**(23:40 KST, 사용자 "운영반영"). 확인(읽기 전용): `password_reset_requests` 칸 일곱·꼴/해시 CHECK·색인 둘·RLS 켜짐·정책 0·anon 권한 없음·0행.
- 코드 배포 `dpl_Fkt8PfjRqM4kQWLDhNHKmvacyjEB`(커밋 `72e4551`, 23:42 KST, `main` fast-forward). 들어간 커밋: `1215990`(직전 배포 기록), `489e841` 비밀번호 찾기(로그인 화면 링크·`/forgot-password`·`/reset-password`·`POST /api/password-reset`·`/confirm`), `72e4551` 문서. 가지 Preview(`workon-bpxyiqilm`) Ready 뒤 `main`. 배포 전 전체 시험 269파일 3,700개 통과·tsc 0.
- **배포 뒤 확인에서 찾은 것**: 없는 주소로 비밀번호 찾기를 부르자 500. 원인은 이번 코드가 아니라 **운영 DB와 코드의 오래된 어긋남 두 곳** — ① `users.password_hash` 칸이 없었다(만드는 마이그레이션이 처음부터 없었고 시험 DB에도 없음 — 단위 시험은 가짜 DB라 못 잡음), ② 0002의 `security_logs` 표가 운영에 없었다. 그래서 운영에서는 내 비밀번호 바꾸기(사용자 읽기 실패)·관리자/슈퍼관리자 임시 비밀번호 재발급(**Auth 비밀번호만 바뀌고 해시 저장에서 오류 — 임시 비밀번호가 화면에 안 나옴**)·관리자 직원 등록·일괄 등록(이 칸에 씀)이 실패했을 것으로 보이고(코드·DB로 판단, 로그인해서 재현하지 않음), **모든 보안 로그가 조용히 버려졌고** 감사 화면 '보안 이벤트'는 읽지 못했다.
- **운영 DB에 0097 적용**(23:46 KST, 사용자 "0097 운영 적용") — `users.password_hash text` 추가(값은 모두 NULL)·`security_logs`를 0002 꼴로 만듦(RLS 켜짐·정책 0·anon 권한 없음). 코드는 바꾸지 않았다(배포 없음). 확인: 칸·표·RLS·anon users/security_logs 권한 없음·적용 기록.
- 0097 뒤 다시 확인(로그인 없이): 없는 주소·꼴이 아닌 주소의 비밀번호 찾기 요청 모두 같은 안내 200(세기용 줄 2개만 — 계정·열쇠 없음), 잘못된·무작위 링크의 재설정 400 '만료되었거나 이미 쓰였습니다', `/`·`/login`·`/forgot-password`·`/reset-password`·`/api/system/maintenance` 200, pg_cron 호출 200(23:44~23:46, 하트비트 23:45).
- 되돌릴 때는 직전 `dpl_2A4EFi272R697p988fngEwKxmx3r`(be7968f)로 promote(0096·0097은 남겨도 해가 없다 — 0097은 오히려 남겨야 한다).
- **확인하지 못한 것**(사용자 몫): 실제 직원 주소로 메일이 오고 링크로 비밀번호가 바뀌는 끝까지의 흐름, 0097 뒤 '내 비밀번호 바꾸기'·관리자 '비밀번호 재발급'·직원 등록이 실제로 되는지(로그인한 화면 — 0097 전 재발급을 눌렀던 직원이 있으면 그 직원의 비밀번호는 알 수 없는 임시 값이니 다시 재발급해야 한다), 보안 로그가 감사 화면에 쌓이는지.
- **0097 파일·시험(`tests/batch-0114.test.ts`)은 로컬 커밋만**이다 — 다음 배포 때 함께 올라간다(코드 변화 없음).

## 2026-11-16(밤 6): 장기 미접속 계정 잠금(0095, 기관이 켤 때만)·기관 정보는 기관 전체 관리자만

- **배포 전 운영 확인(읽기 전용)**: 기관 정보 수정을 기관 전체 관리자만으로 좁혀 잃는 사람이 있는지 — 두 기관 모두 최상위 부서 관리자 1명·하위 부서 관리자 0명(잃는 사람 없음).
- **먼저 운영 DB에 0095 적용**(2026-11-16 23:22 KST, 사용자 "운영반영"). 적용 뒤 확인(읽기 전용): `organizations.dormant_lock_days` smallint·`dormant_lock_since` timestamptz·`users.reactivated_at` timestamptz, CHECK(30~365·켤 때 켠 때 필수), 켠 기관 0, 두 표 RLS 켜짐, anon 읽기 권한 없음, 적용 기록 있음.
- 그다음 코드 배포 `dpl_2A4EFi272R697p988fngEwKxmx3r`(커밋 `be7968f`, 2026-11-16 23:24 KST, `main` fast-forward — GitHub 연동). 되돌릴 때는 직전 `dpl_6MHzJw12fr5g1zyYMusMxTiAGJ9Q`(c77acd2)로 promote한다(0095는 남겨도 옛 코드가 읽지 않는다 — 잠금이 다시 꺼지고, 기관 정보 수정이 하위 부서 관리자에게도 다시 열린다).
- 들어간 커밋: `23e06f4`(직전 배포 기록), `c5ebae6` 장기 미접속 잠금(기관 전체 관리자 '기관 정보' 화면에서 30~365일로 켬·켠 때부터 셈, 직원 로그인 두 길이 비밀번호 확인 뒤 기간이 지났으면 사용 중지로 돌리고 `ACCOUNT_DORMANT`, '다시 사용'은 `reactivated_at`부터 다시 셈) + 기관 정보 PATCH는 기관 전체 관리자만, `be7968f` 문서.
- **배포 전**: 가지 Preview(`be7968f`, `workon-3hxm9ytee`) Ready를 확인한 뒤 `main`에 올렸다. 시험 DB(0001~0095)를 띄운 전체 시험 268파일 3,685개 통과·tsc 0.
- 배포 뒤 확인(로그인 없이, 운영 주소): `/`·`/login`·`/api/system/maintenance`·`/api/branding` 200, `/admin/organization` 307, `GET·PATCH /api/admin/organization`·`PUT /api/admin/organization/dormant-lock` 403, 없는 계정으로 직원 로그인 401(로그인 길이 그대로 돎). pg_cron 호출 200(23:24~23:26 KST, 실행기 하트비트 23:25).
- **확인하지 못한 것**(사용자 몫): 로그인한 화면을 브라우저로 보지 않았다 — 평소 로그인이 그대로 되는지(가장 중요 — 성공 로그인마다 잠금 확인 한 번), 기관 정보 화면의 '장기 미접속 계정 잠금' 켜기·끄기. 잠금이 실제로 걸리는 것은 기간(최소 30일)이 지나야 보인다 — 자동 시험만.

## 2026-11-16(밤 5): 기관 관리자의 계정 사용 중지·다시 사용

- 2026-11-16 23:11 KST 배포 `dpl_6MHzJw12fr5g1zyYMusMxTiAGJ9Q`(커밋 `c77acd2`, `main` fast-forward — GitHub 연동). 사용자 선택("운영반영"). 마이그레이션 없음. 되돌릴 때는 직전 `dpl_Faj9374W424prRDUKK44tmWyRbKu`(c9a7f4c)로 promote한다(기관 관리자의 사용 중지·다시 사용 단추만 빠진다 — 이미 끈 계정은 꺼진 채, 슈퍼관리자가 켤 수 있다).
- 들어간 커밋: `876298b`(직전 배포 기록), `e51b873` 기관 관리자의 계정 사용 중지·다시 사용(`POST /api/users/[id]/active` — 관리 범위 직원만·본인 안 됨·대리 접근 막음·슈퍼관리자 계정 제외·끌 때 사유·보안 로그 high, 사용자 관리 목록 '사용 중지됨'·단추·거르기(사용 중지·90일 넘게 로그인 안 함·기록 없음)), `c77acd2` 문서.
- **배포 전**: 가지 Preview(`c77acd2`, `workon-hgf4oj41f`) Ready를 확인한 뒤 `main`에 올렸다. 시험 DB(0001~0094)를 띄운 전체 시험 267파일 3,673개 통과·tsc 0.
- 배포 뒤 확인(로그인 없이, 운영 주소): `/`·`/login`·`/api/system/maintenance`·`/api/branding` 200, `GET /api/users` 403, `POST /api/users/{id}/active` 403. pg_cron 호출 200(23:12·23:13 KST, 실행기 하트비트 23:10).
- **확인하지 못한 것**(사용자 몫): 관리자로 로그인해 시험 계정을 '사용 중지'하면 그 계정의 열린 로그인이 30초 안에 끝나고 다시 로그인이 막히는지, '다시 사용'으로 되돌아오는지, 목록 거르기를 브라우저로 보지 않았다.

## 2026-11-16(밤 4): 내 로그인 기록

- 2026-11-16 23:00 KST 배포 `dpl_Faj9374W424prRDUKK44tmWyRbKu`(커밋 `c9a7f4c`, `main` fast-forward — GitHub 연동). 사용자 선택("운영반영"). 마이그레이션 없음. 되돌릴 때는 직전 `dpl_GLbdYZDaKuAn5VhAuzxCfFdLo7vj`(f40aad7)로 promote한다(내 로그인 기록 화면만 빠진다).
- 들어간 커밋: `b7b4d62`(직전 배포 기록), `ff9be64` 내 로그인 기록(사용자 메뉴 '비밀번호·로그인 기록' 아래 최근 90일·30건 — `GET /api/my/sign-ins` 세션 본인만·대리 접근 403·브라우저 정보는 '윈도우 · 크롬' 같은 짧은 꼴만, 최근 30일 실패 수 경고, 임시 비밀번호로 묶인 동안은 숨김), `c9a7f4c` 문서.
- **배포 전**: 가지 Preview(`c9a7f4c`, `workon-ez8j0zxx5`) Ready를 확인한 뒤 `main`에 올렸다. 시험 DB(0001~0094)를 띄운 전체 시험 266파일 3,667개 통과·tsc 0.
- 배포 뒤 확인(로그인 없이, 운영 주소): `/`·`/login`·`/my/password`·`/api/system/maintenance`·`/api/branding` 200, `GET /api/my/sign-ins` 401. pg_cron 호출 200(23:00~23:02 KST, 실행기 하트비트 23:00).
- **확인하지 못한 것**(사용자 몫): 로그인해서 '비밀번호·로그인 기록' 화면 아래 내 최근 로그인이 기기·IP와 함께 보이는지 브라우저로 보지 않았다(기록은 0094 배포 뒤 로그인부터 남는다).

## 2026-11-16(밤 3): 직원 접속 기록(0094)

- **먼저 운영 DB에 0094 적용**(2026-11-16 22:46 KST, 사용자 "운영반영"). 적용 뒤 확인(읽기 전용): `access_logs.department_id` uuid(부서 외래 키 — 지우면 비움)·색인 `access_logs_department_created_idx`, `users.last_sign_in_at` timestamptz, 두 표 RLS 켜짐, anon 읽기 권한 없음, 적용 기록 있음.
- 그다음 코드 배포 `dpl_GLbdYZDaKuAn5VhAuzxCfFdLo7vj`(커밋 `f40aad7`, 2026-11-16 22:48 KST, `main` fast-forward — GitHub 연동). 되돌릴 때는 직전 `dpl_BiMX4HKJTBX3uLw8Af2rtRvFT8Gc`(cdec0d8)로 promote한다(0094는 남겨도 옛 코드가 읽지 않는다 — 직원 접속 기록만 다시 안 남는다).
- 들어간 커밋: `ab6f624`(직전 배포 기록), `9f00146` 직원 접속 기록(로그인 두 길의 성공·실패·잠김·거절을 `access_logs`에 사람·부서·기관·IP·브라우저로, 성공이면 `users.last_sign_in_at`, 입력한 이메일은 남기지 않음, 기관 관리자 감사 '접속 기록(로그인)'·사용자 목록 '최근 로그인'), `f40aad7` 문서.
- **배포 전**: 가지 Preview(`f40aad7`, `workon-2jhenebra`) Ready를 확인한 뒤 `main`에 올렸다. 시험 DB(0001~0094)를 띄운 전체 시험 265파일 3,661개 통과·1개 실패(`batch-0103`이 바뀐 줄 모양을 글자 그대로 찾던 것 — 시험만 고쳐 통과, 동작은 같음)·tsc 0.
- 배포 뒤 확인(로그인 없이, 운영 주소): `/`·`/login`·`/api/system/maintenance`·`/api/branding` 200, `GET /api/users`·`/api/admin/audit-logs?kind=access` 403. **없는 계정(`nobody-check@example.invalid`)으로 직원 로그인 한 번**(NextAuth credentials, 401) → 운영 `access_logs`에 `login_failed`·사람 없음·부서 없음·IP 있음·`/login` 한 줄(이메일은 남지 않음 — 그 이메일 해시의 로그인 실패 한 줄도 `sign_in_failures`에 남고 하루 뒤 정리). pg_cron 호출 200(22:49·22:50 KST, 실행기 하트비트 22:50).
- **확인하지 못한 것**(사용자 몫): 실제 계정으로 로그인한 뒤 관리자 감사 화면 '접속 기록(로그인)'에 그 로그인이 보이는지, 사용자 관리 목록에 '최근 …'이 보이는지 브라우저로 보지 않았다.

## 2026-11-16(밤 2): 임시 비밀번호는 비밀번호부터 바꾸기·슈퍼관리자 재발급(0093)

- **먼저 운영 DB에 0093 적용**(2026-11-16 22:32 KST, 사용자 "운영반영"). 적용 뒤 확인(읽기 전용): `users.password_must_change` boolean·NOT NULL·기본 false, 참인 행 0(소급 없음), `users` RLS 켜짐, anon 읽기 권한 없음, 적용 기록 있음.
- 그다음 코드 배포 `dpl_BiMX4HKJTBX3uLw8Af2rtRvFT8Gc`(커밋 `cdec0d8`, 2026-11-16 22:34 KST, `main` fast-forward — GitHub 연동). 되돌릴 때는 직전 `dpl_HbaCwRm7YpZFn21ZSpeCSXtvSvSo`(d464175)로 promote한다(0093은 남겨도 옛 코드가 읽지 않는다 — 임시 비밀번호로도 다른 화면이 다시 열린다).
- 들어간 커밋: `3904ae6`(직전 배포 기록), `30b9c5e` 임시 비밀번호 표시(관리자 등록·CSV 일괄 등록·재발급이 켜고 본인 바꾸기가 끔 — 켜진 동안 미들웨어가 비밀번호 바꾸기 화면·API·로그인 화면·점검·브랜딩만 열고 화면은 `/my/password?required=1`, API는 403, 대리 접근은 묶지 않음) + 슈퍼관리자 '비밀번호 재발급'(`POST /api/super/accounts/users/[id]/password-reset` — 직원 계정만·비활성 막음·`super_admin_logs`), `cdec0d8` 문서.
- **배포 전**: 가지 Preview(`cdec0d8`, `workon-66zxayl8j`) Ready를 확인한 뒤 `main`에 올렸다. 시험 DB(0001~0093)를 띄운 전체 시험 264파일 3,653개 통과·tsc 0.
- 배포 뒤 확인(로그인 없이, 운영 주소): `/`·`/login`·`/my/password`·`/api/system/maintenance`·`/api/branding` 200, `GET /api/users` 403, `POST /api/users/{id}/password-reset` 403, `POST /api/super/accounts/users/{id}/password-reset` 401, `POST /api/my/password` 401. pg_cron 호출 200(22:35·22:36 KST, 실행기 하트비트 22:35).
- **확인하지 못한 것**(사용자 몫): 로그인한 화면을 브라우저로 보지 않았다 — 평소 로그인이 그대로 쓰이는지, 임시 비밀번호(새로 등록하거나 재발급한 시험 계정)로 들어오면 '비밀번호 바꾸기'로 가고 다른 화면·API가 막히는지, 바꾼 뒤 새 비밀번호로 다시 들어오면 평소처럼 쓰이는지, 슈퍼관리자 '비밀번호 재발급'이 임시 비밀번호를 보이는지.

## 2026-11-16(밤): 비밀번호를 바꾸면 모든 로그인 끝내기·관리자 임시 비밀번호 재발급(0092)

- **먼저 운영 DB에 0092 적용**(2026-11-16 22:16 KST, 사용자 "운영반영"). 적용 뒤 확인(읽기 전용): `users.password_changed_at` timestamptz·비어도 됨, `users` RLS 켜짐, anon 읽기 권한 없음, 값이 있는 행 0, 적용 기록 있음.
- 그다음 코드 배포 `dpl_HbaCwRm7YpZFn21ZSpeCSXtvSvSo`(커밋 `d464175`, 2026-11-16 22:18 KST, `main` fast-forward — GitHub 연동). 되돌릴 때는 직전 `dpl_Dejdo6yJErcBCcvPZZ99vz2Q8jrS`(2fc3776)로 promote한다(0092는 남겨도 옛 코드가 읽지 않는다 — 바꾼 뒤 다른 기기 끊기·재발급만 빠진다).
- 들어간 커밋: `0704ba9`(직전 배포 기록), `867ecd5` 비밀번호 바꾼 때(본인 바꾸기·관리자 재발급이 적고 미들웨어가 그보다 앞 초에 로그인한 토큰을 끝냄 — 로그인한 때는 토큰 `authAt`, 옛 토큰은 `iat`) + 관리자 '비밀번호 재발급'(`POST /api/users/[id]/password-reset` — 관리 범위·본인/대리 접근/비활성 막음, Auth·해시 둘 다, 잠금 풀기, 안내 메일, 응답에 한 번만, 보안 로그 high), `d464175` 문서.
- **배포 전**: 가지 Preview(`d464175`, `workon-5sx0ep394`) Ready를 확인한 뒤 `main`에 올렸다. 시험 DB(0001~0092)를 띄운 전체 시험 263파일 3,643개 통과·tsc 0.
- 배포 뒤 확인(로그인 없이, 운영 주소): `/`·`/login`·`/my/password`·`/api/system/maintenance`·`/api/branding`·`/login?error=password_changed` 200, `GET /api/users` 403, `POST /api/users/{id}/password-reset` 403, `POST /api/my/password` 401. pg_cron 호출 200(22:19~22:21 KST, 실행기 하트비트 22:20).
- **확인하지 못한 것**(사용자 몫): 로그인한 화면을 브라우저로 보지 않았다 — 평소 로그인이 끊기지 않는지(가장 중요 — 새 미들웨어가 모든 로그인 요청에서 이 칸을 읽는다), 비밀번호를 바꾸면 다른 브라우저의 로그인이 30초 안에 끝나는지, 관리자 '비밀번호 재발급'이 임시 비밀번호를 보이고 그 비밀번호로 로그인되는지. 이번 배포 전에 로그인한 세션은 `authAt`이 없어 세션을 다시 쓰면 빠져나갈 수 있다(30일 안에 사라짐).

## 2026-11-16(오후 3): 내 비밀번호 바꾸기

- 2026-11-16 17:01 KST 배포 `dpl_Dejdo6yJErcBCcvPZZ99vz2Q8jrS`(커밋 `2fc3776`, `main` fast-forward — GitHub 연동). 사용자 선택("운영반영"). 마이그레이션 없음. 되돌릴 때는 직전 `dpl_ERUWju7vd6U5WJprQdh548mL1xG4`(87731e2)로 promote한다(비밀번호 바꾸기 화면·API만 빠진다 — 이미 바꾼 비밀번호는 그대로).
- 들어간 커밋: `0726872`(직전 배포 기록), `549a4f6` 내 비밀번호 바꾸기(사용자 메뉴 '비밀번호 바꾸기' `/my/password` → `POST /api/my/password` — 세션 본인만·대리 접근 403, 지금 비밀번호를 로그인과 같은 두 길로 확인하고 틀리면 로그인 실패로 셈·잠긴 계정 429, 세 종류 8자·두 종류 10자, Auth 비밀번호와 `password_hash`를 함께 맞춤, 보안 로그 `password_changed`), `2fc3776` 문서.
- **배포 전**: 가지 Preview(`2fc3776`, `workon-m187rso1i`) Ready를 확인한 뒤 `main`에 올렸다. 시험 DB(0001~0091)를 띄운 전체 시험 262파일 3,627개 통과·tsc 0.
- 배포 뒤 확인(로그인 없이, 운영 주소 — 대화 세션이 끊겨 22:05 KST에 확인): 운영 주소가 이 배포를 가리킴, `/`·`/login`·`/my/password`·`/api/system/maintenance`·`/api/branding` 200, `POST /api/my/password` 401, `GET /api/my/password` 405. pg_cron 호출 200(22:03~22:05 KST, 실행기 하트비트 22:05).
- **확인하지 못한 것**(사용자 몫): 로그인해서 비밀번호를 실제로 바꿔 보고 새 비밀번호로 다시 로그인되는지, 옛 비밀번호가 거절되는지(관리자가 등록한 임시 비밀번호 계정 하나와 가입 계정 하나) 브라우저로 보지 않았다(자동 시험만). 이미 열린 다른 기기의 로그인은 끝내지 않는다.

## 2026-11-16(오후 2): 직원 세션 계정 확인

- 2026-11-16 16:02 KST 배포 `dpl_ERUWju7vd6U5WJprQdh548mL1xG4`(커밋 `87731e2`, `main` fast-forward — GitHub 연동). 사용자 선택("운영반영"). 마이그레이션 없음. 되돌릴 때는 직전 `dpl_CbdxBhpsBMzXrJCHJpJzKpi9DjMJ`(015a981)로 promote한다(되돌리면 비활성·탈퇴·권한/소속이 바뀐 계정의 옛 로그인이 다시 만료까지 쓰인다).
- 들어간 커밋: `21bac36`(직전 배포 기록), `530ad07` 직원 세션 계정 확인(미들웨어가 토큰이 있는 요청마다 계정을 서비스 키로 다시 봄 — 30초 기억, 비활성·탈퇴·역할/부서가 토큰과 다르면 세션 쿠키를 지우고 API 401·화면은 로그인으로, 못 읽으면 10분 안의 마지막 값·없으면 받음, 대리 접근은 들어온 슈퍼관리자도 활성이어야·활성 관리자로만 들어감·서명 비밀값은 config에서), `87731e2` 문서.
- **배포 전**: 가지 Preview(`87731e2`, `workon-gdpegwrid`) Ready를 확인한 뒤 `main`에 올렸다(Preview는 Vercel 로그인 보호라 curl로는 302만 보임). 시험 DB(0001~0091)를 띄운 전체 시험 261파일 3,614개 통과·tsc 0.
- 배포 뒤 확인(로그인 없이, 운영 주소): `/`·`/login`·`/signup`·`/super/login`·`/api/system/maintenance`·`/api/branding` 200, `GET /api/users` 403(위조 세션 쿠키도 403 — 서명이 틀린 토큰은 계정 확인 전에 버려짐), `GET /api/super/accounts/users` 401, `POST /api/chat` 401. pg_cron 호출 200(16:05~16:07 KST, 실행기 하트비트 16:05).
- **확인하지 못한 것**(사용자 몫): 로그인한 직원으로 평소처럼 쓸 수 있는지(정상 계정이 끊기지 않는지), 비활성화한 직원이 30초 안에 로그인 화면으로 가는지, 부서를 옮긴 직원에게 '권한이나 소속이 바뀌어' 안내가 뜨는지를 브라우저로 보지 않았다(자동 시험만).

## 2026-11-16(오후): 관리자 로그인 잠금 풀기

- 2026-11-16 15:03 KST 배포 `dpl_CbdxBhpsBMzXrJCHJpJzKpi9DjMJ`(커밋 `015a981`, `main` fast-forward — GitHub 연동). 사용자 선택("운영반영"). 마이그레이션 없음. 되돌릴 때는 직전 `dpl_EmY2ubUhpVJziZ7iyKJ2VaX3Cc1Q`(a66381c)로 promote한다(잠금 자체는 그대로 돌고 풀기 화면만 빠진다).
- 들어간 커밋: `635a471`(직전 배포 기록), `c2bb9ec` 관리자 로그인 잠금 풀기(기관 관리자 '사용자 관리'·슈퍼관리자 '계정 관리' 두 표에 잠김·풀리는 때·'잠금 풀기' — 기관 관리자는 관리 범위 직원의 직원 로그인 잠금만·보안 로그 `sign_in_unlocked`, 슈퍼관리자는 두 잠금을 함께·`super_admin_logs`, IP 잠금은 그대로), `015a981` 문서.
- **배포 전**: 가지 Preview(`015a981`, `workon-llh0ofm9q`) Ready를 확인한 뒤 `main`에 올렸다. 시험 DB(0001~0091)를 띄운 전체 시험 260파일 3,602개 통과·tsc 0.
- 배포 뒤 확인(로그인 없이, 운영 주소): `/`·`/login`·`/api/system/maintenance`·`/api/branding` 200, `GET /api/users` 403, `GET /api/super/accounts/users`·`/api/super/accounts/super-admins` 401, `DELETE /api/users/{id}/sign-in-lock` 403, `DELETE /api/super/accounts/users/{id}/sign-in-lock` 401. pg_cron 호출 200(15:05~15:07 KST, 실행기 하트비트 15:05).
- **확인하지 못한 것**(사용자 몫): 로그인해 잠긴 계정이 목록에 '로그인 잠김 · 시:분 풀림'으로 보이고 '잠금 풀기'로 풀리는지 브라우저로 보지 않았다(자동 시험만).

## 2026-11-16(아침): 로그인 실패 잠금(0091)

- **먼저 운영 DB에 0091 적용**(2026-11-16 08:3x KST, 사용자 "운영반영"). 적용 뒤 확인(읽기 전용): `sign_in_failures` 칸 다섯(`ip_hash`만 비어도 됨)·CHECK 셋·색인 셋(기본 키 포함)·RLS 켜짐·정책 0, anon·authenticated 읽기·쓰기·지우기 권한 없음, service_role 읽기·쓰기·지우기 있음, RLS 꺼진 public 표 0.
- 그다음 코드 배포 `dpl_EmY2ubUhpVJziZ7iyKJ2VaX3Cc1Q`(커밋 `a66381c`, 2026-11-16 08:38 KST, `main` fast-forward — GitHub 연동). 들어간 커밋: `dfdcc1a`(직전 배포 기록), `d1f0382` 로그인 실패 잠금(직원 로그인 두 길·슈퍼관리자 로그인 — 한 계정 30분 5번·한 IP 30번이면 잠금, 이메일·IP는 SHA-256만, 실패 기록을 못 읽으면 막지 않음), `a66381c` 문서. 되돌릴 때는 직전 `dpl_EZBC35Zxpf8zfC9yFLUrAgchEmeF`(5dab6f2)로 promote한다 — 0091은 되돌리지 않아도 된다(옛 코드는 이 표를 읽지 않는다).
- **배포 전**: 가지 Preview(`a66381c`, `workon-m36z87d6h`) Ready를 확인한 뒤 `main`에 올렸다. 시험 DB(0001~0091)를 띄운 전체 시험 259파일 3,588개 통과·tsc 0.
- 배포 뒤 확인(로그인 없이, 운영 주소): `/`·`/login`·`/api/system/maintenance`·`/api/branding` 200, `/api/super/dashboard` 401. 없는 계정(`nobody@example.invalid`)으로 `POST /api/super/auth/login` 401 → 운영 `sign_in_failures`에 한 줄(그 이메일의 해시만) 쌓인 것을 확인 — 실패 기록이 실제로 남는다(이 줄은 30분 뒤 판정에서 빠지고 하루 뒤 치워진다). pg_cron 호출 200(08:44~08:46 KST, 실행기 하트비트 08:45).
- **확인하지 못한 것**(사용자 몫): 직원 로그인 화면에서 다섯 번 틀린 뒤 잠김 안내가 보이는지 브라우저로 보지 않았다(자동 시험만). 관리자가 잠금을 직접 푸는 화면은 없다(30분 기다림).

## 2026-11-13(오후): 공개 키로 열려 있던 DB 닫기(0090)·미들웨어 서비스 키·비활성 슈퍼관리자 토큰

- **먼저 운영 DB에 0090 적용**(2026-11-13 16:0x KST, 사용자 "운영반영") — 코드와 상관없이 적용만으로 누출이 닫힌다. 적용 전 운영 확인(읽기 전용·수만): 브라우저에 실린 공개 키(anon)로 PostgREST를 부르면 RLS가 꺼진 표 여섯(`agent_history` 48행 — 비서 판 사본·지시문, `chat_attachments` 3행 — 첨부 이름·요약, `schema_migrations` 88행, `agent_templates`·`common_documents`·`generated_files` 0행)을 읽을 수 있었고 이 표들에 INSERT·UPDATE·DELETE·TRUNCATE 권한까지 있었다. 뷰 `v_organization_summary`(기관 2행 — 담당자 이름·메일·요금)·`v_monthly_billing`, 대시보드에서 만든 정책 `departments_select_all`이 걸린 `departments`(4행)도 읽혔다. 공개 역할 정책은 10개(마이그레이션 밖에서 만든 것).
- 적용 뒤 확인(읽기 전용): RLS 꺼진 public 표 0, public·anon·authenticated 정책 0, anon·authenticated 표 권한 0, 뷰 anon 읽기 없음, service_role 권한 59 그대로, 적용 기록 있음. 공개 키로 다시 부르면 표·뷰 모두 401(42501), 서비스 키는 그대로 읽힘. 옛 코드가 도는 운영 주소 `/login`·`/signup`·`/api/system/maintenance`·`/api/branding` 200.
- 그다음 코드 배포 `dpl_EZBC35Zxpf8zfC9yFLUrAgchEmeF`(커밋 `5dab6f2`, 2026-11-13 16:12 KST, `main` fast-forward — GitHub 연동). 들어간 커밋: `205cf4f`(직전 배포 기록), `2cad4a6` 0090·업무 DB 시험의 거절 코드(트리거 23514 또는 권한 42501), `cde9c6e` 미들웨어가 점검 모드·접속 허용 IP를 서비스 키로 읽기(예전엔 공개 키라 RLS에 막혀 **두 기능이 한 번도 걸리지 않았다** — 운영은 점검 모드 꺼짐·허용 IP 쓰는 기관 없음이라 동작 변화 없음)·`/super` 화면·`/api/super` API·점검 모드 통과 때 슈퍼관리자 계정 상태를 DB로 다시 보기(30초 기억 — 비활성화하면 30초 안에 막힘), `5dab6f2` 문서. 되돌릴 때는 직전 `dpl_3xSQhSMwhu3xd55PV9peH1QBLkXJ`(b53cd9f)로 promote한다 — 0090은 되돌리지 않는다(앱은 서비스 키로만 표를 써 영향 없음).
- **배포 전**: 가지 Preview(`5dab6f2`, `workon-k9erfta2w`) Ready를 확인한 뒤 `main`에 올렸다. 시험 DB(0001~0090)를 띄운 전체 시험 258파일 3,577개 통과·tsc 0.
- 배포 뒤 확인(로그인 없이, 운영 주소): `/login`·`/signup`·`/super/login`·`/api/system/maintenance`·`/api/branding` 200, `/super` 307, `/api/super/accounts/users`(토큰 없음·위조 토큰) 401, `POST /api/chat`·`GET /api/forbidden-words` 401. pg_cron 호출 200(16:13~16:15 KST, 실행기 하트비트 16:15).
- **확인하지 못한 것**(사용자 몫): 로그인한 화면(직원·관리자·슈퍼관리자)을 이 배포 뒤 브라우저로 보지 않았다. 슈퍼관리자 비활성화 → 30초 안에 막힘은 운영에서 재현하지 않았다(자동 시험만).

## 2026-11-13(아침): 보안 고침 넷(금지어 범위·로그인 소속·초대 링크·슈퍼관리자 인증)·법령 본문 조회·예산 빠른 확인

- 2026-11-13 08:46 KST 배포 `dpl_3xSQhSMwhu3xd55PV9peH1QBLkXJ`(커밋 `b53cd9f`, `main` fast-forward — GitHub 연동). 사용자 선택("운영반영"). 마이그레이션 없음. 되돌릴 때는 직전 `dpl_FU8PY7wDumqiRZMb2pQnhwz5Z5Zn`(2bad33c — 08:20에 같은 커밋을 다시 배포한 것, 그 전 `dpl_D8b2uKspFxPu3VNTzcUvahiNcQFy`)으로 promote한다. 되돌리면 아래 보안 구멍이 다시 열린다.
- 들어간 커밋: `cb59101`(직전 배포 기록), `46b903e` 조회 단계 행정규칙·법령해석례 본문·국가법령정보 거절 까닭([조회 단계](APP_LOOKUP_STEPS.md)), `99d28e0` 앱 예약 실행기의 15분 예산 알림 빠른 확인([예산 알림](BUDGET_ALERTS.md)), `2af2d8b` 금지어 목록·고치기를 관리 범위로·대화 필터는 상위 부서 금지어까지(목록에 기관 조건이 없어 **모든 기관의 금지어가 보였다**), `f94d88a` 로그인이 소속을 추측하지 않음(공개 가입한 Auth 계정이 **가장 오래된 부서 = 첫 기관 직원**이 되던 길·하드코딩 관리자 이메일 제거), `741a0bb` 초대 가입은 초대받은 이메일로만·한 링크 한 계정, `5778778` 슈퍼관리자 설정 막이(운영 슈퍼관리자가 둘이라 `maybeSingle()` 막이가 열려 있었다)·비활성 슈퍼관리자 로그인 거절·운영에서 서명 비밀값 고정 값 거절, `b53cd9f` 문서.
- **배포 전**: 운영 DB 읽기 전용 확인 — 금지어는 한 기관 6개(모두 최상위 부서), 부서 없는 사용자 0, `users` 행 없는 Auth 계정 1(이제 로그인 못 함 — 의도), Supabase 공개 가입 켜짐(`disable_signup: false`)·메일 확인 필요, 슈퍼관리자 2명. Vercel 운영 환경 변수 `SUPER_JWT_SECRET`·`SUPER_ADMIN_SETUP_KEY` 있음(이름만 확인). 가지 Preview(`b53cd9f`, `workon-c4inxjxfq`) Ready를 확인한 뒤 `main`에 올렸다. 시험 DB를 띄운 전체 시험 257파일 3,567개 통과·tsc 0. 08:20 KST의 운영 배포(`dpl_FU8PY7…`)는 같은 커밋 `2bad33c`의 재배포(사용자 — 법령 OC 키 반영으로 보임)라 그대로 진행했다.
- 배포 뒤 확인(로그인 없이, 운영 주소): `/login`·`/signup`·`/super/login` 200, `/super` 307(위조 토큰도 307), `GET /api/forbidden-words` 401, `POST /api/chat`·`/api/apps/webhook`·`GET /api/super/accounts/users`·`/api/cron/app-schedules` 401, `POST /api/super/auth/setup`(틀린 키) 403, `POST /api/super/auth/login`(틀린 계정) 401, `POST /api/signup`(빈 몸) 400. pg_cron 호출 200(08:48~08:50 KST, 실행기 하트비트 08:50).
- **확인하지 못한 것**(사용자 몫): 로그인해 관리자 금지어 화면(부서 이름 표시)·초대 링크 가입(이메일 칸 잠김)·슈퍼관리자 로그인을 브라우저로 보지 않았다. 예산 빠른 확인은 KST :00·:15·:30·:45 차례에만 돌아 배포 뒤 첫 차례(09:00)는 보지 않았다. 법령 본문 조회는 국가법령정보에 서버 주소를 등록하기 전까지 실제 응답으로 확인할 수 없다. 이미 발급된 슈퍼관리자 토큰은 비활성화해도 24시간 남는다(남은 공백).

## 2026-11-12(밤): 문서 찾기 평가 — 같은 세트로 잰 다른 비서

- 2026-11-12 21:47 KST 배포 `dpl_D8b2uKspFxPu3VNTzcUvahiNcQFy`(커밋 `2bad33c`, `main` fast-forward — GitHub 연동). 사용자 선택("운영반영"). 마이그레이션 없음. 되돌릴 때는 직전 `dpl_87QcnsBwRkxrCyUCCW7PUjWtkM28`(82db02f)로 promote한다(새 실행의 `summary.setKey`는 남아도 해가 없다).
- 들어간 커밋: `0cb2766`(직전 배포 기록), `843e5a2` 세트 지문(`ragEvalSetKey`, 새 실행 `summary.setKey`)·`GET /api/admin/rag-eval?across=<실행 id>`(같은 세트로 잰 다른 비서마다 가장 최근 실행의 요약 — 평가할 수 있는 비서만)·평가 결과 위 '같은 세트로 잰 다른 비서'([일괄 평가](RAG_EVAL.md)), `2bad33c` 문서.
- **배포 전**: 가지 Preview(`2bad33c`, `workon-jxwdyf29c`) Ready를 확인한 뒤 `main`에 올렸다(웹훅이 제때 왔다). 시험 DB를 띄운 전체 시험 251파일 3,525개 통과(불러오지 못한 파일 0)·tsc 0. 새 조회 조건(`summary->>setKey`·`summary->setKey` is null)은 운영 API로 읽기 전용으로 한 번 돌려 확인했다(운영 평가 기록 0개라 실제 비교는 보지 못함).
- 배포 뒤 확인(로그인 없이, 운영 주소): `/login` 200, `/admin/documents` 307, `GET /api/admin/rag-eval?across=…`·`?agentId=…` 403. pg_cron 호출 200(21:48~21:50 KST — 21:50은 5분 앱 예약 실행기).
- **확인하지 못한 것**(사용자 몫): 로그인해 두 비서를 같은 세트로 평가한 뒤 '같은 세트로 잰 다른 비서'에 둘이 함께 나오는지(브라우저로 보지 않았다).

## 2026-11-12(오전): 공통 자료실 인용 기관

- 2026-11-12 10:53 KST 배포 `dpl_87QcnsBwRkxrCyUCCW7PUjWtkM28`(커밋 `82db02f`, `main` fast-forward — GitHub 연동). 사용자 선택("운영반영"). 마이그레이션 없음. 되돌릴 때는 직전 `dpl_9BWLrtdQiCR9nuqjQdXgAPHrTe86`(9c3b4b6)로 promote한다.
- 들어간 커밋: `6c8add2`(직전 배포 기록), `d1b478b` 슈퍼관리자 공통 자료실 '인용 기관'(`GET /api/super/common-documents/[id]/cited-by` — 그 유형 기관마다 같은 이름·이름 비슷 인용 문서 수만, 문서 이름 없음 — [참조 관계](DOCUMENT_REFERENCES.md)), `82db02f` 문서.
- **배포 전**: 가지 Preview(`82db02f`, `workon-l9zq439eq`) Ready를 확인한 뒤 `main`에 올렸다(웹훅이 제때 왔다). 시험 DB를 띄운 전체 시험 250파일 3,521개 통과(불러오지 못한 파일 0)·tsc 0 — 처음 돌린 전체 시험의 1,000행 상한 검사가 같은 이름 조회의 `.limit(5000)`을 잡아 쪽마다 읽기로 고쳤다. 새 조회(`agent:agents(deleted_at)`·`keys:metadata->references->keys`·`contains`)는 운영 API로 읽기 전용으로 한 번 돌려 확인했다(운영 공통 자료실 문서 0개라 실제 숫자는 보지 못함).
- 배포 뒤 확인(로그인 없이, 운영 주소): `/login` 200, `/super/common-library` 307, `GET /api/super/common-documents/[id]/cited-by`·`GET /api/super/common-documents` 401. pg_cron 호출 200(11:00~11:04 KST — 11:00은 5분 앱 예약 실행기).
- **확인하지 못한 것**(사용자 몫): 슈퍼관리자로 공통 문서를 올린 뒤 '인용 기관'에 기관별 수가 나오는지(브라우저로 보지 않았다).

## 2026-11-12(아침): 결과 저장 실패 회수·공통 기준 인용 문서·이름 비슷

- 2026-11-12 08:28 KST 배포 `dpl_9BWLrtdQiCR9nuqjQdXgAPHrTe86`(커밋 `9c3b4b6`, `main` fast-forward — GitHub 연동). 사용자 선택("운영반영" — 세 묶음). 마이그레이션 없음. 되돌릴 때는 직전 `dpl_5TehzbJByvR8bpS1kXNvNZYqsYoW`(fc5f98a)로 promote한다(예약 도장 `conversations.metadata.app_schedule`은 남아도 해가 없다).
- 들어간 커밋: `a39b8fc`(직전 배포 기록), `1528479` 예약 결과 저장 한 번 더·마친 실행 도장으로 멈춘 차지 회수(`recovered`)·일괄 실행 줄 저장 오류를 던지고 한 번 더([앱 예약](APP_SCHEDULES.md)·[일괄 실행](APP_BATCHES.md)), `fbea285` 관리자 '공통 기준 문서'의 '인용하는 문서'(`GET /api/admin/common-documents/[id]/cited-by`)·거꾸로 목록의 '이름 비슷'(`similarCitation`·`listSimilarCiting` — [참조 관계](DOCUMENT_REFERENCES.md)), `9c3b4b6` 문서.
- **배포 전**: 가지 Preview(`9c3b4b6`, `workon-ke0uj9uml`) Ready를 확인한 뒤 `main`에 올렸다(웹훅이 제때 왔다). 시험 DB를 띄운 전체 시험 249파일 3,517개 통과(불러오지 못한 파일 0)·tsc 0. 이름 비슷 조회(`keys:metadata->references->keys`·`metadata->references->>status`)는 시험 DB에 PostgREST가 없어 배포 전에 운영 API로 같은 조회를 읽기 전용으로 한 번 돌려 열쇠 배열이 오는 것을 확인했다(문서 이름은 보지 않음).
- 배포 뒤 확인(로그인 없이, 운영 주소): `/login` 200, `/admin/documents` 307, `GET /api/admin/common-documents/[id]/cited-by` 403, `GET /api/documents/[id]/references` 401, `/api/cron/app-schedules` 비밀값 없이 401. pg_cron 호출 200(08:29~08:31 KST — 08:30은 5분 앱 예약 실행기). 참조 색인: 기관 문서 3개 모두 색인됨(`ok` 3).
- **확인하지 못한 것**(사용자 몫): 로그인해 관리자 '공통 기준 문서'의 '인용하는 문서'·참조 창 거꾸로 목록의 '이름 비슷' 표시, 예약 결과 저장 실패 회수는 운영에서 재현하지 않았다(자동 시험만).

## 2026-11-12(새벽 2): 문서 참조 색인 자동 채우기·시험 판 실행 대화 표시

- 2026-11-12 00:59 KST 배포 `dpl_5TehzbJByvR8bpS1kXNvNZYqsYoW`(커밋 `fc5f98a`, `main` fast-forward — GitHub 연동). 사용자 선택("운영반영"). 마이그레이션 없음. 되돌릴 때는 직전 `dpl_3ooe2qoLoCuZhb89rz3U7Jzysk2n`(7d28756)로 promote한다(채운 색인은 `metadata.references`에 남아도 해가 없다).
- 들어간 커밋: `f4d8af6`(직전 배포 기록), `1404986` 5분 실행기가 모든 기관의 색인 없는 문서를 두 개씩 채움(`autoIndexReferences` — [참조 관계](DOCUMENT_REFERENCES.md))·대화 화면의 '시험 판 실행' 이름표·이어 묻기 안내·시험 판 답변의 이어 실행 숨김([시험 판](APP_DRAFTS.md)), `fc5f98a` 문서.
- **배포 전**: 가지 Preview(`fc5f98a`, `workon-320xs122a`) Ready를 확인한 뒤 `main`에 올렸다(웹훅이 제때 왔다). 시험 DB를 띄운 전체 시험 246파일 3,499개 통과(불러오지 못한 파일 0)·tsc 0.
- 배포 뒤 확인(로그인 없이, 운영 주소): `/login`·`/chat` 200, `/api/cron/app-schedules` 비밀값 없이 401, `/api/documents/references/build` GET 405(POST만). pg_cron 호출 200(01:00 KST). **색인 자동 채우기 실측**(읽기 전용 셈): 배포 직후 기관 문서 3개 중 색인 0 → 01:00 실행기 한 번 뒤 2개(`ok` 2·`skipped` 0). 남은 하나는 다음 차례에 채워진다.
- **확인하지 못한 것**(사용자 몫): 로그인해 '참조 문서' 창의 '이 문서를 인용하는 문서'에 자동 색인한 문서가 잡히는지, 시험 판 실행 뒤 '대화에서 근거 확인·추가 요청하기'로 연 대화에 이름표·안내가 보이는지(브라우저로 보지 않았다).

## 2026-11-12(새벽): 앱 실행 현황에서 시험 판 실행 빼기(0089)·근거 칩 시행일·관리자 공통 기준 문서 판 비교

- 2026-11-12 00:20 KST 배포 `dpl_3ooe2qoLoCuZhb89rz3U7Jzysk2n`(커밋 `7d28756`, `main` fast-forward — GitHub 연동). 사용자 선택("운영반영"). 되돌릴 때는 직전 `dpl_EmMuw7hsE7acSLsABzPYg9XhnN6v`(2bc97e6)로 promote한다. 0089는 함수 정의만 바꾼 것이라(같은 이름·인자·반환) 그대로 둬도 된다 — 0046으로 되돌리려면 0046을 다시 적용한다.
- **운영 DB 먼저**: `npm run db:migrate -- 0089`(00:1x KST). 읽기 전용 확인 — `app_run_states` 하나, 정의에 `app_draft` 조건, 실행 권한 anon·authenticated 없음·service_role 있음, 실제 호출(운영 입력형 앱 0개라 30일 실행 0행).
- 들어간 커밋: `ae34036`(직전 배포 기록), `4ac5b0c` 0089(관리자 '앱 실행 현황'·기관 통계 API `app-runs`가 시험 판 실행을 세지 않음 — [앱 실행 현황](APP_RUN_OVERVIEW.md))·근거 칩 시행일(`sourceEffectiveLabel`)·기관 관리자 '공통 기준 문서'의 '옛 판과 비교'(`GET /api/admin/common-documents/[id]/compare` — 이 기관 유형만 — [문서 판](DOCUMENT_EDITIONS.md)), `7d28756` 문서.
- **배포 전**: 가지 Preview(`7d28756`, `workon-kqwcq4ppc`) Ready를 확인한 뒤 `main`에 올렸다(웹훅이 제때 왔다). 시험 DB를 띄운 전체 시험 245파일 3,490개 통과(빠진 파일 없음)·tsc 0.
- 배포 뒤 확인(로그인 없이, 운영 주소): `/login` 200, `/admin/documents` 307, `GET /api/admin/common-documents`·`…/[id]/compare` 403, `GET /api/admin/app-overview` 401, `/api/v1/app-runs` 401. pg_cron 호출 200(00:24~00:25 KST).
- **확인하지 못한 것**(사용자 몫): 로그인해 관리자 문서 화면 '공통 기준 문서'에서 판을 바꾼 문서의 '옛 판과 비교'가 열리고 엑셀·한글이 받아지는지, 시행일을 정한 문서로 답한 대화의 근거 칩에 시행일이 보이는지, 앱 빌더에서 시험 실행한 뒤 관리자 '앱 실행 현황' 숫자가 늘지 않는지(브라우저로 보지 않았다).

## 2026-11-11(밤 4): 일괄 실행의 기대 핵심어·비동기 연동 마지막 결과(0088)

- 2026-11-11 23:57 KST 배포 `dpl_EmMuw7hsE7acSLsABzPYg9XhnN6v`(커밋 `2bc97e6`, `main` fast-forward — GitHub 연동). 사용자 선택("운영반영"). 되돌릴 때는 직전 `dpl_5w8RnPnkH7UbhxDZjBwmvkXvVJZL`(ad2525b)로 promote한다. 0088은 칸 추가라(옛 코드는 읽지 않음) 그대로 둬도 된다.
- **운영 DB 먼저**: `npm run db:migrate -- 0088`(23:5x KST). 읽기 전용 확인 — `app_batch_items.expect`(text)·`expect_missing`(text[]) 둘 다 NULL 가능, `app_batch_items_expect_check`(1~500자)·`app_batch_items_expect_missing_check`(`expect`가 있을 때만·20개), RLS 켜짐, 운영 일괄 실행 줄 0행.
- 들어간 커밋: `ca40e57`(직전 배포 기록), `180f40d` 일괄 실행 표의 '기대 핵심어' 칸(줄마다 저장, 실행기가 줄을 마칠 때 답변에 핵심어가 모두 있는지 한 번 재 `expect_missing`에 — 모델 없음, 목록 `핵심어 맞음 N/M`·엑셀 두 열, 핵심어 규칙은 `keyword-match.ts` 한 곳 — [일괄 실행](APP_BATCHES.md))·비동기 연동 묶음의 줄이 끝나면 그 연동의 마지막 결과를 바꿈, `2bc97e6` 문서.
- **배포 전**: 가지 Preview(`2bc97e6`, `workon-da57168jn`) Ready를 확인한 뒤 `main`에 올렸다(웹훅이 제때 왔다). 시험 DB를 띄운 전체 시험 244파일 3,483개 통과(빠진 파일 없음)·tsc 0.
- 배포 뒤 확인(로그인 없이, 운영 주소): `/login`·`/apps/run` 200, `GET`·`POST /api/apps/batches`·결과 엑셀 401, `GET /api/apps/webhook/batches/[id]` 401. pg_cron 호출 200(23:56~00:00 KST — 00:00은 배포 뒤 첫 5분 앱 예약 실행기, 새 칸을 읽는 일괄 실행 실행기 포함).
- **확인하지 못한 것**(사용자 몫): 로그인해 일괄 실행 표에 '기대 핵심어' 칸을 넣어 돌린 뒤 목록에 `핵심어 맞음 N/M`이 나오고 엑셀 판정 열이 맞는지, 비동기 연동 호출이 끝난 뒤 연동 목록의 마지막 결과가 바뀌는지(브라우저로 보지 않았다).

## 2026-11-11(밤 3): 외부 연동 비동기 호출·결과 콜백·상태 묻기(0087)

- 2026-11-11 23:28 KST 배포 `dpl_5w8RnPnkH7UbhxDZjBwmvkXvVJZL`(커밋 `ad2525b`, `main` fast-forward — GitHub 연동). 사용자 선택("운영반영"). 되돌릴 때는 직전 `dpl_3aEXhRzAbEPX5ZnNyNin8QRyRawK`(5bcce9c)로 promote한다. 0087은 칸·색인 추가라(옛 코드는 읽지 않음) 그대로 둬도 된다.
- **운영 DB 먼저**: `npm run db:migrate -- 0087`(23:2x KST). 읽기 전용 확인 — `app_batches.source`(text, NOT NULL, 기본 `'manual'`)·`webhook_id`(uuid, NULL 가능), `app_batches_source_check`(manual·webhook)·`app_batches_webhook_source_check`(`webhook_id IS NULL OR source = 'webhook'`)·외래 키 `app_webhooks(id) ON DELETE SET NULL`, 색인 `app_batches_webhook_idx`·`app_batch_items_message_idx`, RLS 켜짐, 운영 일괄 실행 0행.
- 들어간 커밋: `47469ff`(직전 배포 기록), `b5737d3` 외부 연동 비동기 호출(`"async": true`·`Prefer: respond-async` → 202와 `batch_id`, 그 직원의 한 줄 일괄 실행 `source='webhook'`, 결과는 앱의 결과 보낼 곳으로 몸에 `run.batch_id`, 파일·문서함 문서 호출 400·실행 중 일괄 실행 3개면 429·같은 `Idempotency-Key`면 같은 `batch_id`·마침 메일 없음)·상태 묻기 `GET /api/apps/webhook/batches/[id]`(같은 토큰, 그 연동이 넣은 묶음만 — [앱 연동](APP_WEBHOOKS.md)), `ad2525b` 문서.
- **배포 전**: 가지 Preview(`ad2525b`, `workon-gzerlnibx`) Ready를 확인한 뒤 `main`에 올렸다(웹훅이 제때 왔다). 시험 DB를 띄운 전체 시험 243파일 3,469개 통과(빠진 파일 없음)·tsc 0.
- 배포 뒤 확인(로그인 없이, 운영 주소): `/login` 200, `GET /api/apps/webhook/batches/[id]` 토큰 없이·틀린 토큰 모두 401(토큰 조회까지 돌고 500 없음), `POST /api/apps/webhook` 비동기(본문 `async`·`Prefer`) 토큰 없이·틀린 토큰 401, `/api/v1/budget` 401, `/api/apps/batches` 401. pg_cron 호출 200(23:28~23:30 KST — 23:30은 5분 앱 예약 실행기).
- **확인하지 못한 것**(사용자 몫): 실제 연동 토큰으로 `"async": true` 호출 → 202·`batch_id` → 5분 안에 실행되고 상태 묻기가 `queued` → `completed`로 바뀌는지, 결과 보낼 곳이 있는 앱이면 받는 쪽 몸에 `run.batch_id`가 오는지(운영에서 직접 부르지 않았다).

## 2026-11-11(밤 2): 기관 통계 API 끝점 셋(0086)

- 2026-11-11 21:36 KST 배포 `dpl_3aEXhRzAbEPX5ZnNyNin8QRyRawK`(커밋 `5bcce9c`, `main` fast-forward — GitHub 연동). 사용자 선택("운영반영"). 되돌릴 때는 직전 `dpl_8zi6sUATcdTpaMcNGDm7YsnemviA`(1091e1d)로 promote한다. 0086은 호출 기록 CHECK를 넓힌 것이라(옛 코드는 옛 셋만 씀) 그대로 둬도 된다.
- **운영 DB 먼저**: `npm run db:migrate -- 0086`(21:3x KST). 읽기 전용 확인 — `org_api_key_calls_endpoint_check`가 여섯 값(`feedback-summary`·`app-runs`·`budget` 포함), 상태 코드 CHECK 그대로, RLS 켜짐, 호출 기록 0행.
- 들어간 커밋: `7272602`(직전 배포 기록), `1a4fbf3` `GET /api/v1/feedback-summary`·`/api/v1/app-runs`·`/api/v1/budget`(범위 usage, 관리자 통계와 같은 읽기 함수 — 앱 실행 현황 읽기를 `run-overview-load.ts`로 뽑아 관리자 라우트와 함께 씀, 개인 앱 이름·개인 한도 없음 — [기관 통계 API](ORG_API.md))·`feedbackPeriod`의 없는 날짜 503 → 400, `5bcce9c` 문서.
- **배포 전**: 가지 Preview(`5bcce9c`, `workon-4dnofrv8m`) Ready를 확인한 뒤 `main`에 올렸다(웹훅이 제때 왔다). 시험 DB를 띄운 전체 시험 241파일 3,446개 통과(빠진 파일 없음)·tsc 0.
- 배포 뒤 확인(로그인 없이, 운영 주소): `/login` 200, `/admin/organization`·`/admin/stats` 307, `/api/v1/feedback-summary`·`app-runs`·`budget`·`usage-summary` 키 없이·틀린 키 모두 401, `GET /api/admin/app-overview` 401, `GET /api/admin/feedback-summary` 403. pg_cron 호출 200(21:35~21:37 KST).
- **확인하지 못한 것**(사용자 몫): 기관 정보 화면에서 이용통계 범위 키를 만들어 세 주소를 실제로 불러 숫자가 관리자 통계 화면과 같은지, 관리자 '앱 실행 현황'이 예전과 같게 나오는지(브라우저로 보지 않았다).

## 2026-11-11(밤): 예약 지금 실행·다시 보내기·마치지 못한 줄 다시 실행·부서별 줄인 시간(0085)

- 2026-11-11 21:16 KST 배포 `dpl_8zi6sUATcdTpaMcNGDm7YsnemviA`(커밋 `1091e1d`, `main` fast-forward — GitHub 연동). 사용자 선택("운영반영" — 작은 항목 넷 묶음). 되돌릴 때는 직전 `dpl_G5H7uyRUMkNQhAg55Lr1TRGHbZ4D`(c551c55)로 promote한다. 0085는 함수에 칸 하나를 더한 것이라(옛 코드는 읽지 않음) 그대로 둬도 된다.
- **운영 DB 먼저**: `npm run db:migrate -- 0085`(21:1x KST). 읽기 전용 확인 — `adoption_by_department` 정의에 `'saved_minutes'`·`'cost_krw'` 둘 다, 같은 이름 함수 하나, 실행 권한 anon·authenticated 없음·service_role 있음, 두 기관으로 실제 호출해 모든 부서 줄에 `saved_minutes`(합 0).
- 들어간 커밋: `715b4b7`(직전 배포 기록), `a0b1ae3` 앱 예약 '지금 한 번 실행'(켜짐·잠금 없음·실행기가 잡지 않음·10분 간격 — [앱 예약](APP_SCHEDULES.md)), 그만둔 결과 보내기의 직원 '다시 보내기'(시도 1번 이상·7일 안·보낼 곳 쓰임, 보안 로그 low — [결과 보내기](APP_OUTBOUND.md)), 일괄 실행 '마치지 못한 줄 다시 실행'(만들기와 같은 검사, 파일 줄 제외 — [일괄 실행](APP_BATCHES.md)), 부서별 도입 현황 '줄인 시간' 열(0085 — [도입 현황](ADOPTION_REPORT.md)), `1091e1d` 문서.
- **배포 전**: 가지 Preview(`1091e1d`, `workon-6sbyxc4rq`) Ready를 확인한 뒤 `main`에 올렸다(웹훅이 제때 왔다). 시험 DB를 띄운 전체 시험 240파일 3,437개 통과(빠진 파일 없음)·tsc 0.
- 배포 뒤 확인(로그인 없이, 운영 주소): `/login`·`/apps/run`·`/apps/schedules` 200, `/admin/stats` 307, `PATCH /api/apps/schedules/[id]`(run_now)·`POST /api/apps/outbound-deliveries/[id]`·`POST /api/apps/batches/[id]`·`GET /api/v1/adoption-report/departments` 401, `GET /api/admin/adoption-report/departments` 403. pg_cron 호출 200(21:15~21:18 KST).
- **확인하지 못한 것**(사용자 몫): 로그인해 ① 앱 예약 '지금 한 번 실행' 뒤 5분 안에 실행되고 다음 실행 시각이 원래 일정으로 돌아오는지 ② 그만둔 보내기에 '다시 보내기'가 보이고 받는 쪽에 다시 오는지 ③ 실패 줄이 있는 일괄 실행에서 '마치지 못한 줄 다시 실행'으로 새 묶음이 생기는지 ④ 관리자 '부서별 보기'·CSV의 '줄인 시간' 열(브라우저로 보지 않았다).

## 2026-11-11(저녁): 도입 현황 줄인 시간(0083)·일괄 실행 기관 상한(0084)·결과 엑셀 보내기 열

- 2026-11-11 17:24 KST 배포 `dpl_G5H7uyRUMkNQhAg55Lr1TRGHbZ4D`(커밋 `c551c55`, `main` fast-forward — GitHub 연동). 사용자 선택("운영반영" — 작은 항목 셋 묶음). 되돌릴 때는 직전 `dpl_3Rd8DR1hd7Y9DmX9Rk5fcpPEQbuA`(7e5d695)로 promote한다. 0083은 함수에 칸 둘을 더한 것이고(옛 코드는 읽지 않음), 0084는 칸 하나 추가라 그대로 둬도 된다(옛 코드는 상한을 보지 않음).
- **운영 DB 먼저**: `npm run db:migrate -- 0083`, `-- 0084`(17:1x KST). 읽기 전용 확인 — `adoption_report` 정의에 `saved_minutes_reported`·`completed_median_hours` 둘 다, 실행 권한 anon·authenticated 없음·service_role 있음, 기관 하나로 실제 호출해 두 칸이 나옴(값 0·0), `organizations.app_batch_max_rows`(smallint) + CHECK, 상한을 정한 기관 0/2.
- 들어간 커밋: `35af943`(직전 배포 기록), `aa4c143` 월별 도입 현황 '자기 신고' 묶음(직원이 고른 줄인 시간 합·고른 답 수 — [도입 현황](ADOPTION_REPORT.md)), `0982a00` 일괄 실행 기관 상한(1~100, 사유·보안 로그, 못 읽으면 만들기 닫힘)·결과 엑셀 보내기·접수 번호 열 — [일괄 실행](APP_BATCHES.md), `c551c55` 문서.
- **배포 전**: 가지 Preview(`c551c55`, `workon-avyuwsdf3`) Ready를 확인한 뒤 `main`에 올렸다(웹훅이 제때 왔다). 시험 DB를 띄운 전체 시험 239파일 3,428개 통과(빠진 파일 없음)·tsc 0.
- 배포 뒤 확인(로그인 없이, 운영 주소): `/login`·`/apps/run` 200, `/admin/stats`·`/admin/app-automations` 307, `PUT /api/admin/app-automations/batch-limit`·`GET /api/v1/adoption-report`·`/api/apps/batches/[id]/export` 401, `GET /api/admin/adoption-report` 403. pg_cron 호출 200(17:25~17:26 KST).
- **확인하지 못한 것**(사용자 몫): 로그인해 ① 관리자 통계 '월별 도입 현황'의 '자기 신고' 두 줄(줄인 시간을 고른 답이 생긴 뒤) ② '앱 예약·연동'에서 일괄 실행 상한을 바꾸고 직원이 상한을 넘겨 만들면 거절되는지 ③ 외부로 보낸 일괄 실행의 결과 엑셀 '보내기'·'접수 번호' 열(브라우저로 보지 않음).

## 2026-11-11(오후): 보내기 동작·알림 메일(0081)·답변 평가 줄인 시간(0082)

- 2026-11-11 15:57 KST 배포 `dpl_3Rd8DR1hd7Y9DmX9Rk5fcpPEQbuA`(커밋 `7e5d695`, `main` fast-forward — GitHub 연동). 사용자 선택("운영반영" — 작은 항목 넷을 묶어 한 번에). 되돌릴 때는 직전 `dpl_5MsidPkWdMVWjaer8h2xFyb3f4Co`(177ce45)로 promote한다. 0081·0082는 칸·CHECK·색인 추가라 그대로 둬도 된다 — 옛 코드는 새 칸을 읽지도 쓰지도 않는다(동작을 정한 보낼 곳도 동작 없이 보내고, 알림은 안 간다).
- **운영 DB 먼저**: `npm run db:migrate -- 0081`, `-- 0082`(15:5x KST). 읽기 전용 확인 — `app_outbound_endpoints.actions`(jsonb NOT NULL DEFAULT '[]')·`failure_notified_at`, `app_outbound_deliveries.action`·`approval_notified_at`, `message_feedback.saved_minutes`(smallint), CHECK 셋(`app_outbound_endpoints_actions_check`·`app_outbound_deliveries_action_check`·`message_feedback_saved_minutes_check`), 색인 `app_outbound_deliveries_unnotified_idx`, 세 표 RLS 켜짐, 보낼 곳·평가 행 0.
- 들어간 커밋: `335b575`(직전 배포 기록), `51ea88f` 받는 쪽 동작·알림 메일(보낼 곳마다 `키=이름` 5개·앱이 골라 몸·`X-Workon-Action`에, 그만둔 보내기는 기관 전체 관리자에게 6시간에 한 번, 확인 기다림은 10분 뒤 실행한 직원에게 — [결과 보내기](APP_OUTBOUND.md)), `2c2cbfd` 답변 평가의 '줄인 시간'(자기 신고 10분~반나절, 관리자 '답변 평가' 표에 비서별 합 — [도입 현황](ADOPTION_REPORT.md)), `7e5d695` 문서.
- **배포 전**: 가지 Preview(`7e5d695`, `workon-jbjp53tfm`) Ready를 확인한 뒤 `main`에 올렸다(웹훅이 제때 왔다). 시험 DB를 띄운 전체 시험 237파일 3,413개 통과(빠진 파일 없음)·tsc 0. (시험 DB가 그 사이 멈춰 있어 `npm run work:testdb -- start`로 다시 띄웠다 — 이 PC의 시험용 Postgres, 운영과 무관.)
- 배포 뒤 확인(로그인 없이, 운영 주소): `/login`·`/apps/run`·`/apps/builder`·`/chat` 200, `/admin/app-automations` 307, `GET /api/apps/outbound-endpoints`·`PUT /api/messages/[id]/feedback`·`/api/cron/app-schedules` 401, `PATCH /api/admin/outbound-endpoints/[id]` 403. pg_cron 호출 200(15:56~15:59 KST).
- **확인하지 못한 것**(사용자 몫): 로그인해 ① 관리자 '앱 결과 보낼 곳'에서 동작을 정하고 빌더에서 골라 실행한 뒤 받는 쪽에 `action`·`X-Workon-Action`이 오는지 ② 보내기가 그만둘 때 관리자 메일·확인 기다림 10분 뒤 직원 메일이 오는지 ③ 답변에 '도움됨' → '줄인 시간'을 고르고 관리자 '답변 평가' 표의 합(실제 외부 주소·메일 — 브라우저로 보지 않음).

## 2026-11-11(낮): 일괄 실행 관리자 현황·멈추기·받는 쪽 접수 정보(0080)

- 2026-11-11 14:40 KST 배포 `dpl_5MsidPkWdMVWjaer8h2xFyb3f4Co`(커밋 `177ce45`, `main` fast-forward — GitHub 연동). 사용자 선택("운영반영"). 되돌릴 때는 직전 `dpl_okrhn3Ax46yE67fQbXiL4jyQ55JG`(3e96f43)로 promote한다. 0080은 칸 둘·CHECK·색인 추가라 그대로 둬도 된다 — 옛 코드는 접수 칸을 쓰지도 읽지도 않는다.
- **운영 DB 먼저**: `npm run db:migrate -- 0080`(14:3x KST). 읽기 전용 확인 — `app_outbound_deliveries.receipt_ref`·`receipt_url`(text, NULL 허용), CHECK `app_outbound_deliveries_receipt_check`(보낸 기록에만·번호 1~100자·https 500자), 색인 `app_outbound_deliveries_user_idx`, RLS 켜짐, 행 0.
- 들어간 커밋: `a2e63c4`(직전 배포 기록), `3fe6521` 관리자 화면의 앱 일괄 실행 현황·멈추기(관리 범위 최근 50개 — 줄 수·상태만, 사유와 함께 멈춤·보안 로그 `app_batch_stopped`·직원 메일, 마이그레이션 없음 — [관리자 통제](APP_AUTOMATION_ADMIN.md)), `c972997` 받는 쪽 접수 정보(2xx 응답 앞 4KB의 `receipt`만 다듬어 남김·직원 실행 화면 '보낸 결과' — [결과 보내기](APP_OUTBOUND.md)), `177ce45` 문서.
- **배포 전**: 가지 Preview(`177ce45`, `workon-bh3gzzssw`) Ready를 확인한 뒤 `main`에 올렸다(웹훅이 제때 왔다). 시험 DB를 띄운 전체 시험 3,385개 통과(빠진 파일 없음)·tsc 0.
- 배포 뒤 확인(로그인 없이, 운영 주소): `/login`·`/apps/run` 200, `/admin/app-automations` 307, `GET /api/apps/outbound-deliveries`·`PATCH /api/admin/app-automations/batches/[id]`·`GET /api/admin/app-automations`·`/api/cron/app-schedules` 401. pg_cron 호출 200(14:40~14:42 KST).
- **확인하지 못한 것**(사용자 몫): 로그인해 ① 관리자 '앱 예약·연동'의 '앱 일괄 실행' 표와 멈추기(직원 메일) ② 받는 쪽이 `receipt`를 돌려줄 때 실행 화면 '보낸 결과'에 접수 번호·링크가 보이는지(실제 외부 주소·메일 — 브라우저로 보지 않음).

## 2026-11-10(밤 2): 일괄 실행의 '파일마다 한 건'(0079)

- 2026-11-10 22:33 KST 배포 `dpl_okrhn3Ax46yE67fQbXiL4jyQ55JG`(커밋 `3e96f43`, `main` fast-forward — GitHub 연동). 사용자 선택("운영반영"). 되돌릴 때는 직전 `dpl_6uxJ4EJrxi8ywWPtHyAkB82oiJDW`(b798c02)로 promote한다. 0079는 칸 하나 추가라 그대로 둬도 된다 — 옛 코드는 `file` 칸을 읽지 않아 파일 줄도 파일 없이 실행하고, 사본(`app-batch-files/…`)을 지우지 않는다.
- **운영 DB 먼저**: `npm run db:migrate -- 0079`(22:2x KST). 읽기 전용 확인 — `app_batch_items.file` jsonb(NULL 허용), CHECK `app_batch_items_file_check`(빠진 키를 COALESCE로 막는 꼴), RLS 켜짐, 줄 0.
- 들어간 커밋: `56654d7`(직전 배포 기록), `5edbd54` 파일마다 한 건(파일을 받는 앱은 10개까지 올려 파일 하나마다 실행, 입력 한 줄 또는 파일마다 한 줄, 요청자의 읽힌 첨부만 사본으로·원본은 묘비로, 실행 때 새 첨부로 다시 붙임, 묶음이 끝나면 사본 지움, 결과 엑셀 파일 열 — [일괄 실행](APP_BATCHES.md)), `3e96f43` 문서.
- **배포 전**: 가지 Preview(`3e96f43`, `workon-eyl0gjaxc`) Ready를 확인한 뒤 `main`에 올렸다(웹훅이 제때 왔다). 시험 DB를 띄운 전체 시험 232파일 3,367개 통과(빠진 파일 없음)·tsc 0. 0079는 시험 DB에 두 번 적용(첫 CHECK가 빠진 키를 통과시킨 것을 DB 시험이 잡아 COALESCE로 고친 뒤).
- 배포 뒤 확인(로그인 없이, 운영 주소): `/login`·`/apps`·`/apps/run` 200, `GET`·`POST /api/apps/batches`·`DELETE /api/apps/batches/[id]`·`…/export`·`/api/cron/app-schedules` 401. pg_cron 호출 200(22:33~22:35 KST — 새 코드의 앱 예약 실행기 차례 22:35 포함, 일괄 실행은 대상이 없어 빈 차례).
- **확인하지 못한 것**(사용자 몫): 로그인해 파일을 받는 앱의 실행 화면 '여러 건 한 번에 실행'에서 '파일마다 한 건'으로 파일 몇 개를 올려 실행하고, 5분 실행기가 파일마다 줄을 마치는지·결과 엑셀의 파일 열·묶음이 끝난 뒤 사본이 지워지는지(실제 NODA·모델·저장소 — 브라우저로 보지 않음).

## 2026-11-10(밤): 보내기 전 사람 확인(0078)·결과 한글 파일 함께 보내기·일괄 실행 마침 메일

- 2026-11-10 20:43 KST 배포 `dpl_6uxJ4EJrxi8ywWPtHyAkB82oiJDW`(커밋 `b798c02`, `main` fast-forward — GitHub 연동). 사용자 선택("가" = 운영반영). 되돌릴 때는 직전 `dpl_AjVGRfbxDrgTcgX38mA76jqEMhW6`(41ffc6d)로 promote한다. 0078은 추가만(칸 셋·상태 값 넓힘)이라 되돌려도 그대로 둬도 된다 — 옛 코드는 `require_approval`을 읽지 않아 확인을 켠 곳도 곧바로 보내고, 확인 기다림(`awaiting_approval`) 기록은 집지 않아 남는다. 옛 저장 검사는 앱 정의의 `deliverFile`을 모르는 칸으로 떨군다.
- **운영 DB 먼저**: `npm run db:migrate -- 0078`(20:3x KST). 읽기 전용 확인 — `app_outbound_endpoints.require_approval`(boolean NOT NULL DEFAULT false)·`app_outbound_deliveries.decided_by`·`decided_at`, 상태 CHECK 여섯 값·정한 때 짝 CHECK, 색인 `app_outbound_deliveries_awaiting_idx`, 두 표 RLS 켜짐·정책 0, 행 0(보낼 곳·보내기 기록 모두 없음).
- 들어간 커밋: `34645eb`(직전 배포 기록), `97d83f6` 보내기 전 사람 확인(보낼 곳마다 켜면 실행한 직원만 실행 화면에서 보내기·보내지 않기, 7일 지나면 그만둠, 보안 로그)·결과 한글 파일 함께(앱 빌더에서 고르면 보내기 직전에 앱 양식/표준 보고서로 만들어 base64로, 5MB 넘으면 글만 — 마이그레이션 없음 — [결과 보내기](APP_OUTBOUND.md)), `dc0cb64` 일괄 실행 마침 메일(묶음을 마치거나 멈추면 만든 직원에게 한 통, 입력·결과 글 없음 — [일괄 실행](APP_BATCHES.md)), `b798c02` 문서.
- **배포 전**: 가지 Preview(`b798c02`, `workon-n1nep3wap`) Ready를 확인한 뒤 `main`에 올렸다(웹훅이 제때 왔다). 시험 DB를 띄운 전체 시험 3,354개 통과(빠진 파일 없음)·tsc 0.
- 배포 뒤 확인(로그인 없이, 운영 주소): `/login`·`/apps`·`/apps/run`·`/apps/builder` 200, `/admin/app-automations` 307, `GET /api/apps/outbound-approvals`·`POST /api/apps/outbound-approvals/[id]`·`GET /api/apps/outbound-endpoints`·`/api/apps/batches`·`/api/cron/app-schedules` 401, `PATCH /api/admin/outbound-endpoints/[id]` 403. pg_cron 호출 200(20:43~20:45 KST, 실행기 하트비트 20:45).
- **확인하지 못한 것**(사용자 몫): 로그인해 ① 보낼 곳에 '보내기 전 확인'을 켜고 앱을 실행한 뒤 실행 화면 '보내기 전 확인할 결과'에서 보내기·보내지 않기 ② 빌더에서 '결과 한글 파일도 함께 보내기'를 켜고 받는 쪽에 `result.file`이 오는지·한글에서 열리는지 ③ 일괄 실행을 마친 뒤 마침 메일이 오는지(실제 외부 주소·메일 — 브라우저로 보지 않음).

## 2026-11-10(오후): 앱 결과 보내기(0076)·평가의 도구를 쓰는 답·앱 일괄 실행(0077)

- 2026-11-10 15:04 KST 배포 `dpl_AjVGRfbxDrgTcgX38mA76jqEMhW6`(커밋 `41ffc6d`, `main` fast-forward — GitHub 연동). 사용자 선택("운영반영"). 되돌릴 때는 직전 `dpl_85qLp1c679hs95tcZzXbFRVLhM97`(b107d93)로 promote한다. 0076·0077은 추가만이라 되돌려도 옛 코드가 그 표를 읽지 않을 뿐 그대로 둬도 된다(옛 저장 검사는 앱 정의의 `deliverEndpointId`를 모르는 칸으로 떨군다 — 다시 저장하면 보낼 곳이 빠짐).
- **운영 DB 먼저**: `npm run db:migrate -- 0076`, `-- 0077`(15:0x KST). 읽기 전용 확인 — 표 넷(`app_outbound_endpoints`·`app_outbound_deliveries`·`app_batches`·`app_batch_items`) 모두 RLS 켜짐·정책 0·anon/authenticated SELECT 권한 없음·service_role 있음, CHECK·외래 키·UNIQUE가 시험 DB와 같은 수, 행 0.
- 들어간 커밋: `8c7af36`(직전 배포 기록), `fdb7ca1` 앱 결과 보내기(기관 전체 관리자가 승인한 https 주소로 끝까지 마친 실행의 결과 글을 HMAC 서명·멱등 키와 함께, 사설 주소 거절·리디렉션 안 따름·재시도 5번 — [결과 보내기](APP_OUTBOUND.md)), `45385f0` 평가의 도구를 쓰는 답(`tools: true` — [일괄 평가](RAG_EVAL.md)), `f614ab2` 앱 일괄 실행(표·CSV 100줄을 줄마다 그 직원 권한으로, 결과 엑셀 — [일괄 실행](APP_BATCHES.md))·실행기가 결과 보내기·일괄 실행·예약을 나란히, `41ffc6d` 문서.
- **배포 전**: 가지 Preview(`41ffc6d`, `workon-1mjvam637`) Ready를 확인한 뒤 `main`에 올렸다(웹훅이 제때 왔다). 시험 DB를 띄운 전체 시험 227파일 3,322개 통과(빠진 파일 없음)·tsc 0.
- 배포 뒤 확인(로그인 없이, 운영 주소): `/`·`/login`·`/apps/run`·`/apps/builder` 200, `/admin/app-automations`·`/admin/documents` 307(로그인으로), `GET`·`POST /api/apps/batches`·`GET /api/apps/outbound-endpoints`·`/api/cron/app-schedules` 401, `/api/admin/outbound-endpoints`·`/api/admin/rag-eval` 403. pg_cron 호출 200(15:04~15:11 KST — 새 코드의 앱 예약 실행기 차례 15:10 KST 포함, 결과 보내기·일괄 실행은 대상이 없어 빈 차례).
- **확인하지 못한 것**(사용자 몫): 로그인해 ① '앱 예약·연동' 아래 '앱 결과 보낼 곳'에 받을 주소를 승인하고 빌더에서 골라 앱을 실행한 뒤 받는 쪽에 서명된 결과가 오는지 ② 답변까지 평가에서 '도구도 쓰기'로 공공 데이터 도구를 켠 비서를 재 보기 ③ 실행 화면 '여러 건 한 번에 실행'에 몇 줄을 넣고 5분 실행기가 줄을 마치는지·결과 엑셀(실제 NODA·모델·외부 주소 — 브라우저로 보지 않음, 처리량은 재지 않음).

## 2026-11-09(오후 5): 문서 찾기 단계 — 태그로 좁히기

- 2026-11-09 16:33 KST 배포 `dpl_85qLp1c679hs95tcZzXbFRVLhM97`(커밋 `b107d93`, `main` fast-forward — GitHub 연동). 사용자 선택("운영반영"). 되돌릴 때는 직전 `dpl_5CJnQv4LSUEZ7sGWXUs8ckvFfmmB`(e1b258d)로 promote한다. **마이그레이션 없음**. 되돌리면 옛 코드의 저장 검사는 `lookup.tags`를 모르는 칸으로 떨구고(정의를 다시 저장하면 태그 거르기가 빠진 채 저장됨) 실행기는 문서함 전체의 근거를 넘긴다.
- 들어간 커밋: `4223b7b`(직전 배포 기록), `72b6fa9` 태그로 좁히기(`lookup.tags` — 찾은 근거 중 태그 하나라도 붙은 이 기관 문서의 것만, 공통 기준은 빠짐, 태그를 못 읽으면 멈춤, 남는 것 없으면 정보 공백 — [조회 단계](APP_LOOKUP_STEPS.md)), `b107d93` 문서.
- **배포 전**: 가지 Preview(`b107d93`, `workon-nsdryjj9h`) Ready를 확인한 뒤 `main`에 올렸다(이번에는 웹훅이 제때 왔다). 시험 DB를 띄운 전체 시험 222파일 3,277개 통과(빠진 파일 없음)·tsc 0.
- 배포 뒤 확인(로그인 없이, 운영 주소): `/`·`/login`·`/apps/builder`·`/apps/run`·`/chat` 200, `GET /api/agents`·`POST /api/chat` 401, `PATCH /api/admin/rag-eval` 403. pg_cron 호출 200(16:33~16:35 KST).
- **확인하지 못한 것**(사용자 몫): 로그인해 문서에 태그를 붙여 두고, 문서 찾기 단계에 '이 태그 문서만'을 둔 앱을 저장·실행해 그 태그 문서의 근거만 남는지, 단계 결과의 '태그: …', 맞는 문서가 없을 때 정보 공백으로 넘어가는지 보기(실제 NODA·모델 — 브라우저로 보지 않음).

## 2026-11-09(오후 4): 사람 판정 — AI 채점자 정확도 재기

- 2026-11-09 15:40 KST 배포 `dpl_5CJnQv4LSUEZ7sGWXUs8ckvFfmmB`(커밋 `e1b258d`, `main` fast-forward — GitHub 연동). 사용자 선택("운영반영"). 되돌릴 때는 직전 `dpl_9bM495WLAWfzyKbpVehGKCyw7scK`(513c9f5)로 promote한다. **마이그레이션 없음**. 되돌리면 옛 코드에는 PATCH가 없어 사람 판정을 매기지 못하지만, 이미 매긴 판정(`results[].answer.human`·`summary.answers.agreement`·`summary.labelRevision`)은 기록에 그대로 남고 옛 화면은 그 칸을 읽지 않는다.
- 들어간 커밋: `6568fc4`(직전 배포 기록), `01f5409` 사람 판정(`PATCH /api/admin/rag-eval { id, line, grade }` — 답마다 맞음·일부·틀림, 요약에 AI 채점 일치율·후하게/짜게 본 답·3×3 표, `summary.labelRevision` 조건부 저장 — [일괄 평가](RAG_EVAL.md)), `b352682` 문서, `e1b258d` 빈 커밋.
- **배포 길에서 또 생긴 일**: 이번에는 가지 푸시(`b352682`)의 Preview(`workon-5cpl0yvgq`)는 Ready였는데, `main`을 같은 커밋으로 올린 푸시에 **Production 빌드가 생기지 않았다**(원격 `main` = b352682 확인, 9분 넘게 운영 배포 목록에 없음, GitHub 커밋 상태는 Preview의 것뿐). 빈 커밋 `e1b258d`를 가지에 푸시해 Preview(`workon-jylzivg5l`) Ready를 본 뒤 `main`에 다시 올리자 Production이 1분 만에 Ready. 오늘 두 번째 웹훅 누락이다(첫째는 오후 3 배포의 가지 푸시).
- **배포 전**: 시험 DB를 띄운 전체 시험에서 이 PC 메모리 부족으로 15개 파일이 빠져 하나씩 다시 돌렸고(마지막 한 파일은 사용자가 메모리를 비운 뒤), 합쳐 3,271개 통과·tsc 0.
- 배포 뒤 확인(로그인 없이, 운영 주소): `/`·`/login`·`/chat`·`/apps/run` 200, `/admin/documents` 307(로그인으로), `GET`·`PATCH /api/admin/rag-eval` 403, `GET /api/agents`·`POST /api/chat` 401. pg_cron 호출 200(15:39~15:41 KST).
- **확인하지 못한 것**(사용자 몫): 로그인해 'AI 채점도'를 고른 답변까지 평가를 한 번 돌리고, 답마다 사람 판정을 매겨 요약 줄의 일치율·후하게 본 답과 'AI 채점과 같음/다름', CSV의 '사람 판정' 칸 보기(실제 NODA·모델 — 브라우저로 보지 않음).

## 2026-11-09(오후 3): 더 찾기 — 조회 단계 안에서 AI가 빠진 부분을 다시 찾기

- 2026-11-09 14:33 KST 배포 `dpl_9bM495WLAWfzyKbpVehGKCyw7scK`(커밋 `513c9f5`, `main` fast-forward — GitHub 연동). 사용자 선택("운영반영"). 되돌릴 때는 직전 `dpl_BTH78Ue1SAqHdwRe7DnMxDDUzrdw`(7581b6a)로 promote한다. **마이그레이션 없음**. 되돌리면 옛 코드의 저장 검사는 `lookup.refine`을 모르는 칸으로 떨구고(정의를 다시 저장하면 더 찾기가 꺼진 채 저장됨) 실행기는 정해 둔 조회어로만 찾는다.
- 들어간 커밋: `2eeb81b`(직전 배포 기록), `edad2e7` 더 찾기(`lookup.refine` 1~2 — 조회 뒤 AI가 결과를 보고 빠진 부분의 새 조회어를 쓰면 다시 찾음, '없음'이면 멈춤, 한 번 5개·단계 전체 10개 — [조회 단계](APP_LOOKUP_STEPS.md)), `9759bf1` 문서, `513c9f5` 빈 커밋.
- **배포 길에서 생긴 일**: `9759bf1` 가지 푸시는 GitHub에 올라갔는데(원격 가지 끝 확인) Vercel이 빌드를 만들지 않았다 — 10분 넘게 배포 목록에 없고 GitHub 커밋 상태에도 Vercel이 없었다(웹훅이 오지 않음). 빈 커밋 `513c9f5`를 푸시해 다시 걸었더니 Preview(`workon-65zs9ndkh`)가 1분 만에 Ready — 그 뒤 `main`에 올렸다. 앞으로도 Preview가 몇 분째 목록에 없으면 GitHub 커밋 상태(`api.github.com/repos/…/commits/{sha}/status` — 공개 저장소)를 보고 빈 커밋으로 다시 건다.
- **배포 전**: 시험 DB를 띄운 전체 시험 220파일 3,263개 통과(파일별 시험 수가 지난번보다 준 곳 없음)·tsc 0.
- 배포 뒤 확인(로그인 없이, 운영 주소): `/`·`/login`·`/apps/builder`·`/apps/run`·`/chat` 200, `GET /api/agents`·`POST /api/chat`·`GET /api/v1/usage-summary` 401, `GET /api/admin/api-keys` 403. pg_cron 호출 200(14:31~14:34 KST).
- **확인하지 못한 것**(사용자 몫): 로그인해 문서 찾기 단계에 '더 찾기 2번'과 기준을 둔 앱을 저장·실행해 단계 결과의 '조회어 K개 · 더 찾기 N번'과 새 조회어로 찾은 근거, 사용량이 더 찾기만큼 늘었는지 보기(실제 NODA·모델 — 브라우저로 보지 않음).

## 2026-11-09(오후 2): 문서 찾기 단계 — 다른 비서의 문서함 찾기

- 2026-11-09 14:01 KST 배포 `dpl_BTH78Ue1SAqHdwRe7DnMxDDUzrdw`(커밋 `7581b6a`, `main` fast-forward — GitHub 연동). 사용자 선택("운영반영"). 되돌릴 때는 직전 `dpl_59xv3RRRBnwcW4PrqbT2j49Luniq`(d2bc946)로 promote한다. **마이그레이션 없음**. 되돌리면 옛 코드의 저장 검사는 `lookup.agent`를 모르는 칸으로 떨구고(정의를 다시 저장하면 이 앱 비서의 문서함을 찾는 단계로 저장됨) 실행기는 이 앱 비서의 문서함을 찾는다.
- 들어간 커밋: `0623c5f`(직전 배포 기록), `e24d522` 다른 비서의 문서함 찾기(`lookup.agent` — 실행 전에 대화를 만들기 전 `checkLookupAgents`로 실행하는 사람의 `canUseAgent`·그 비서의 `doc_search`를 다시 보고 하나라도 아니면 403, 실행기는 확인한 목록 밖의 비서로 찾지 않음 — [조회 단계](APP_LOOKUP_STEPS.md)), `7581b6a` 문서.
- **배포 전**: 가지 Preview(`7581b6a`, `workon-gjwanrmb7`) Ready를 확인한 뒤 `main`에 올렸다. 그 전에 시험 DB를 띄운 전체 시험 3,252개 중 3,250개 통과 — 실패 2개(조회 함수에 빈 넷째 인자가 넘어가 옛 시험의 호출 기대와 어긋남)는 `agent`가 있을 때만 넘기도록 고쳐 관련 7파일 125개 통과, 파일별 시험 수가 지난번보다 준 곳 없음·tsc 0.
- 배포 뒤 확인(로그인 없이, 운영 주소): `/`·`/login`·`/apps/builder`·`/chat` 200, `GET /api/agents`·`POST /api/chat`·`GET /api/v1/usage-summary` 401, `GET /api/admin/api-keys` 403. pg_cron 호출 200(14:00~14:02 KST).
- **확인하지 못한 것**(사용자 몫): 로그인해 문서 찾기 단계의 '찾을 문서함'에서 다른 비서(문서 찾기가 켜진 공식·부서 비서)를 고른 앱을 저장·실행해 그 비서 문서의 근거가 나오는지, 그 비서를 쓸 수 없는 직원이 실행하면 실행 전에 막히는지 보기(실제 NODA·모델 — 브라우저로 보지 않음).

## 2026-11-09(오후): 조사 계획 — 조회 단계의 줄마다 찾기

- 2026-11-09 13:21 KST 배포 `dpl_59xv3RRRBnwcW4PrqbT2j49Luniq`(커밋 `d2bc946`, `main` fast-forward — GitHub 연동). 사용자 선택("운영반영"). 되돌릴 때는 직전 `dpl_DzmiUtCj8vC1PTgv1utkjfTJY64c`(1af5de2)로 promote한다. **마이그레이션 없음**. 되돌리면 옛 코드의 저장 검사는 `lookup.each`를 모르는 칸으로 떨구고(정의를 다시 저장하면 줄마다 찾기가 꺼진 채 저장됨) 실행기는 첫 줄로 한 번만 찾는다.
- 들어간 커밋: `b25d3a8`(직전 배포 기록), `1d5a56f` 조사 계획(`lookup.each` — 앞 AI 단계 결과의 줄마다 최대 5번 찾고, 근거 없는 조회어를 `gapQueries`/`not_found_queries`로 따로 정보 공백 — [조회 단계](APP_LOOKUP_STEPS.md)), `d2bc946` 문서.
- **배포 전**: 가지 Preview(`d2bc946`, `workon-ict9bsape`) Ready를 확인한 뒤 `main`에 올렸다. 그 전에 시험 DB를 띄운 전체 시험에서 한 시험 프로세스가 이 PC 메모리 부족으로 시작하자마자 죽어 `work-currentize-shift.test.ts`(21개)만 빠졌고, 그 파일을 따로 돌려 통과 — 합쳐 218파일 3,242개 통과·tsc 0.
- 배포 뒤 확인(로그인 없이, 운영 주소): `/`·`/login`·`/apps/builder`·`/apps/run` 200, `POST /api/chat`·`PATCH /api/agents/[id]` 401. pg_cron 호출 200(13:20~13:22 KST).
- **확인하지 못한 것**(사용자 몫): 로그인해 AI 처리(조회어를 줄마다) → 문서 찾기 `{{@1}}` + '줄마다 찾기' 앱을 저장·실행해 '줄마다 K번'·근거 없는 조회어 표시와 결과의 정보 공백 문구 보기(실제 NODA·모델 — 브라우저로 보지 않음).

## 2026-11-09(낮 2): 보완 조사 — 조회어에 앞 AI 단계 결과

- 2026-11-09 12:36 KST 배포 `dpl_DzmiUtCj8vC1PTgv1utkjfTJY64c`(커밋 `1af5de2`, `main` fast-forward — GitHub 연동). 사용자 선택("운영반영"). 되돌릴 때는 직전 `dpl_2ErKz3L1fWK6tREPvB7sr5wGYRCK`(29c0232)로 promote한다. **마이그레이션 없음**. 되돌리면 옛 코드의 저장 검사가 조회어의 `{{@N}}`을 '현재 입력 항목만' 규칙으로 거절하니, 되돌리기 전에 그런 앱이 생겼는지 본다.
- 들어간 커밋: `0d27e72`(직전 배포 기록), `a084038` 보완 조사(조회어의 `{{@N}}` = 앞선 AI 단계 결과의 첫 줄, 앞의 AI 단계만, 한 번에 바꾸기, 빌더 '+ N단계 결과' — [조회 단계](APP_LOOKUP_STEPS.md)), `1af5de2` 문서.
- **배포 전**: 가지 Preview(`1af5de2`, `workon-7tex3f3f6`) Ready를 확인한 뒤 `main`에 올렸다(그 전에 시험 DB를 띄운 전체 시험 217파일 3,234개 통과·tsc 0).
- 배포 뒤 확인(로그인 없이, 운영 주소): `/`·`/login`·`/apps/builder`·`/apps/run` 200, `POST /api/chat`·`PATCH /api/agents/[id]` 401. pg_cron 호출 200(12:35~12:37 KST).
- **확인하지 못한 것**(사용자 몫): 로그인해 앱 빌더에서 문서 찾기 → AI 처리(다음 조회어를 첫 줄에) → 문서 찾기 `{{@N}}` 앱을 저장·실행해 두 번째 찾기의 조회어(단계 결과의 '문서 찾기: …')가 앞 단계 첫 줄로 들어가는지 보기(실제 NODA·모델 — 브라우저로 보지 않음).

## 2026-11-09(낮): 입력형 앱의 문서 찾기 조회 단계

- 2026-11-09 12:17 KST 배포 `dpl_2ErKz3L1fWK6tREPvB7sr5wGYRCK`(커밋 `29c0232`, `main` fast-forward — GitHub 연동). 사용자 선택("운영반영"). 되돌릴 때는 직전 `dpl_8xMkn7BckbeFnxieWYg38uLFbW8n`(4f62099)로 promote한다. **마이그레이션 없음** — 단계 정의는 기존 `agents.app_definition` jsonb, 기록은 `source_references.app_steps`. 다만 되돌리면 옛 코드의 저장 검사가 `doc_search` 조회 단계가 든 앱 정의를 모르는 도구로 거절하니, 되돌리기 전에 그런 앱이 생겼는지 본다.
- 들어간 커밋: `6b8cdb6`(직전 배포 기록), `fc55267` 문서 찾기 조회 단계(조회어로 그 앱 비서의 문서함·공통 기준을 대화와 같은 찾기로 한 번, 근거가 없으면 정보 공백으로 넘김, 출처는 문서 원본 링크, 이어 실행 기록 복원이 끝난 조회 단계를 조회 기록으로 남김 — [조회 단계](APP_LOOKUP_STEPS.md)), `29c0232` 문서.
- **배포 전**: 가지 Preview(`29c0232`, `workon-j1j9uqv26`) Ready를 확인한 뒤 `main`에 올렸다(그 전에 시험 DB를 띄운 전체 시험 216파일 3,226개 통과·tsc 0).
- 배포 뒤 확인(로그인 없이, 운영 주소): `/`·`/login`·`/apps/builder`·`/apps/run` 200, `POST /api/chat`·`PATCH /api/agents/[id]`·`GET /api/v1/adoption-report` 401. pg_cron 호출 200(12:16~12:19 KST).
- **확인하지 못한 것**(사용자 몫): 로그인해 앱 빌더에서 문서 찾기 단계를 넣어 저장하고(문서 찾기 능력이 켜지는지), 문서를 올린 앱으로 실행해 '문서 찾기: … — 문서 N개'·찾은 근거·원본 링크, 근거 없는 조회어의 '정보 공백' 표시와 결과의 '확인 필요' 문구를 보기(실제 NODA·모델 — 브라우저로 보지 않음, 개발 서버가 운영 DB를 씀).

## 2026-11-09(오전 3): 기관 통계 읽기 API — 범위 제한 키(0075)

- 2026-11-09 11:09 KST 배포 `dpl_8xMkn7BckbeFnxieWYg38uLFbW8n`(커밋 `4f62099`, `main` fast-forward — GitHub 연동). 사용자 선택("운영반영"). 되돌릴 때는 직전 `dpl_4SbeNkzGpWV2Mb668tosMBgpgvmo`(7f831ba)로 promote한다(0075 표는 옛 코드가 읽지 않는다 — 되돌리면 키 화면과 `/api/v1/*`만 없어진다).
- **마이그레이션 0075 운영 적용**(코드 전, `npm run db:migrate -- 0075`): `org_api_keys`·`org_api_key_calls` 두 표 RLS 켜짐·정책 0개, CHECK 7개·2개, `org_api_key_claim(text, timestamptz, integer)` 실행 권한 service_role만(anon·authenticated 없음), 행 0개를 읽기 전용으로 확인.
- 들어간 커밋: `cc5307e`(직전 배포 기록), `18370d7` 기관 통계 읽기 API(기관 전체 관리자가 범위·유효 기간을 정한 키를 '기관 정보' 화면에서 만들고 회수, `GET /api/v1/adoption-report`·`/api/v1/adoption-report/departments`·`/api/v1/usage-summary` — 숫자만, 직원별 400 — [기관 통계 API](ORG_API.md)), `4f62099` 문서.
- **배포 전**: 가지 Preview(`4f62099`, `workon-58rusvcb6`) Ready를 확인한 뒤 `main`에 올렸다(그 전에 시험 DB를 띄운 전체 시험 215파일 3,207개 통과·tsc 0, 0075는 시험 DB에 두 번 적용).
- 배포 뒤 확인(로그인 없이, 운영 주소): `/`·`/login` 200, `/admin/organization` 307(로그인으로), `/api/v1/*` 셋 모두 키 없이 401·**없는 키로 401**(운영 DB의 차지 함수가 답함 — 함수가 없으면 500), `GET`·`POST /api/admin/api-keys` 403. pg_cron 호출 200(11:09~11:11 KST).
- **확인하지 못한 것**(사용자 몫): 기관 전체 관리자로 로그인해 '기관 정보' 화면에서 키를 만들고, 그 키로 `/api/v1/adoption-report`를 불러 숫자를 받고, 회수 뒤 401이 되는지(브라우저로 보지 않음 — 개발 서버가 운영 DB를 씀). 기관 접속 허용 IP를 정한 기관이면 부르는 시스템의 주소가 그 안이어야 한다.

## 2026-11-09(오전 2): 문서 찾기 평가의 AI 채점(선택·참고)

- 2026-11-09 10:46 KST 배포 `dpl_4SbeNkzGpWV2Mb668tosMBgpgvmo`(커밋 `7f831ba`, `main` fast-forward — GitHub 연동). 사용자 선택("운영반영"). 되돌릴 때는 직전 `dpl_2BooX7TA3UQytXToAKUnrdmwS7QC`(cb225fe)로 promote한다. **마이그레이션 없음** — 채점은 기존 `rag_eval_runs` jsonb 안 `answer.judge`·`summary.answers.judge` 칸이라 옛 코드는 읽지 않는다.
- 들어간 커밋: `cbb8242`(직전 배포 기록), `9f979e7` 답변까지 평가의 AI 채점(`judge: true` — 기대 문서가 있는 질문의 답마다 같은 모델로 근거와 맞대 맞음·일부·틀림·근거 밖 내용·이유, 프로그램 판정은 그대로, 사용 기록 `rag_eval_judge` — [일괄 평가](RAG_EVAL.md)), `7f831ba` 문서.
- **배포 전**: 가지 Preview(`7f831ba`, `workon-3wmq90a94`) Ready를 확인한 뒤 `main`에 올렸다(그 전에 시험 DB를 띄운 전체 시험 213파일 3,183개 통과·tsc 0).
- 배포 뒤 확인(로그인 없이, 운영 주소): `/`·`/login` 200, `/admin/documents` 307(로그인으로), `GET`·`POST /api/admin/rag-eval` 403(관리자만), `POST /api/chat` 401. pg_cron 호출 200(10:45~10:47 KST), 앱 예약 실행기 heartbeat 10:45 KST.
- **확인하지 못한 것**(사용자 몫): 로그인한 관리자가 '답변까지 평가' + 'AI 채점도(참고)'를 실제 모델로 돌려 보기(모델 호출·비용 — 질문당 AI 두 번), 채점 이유가 사람이 보기에 맞는지(채점자 정확도는 재지 않음).

## 2026-11-09(오전): 문서 참조 관계의 거꾸로 목록('이 문서를 인용하는 문서')·참조 색인

- 2026-11-09 10:23 KST 배포 `dpl_2BooX7TA3UQytXToAKUnrdmwS7QC`(커밋 `cb225fe`, `main` fast-forward — GitHub 연동). 사용자 선택("운영반영"). 되돌릴 때는 `dpl_DaGEJQJ61yPuCeMrzh9NBgUjqwbK`(91a3ae7)로 promote한다. **마이그레이션 없음** — 참조 색인은 기존 `documents.metadata` jsonb 안 `references` 칸이라 옛 코드는 읽지 않는다.
- 들어간 커밋: `7bfbaaa`(직전 배포 기록), `004c12d` 이 문서를 인용하는 문서(문서마다 인용 이름 열쇠를 `metadata.references`에 색인, 같은 이름 열쇠로 거꾸로 찾기, 색인 범위 표시, 관리자 '색인 만들기' — [참조 관계](DOCUMENT_REFERENCES.md)), `f7a8999` 문서, `cb225fe` 색인 만들기 주소 고침.
- **한 번 고쳐 다시 배포했다**: 처음 배포 `dpl_6euvL7fPfdSxpkNVEeYs1VpU7Pch`(`f7a8999`, 10:16 KST)에서 색인 만들기 라우트가 `/api/documents/references/index`였는데, **Next.js는 `/index`로 끝나는 주소를 위 경로(`/api/documents/references`)로 308 돌려보내** 로그인 없는 점검에서 401 대신 308이 나왔다(단추가 운영에서 닿지 않음). 라우트 폴더를 `build`로 바꾸고(`POST /api/documents/references/build`) `tests/route-exports.test.ts`가 라우트·화면 폴더 이름 `index`를 막는다. 첫 배포는 7분 동안 운영이었고 그 사이 단추는 실패만 했다(데이터 변화 없음).
- **배포 전**: 가지 Preview(`f7a8999` `workon-jpndl1wf2`, `cb225fe` `workon-kwffk3u9y`) Ready를 확인한 뒤 `main`에 올렸다. 그 전에 시험 DB를 띄운 전체 시험 212파일 3,167개 통과·tsc 0(`f7a8999` 작업 트리). 고침 커밋은 관련 시험 3파일 29개만 돌렸고 tsc는 이 PC 메모리 부족으로 못 돌려 Vercel 빌드(타입 검사 포함)로 확인했다.
- 배포 뒤 확인(로그인 없이, 운영 주소): `/`·`/login` 200, `GET /api/documents/[id]/references`·`POST /api/documents/references/build` 401(옛 `/references/index`는 308 — 쓰지 않음). pg_cron 호출 200(10:21~10:24 KST), 앱 예약 실행기 heartbeat 10:20 KST.
- **확인하지 못한 것**(사용자 몫): 관리자 문서 화면 '참조 문서' 창에서 거꾸로 목록·색인 범위·'색인 만들기'를 실제 문서로 눌러 보기(브라우저로 보지 않음 — 개발 서버가 운영 DB를 씀). 운영 문서는 아직 색인이 없어 처음 열면 '…개만 색인했습니다'가 보이는 것이 정상이다.

## 2026-11-09(자정): 숫자 근거 다시 찾기·근거로 고쳐 쓰기·결과물 '대화에 올린 파일'·통합 찾기·문서 참조 관계

- 2026-11-09 00:23 KST 배포 `dpl_DaGEJQJ61yPuCeMrzh9NBgUjqwbK`(커밋 `91a3ae7`, `main` fast-forward — GitHub 연동). 사용자 선택("운영반영"). 되돌릴 때는 직전 `dpl_CVjVDhtAMJz6hjbaMeQmJLBMDWpa`(9695353)로 promote한다. **마이그레이션 없음** — 고쳐 쓴 답은 기존 `messages.source_references` jsonb 안 `revision` 칸이라 옛 코드는 읽지 않는다(되돌리면 고쳐 쓴 답이 화면에서만 안 보인다).
- 들어간 커밋: `367ab6b`(직전 배포 기록), `a0af1de` 숫자 근거 다시 찾기(문서 근거 답의 확인되지 않은 숫자가 든 문장으로 같은 찾기를 한 번 더, 문장 3개·5초, 모델 없음 — [숫자 근거 다시 찾기](NUMBER_RESEARCH.md))·근거로 고쳐 쓰기(`POST /api/messages/[id]/revise`, 답변 하나에 한 번·조건부 차지·사용 기록 `answer_revised`, 원래 답은 그대로 — [근거로 고쳐 쓰기](ANSWER_REVISE.md)), `322f558` 결과물 화면 '대화에 올린 파일'(`GET /api/attachments/mine`·`GET /api/attachments/[id]/original`)과 세 목록 통합 찾기, `506e564` 문서 참조 관계(`GET /api/documents/[id]/references`, 관리자만, 모델 없음 — [참조 관계](DOCUMENT_REFERENCES.md)), `91a3ae7` 문서.
- **배포 전**: 가지 Preview(`91a3ae7`, `workon-kkk79l4f4`) Ready를 확인한 뒤 `main`에 올렸다(그 전에 시험 DB를 띄운 전체 시험 212파일 3,159개 통과·tsc 0). 커밋마다의 타입 검사는 따로 돌리지 않았다(마지막 작업 트리로만 확인).
- 배포 뒤 확인(로그인 없이, 운영 주소): `/`·`/login`·`/files` 200, `POST /api/chat`·`GET /api/attachments/mine`·`GET /api/attachments/[id]/original`·`GET /api/documents/[id]/references`·`POST /api/messages/[id]/revise`·`GET /api/files` 401. pg_cron 호출 200, 배포 뒤 첫 앱 예약 실행기 호출(00:25 KST) 200·heartbeat 갱신.
- **확인하지 못한 것**(사용자 몫): 로그인한 직원 화면에서 숫자 근거 다시 찾기의 회색 안내·'근거로 숫자 다시 확인해 고쳐 쓰기' 단추를 실제 NODA·모델로 눌러 보기(모델 호출·비용), 결과물 화면의 '대화에 올린 파일' 목록·내려받기·통합 찾기, 관리자 문서 화면 '참조 문서' 창을 실제 문서로 열기(브라우저로 보지 않음 — 개발 서버가 운영 DB를 씀).

## 2026-11-08(저녁): 문서 찾기 평가의 답변까지 평가·갈래 건너가기와 단계 5개·예약 자동 이어 실행(0074)·실행 화면 자동 이어 실행

- 2026-11-08 19:37 KST 배포 `dpl_CVjVDhtAMJz6hjbaMeQmJLBMDWpa`(커밋 `9695353`, `main` fast-forward — GitHub 연동). 사용자 선택("운영반영"). 되돌릴 때는 직전 `dpl_7khjzWeMjGZxuB83vNdY9GwA1R16`(c11b472)로 promote한다(0074 칸은 옛 코드가 읽지 않는다. 다만 옛 코드의 빌더는 단계 4·5개 앱과 갈래의 `next`를 저장 때 거절하니, 되돌리기 전에 그런 앱이 생겼는지 본다).
- **마이그레이션 0074 운영 적용**(코드 전, `npm run db:migrate -- 0074`): `app_schedules.resume_message_id uuid`(NULL 허용)·`resume_count smallint NOT NULL DEFAULT 0`과 `app_schedules_resume_count_range`(0~10) 확인(읽기 전용), 운영 예약 0개.
- 들어간 커밋: `08582f2`(직전 배포 기록), `3b74235` 문서 찾기 일괄 평가의 답변까지 평가(질문 20개, 대화와 같은 프롬프트로 답을 한 번 만들어 인용·숫자·기대 답 핵심어를 프로그램이 판정, 사용 기록 `rag_eval_answer` — [일괄 평가](RAG_EVAL.md)), `e9a7848` 갈래의 건너가기(그래프 분기·병합 — 앞으로만)와 처리 단계 5개([조건 문서](CONDITIONAL_APP_STEPS.md)), `4b00993` 예약 실행의 자동 이어 실행(0074 — 입력만 쓰는 예약이 처리 시간에 멈추면 다음 실행기 차례에 끝난 단계부터, 한 차례 2번 — [앱 예약](APP_SCHEDULES.md)), `9695353` 실행 화면의 자동 이어 실행(처리 시간 멈춤에 오류 코드 `app_time_budget`, 화면이 끝난 단계부터 곧바로 이어 감 — 한 번 누름에 2번·진행이 늘 때만, 마이그레이션 없음)·문서.
- **배포 전**: 가지 Preview(`9695353`, `workon-5hm00fd5a`) Ready를 확인한 뒤 `main`에 올렸다(그 전에 시험 DB를 띄운 전체 시험 208파일 3,110개 통과·tsc 0, 0074는 시험 DB에 두 번 적용). 커밋마다의 타입 검사는 따로 돌리지 않았다(마지막 작업 트리로만 확인).
- 배포 뒤 확인(로그인 없이, 운영 주소): `/`·`/login`·`/apps/run`·`/apps/builder` 200, `/admin/documents` 307(로그인으로), `POST /api/admin/rag-eval` 403, `PUT /api/apps/schedules/[id]`·`POST /api/chat`·`/api/cron/app-schedules`(비밀값 없이) 401, 운영 주소가 새 배포를 가리킴, pg_cron 업무 작업자 호출 200.
- **확인하지 못한 것**(사용자 몫): 로그인한 관리자의 '답변까지 평가' 실제 실행(모델 호출·비용), 빌더에서 갈래 건너가기 고르기·5단계 앱 실행, 실제로 3분을 넘겨 멈춘 실행이 화면·예약에서 자동으로 이어 가는지(브라우저·실제 긴 실행으로 보지 않음).

## 2026-11-08(오후): 기관 예약 스위치(0070)·예약 결과 한글 파일(0071)·지방공기업 유형(0072)·결과물 파일 찾기·결과 양식 기본값·예약의 올린 파일(0073)·연동으로 파일 보내기

- 2026-11-08 16:08 KST 배포 `dpl_7khjzWeMjGZxuB83vNdY9GwA1R16`(커밋 `c11b472`, `main` fast-forward — GitHub 연동). 사용자 선택("운영반영"). 되돌릴 때는 직전 `dpl_EnripJvXGWr7bCDfHMmHoZUJDKi7`(bab42b8)로 promote한다(0070~0073 칸은 옛 코드가 읽지 않고, 0072는 값만 넓힘).
- **마이그레이션 0070·0071·0072·0073 운영 적용**(코드 전, `npm run db:migrate -- 00NN`): `organizations.app_schedules_disabled_at`·`app_schedules_disabled_reason`과 `organizations_app_schedules_switch_check`, `app_schedules.export_hwpx`(boolean NOT NULL DEFAULT false)·`files`(jsonb NOT NULL DEFAULT '[]')와 `app_schedules_files_shape`, `common_documents_org_type_check` 일곱 값('지방공기업' 포함)을 읽기 전용으로 확인. 기관 2곳 모두 예약 켜짐, 운영 예약 0개.
- 들어간 커밋: `5829303`(직전 배포 기록), `d8bb239` 결과물 '대화에서 만든 파일' 이름 찾기(`GET /api/files?q=`), `1461a6b` 기관 유형 '지방공기업'(0072 — 공통 보관함 `workon-c-lpe`), `c11b472` 기관 전체 앱 예약 스위치(0070 — [관리자 통제](APP_AUTOMATION_ADMIN.md))·예약 결과 한글 파일(0071)·앱 결과 한글 파일 기본 양식(`exportTemplateId` — [결과 내보내기](APP_RESULT_EXPORT.md))·예약의 올린 파일(0073 — [앱 예약](APP_SCHEDULES.md))·연동 호출의 `files`(마이그레이션 없음 — [앱 연동](APP_WEBHOOKS.md)).
- **배포 전**: 가지 Preview(`c11b472`, `workon-pap81f65f`) Ready를 확인한 뒤 `main`에 올렸다(그 전에 시험 DB를 띄운 전체 시험 204파일 3,053개 통과·tsc 0, 0070~0073은 시험 DB에 두 번씩 적용).
- 배포 뒤 확인(로그인 없이, 운영 주소): `/`·`/login`·`/apps/schedules`·`/apps/run`·`/apps/builder`·`/files`·`/api/system/maintenance` 200, `/admin/app-automations` 307(로그인으로), `GET /api/files?q=`·`GET /api/apps/schedules`·`PUT /api/apps/schedules/[id]`·`PUT /api/admin/app-automations/schedule-switch` 401, 토큰 없는·무효 토큰(`files` 포함) `POST /api/apps/webhook` 401, 운영 주소가 새 배포를 가리킴. 배포 뒤 첫 앱 예약 실행기 호출(pg_cron, 16:10 KST) 200·heartbeat 갱신.
- **확인하지 못한 것**(사용자 몫): 로그인한 관리자 '앱 예약·연동'에서 기관 전체 예약 끄기·켜기, 예약 '한글 파일로도 만들기'·'저장한 파일'로 실제 예약이 돌아 파일·메일이 오는지, 빌더 '결과 한글 파일 양식' 고르기, 외부 시스템이 `files`를 담아 연동을 부르는 실제 호출(브라우저·실호출로 보지 않음 — 개발 서버가 운영 DB를 씀). **지방공기업 기관이 있으면 슈퍼관리자가 기관 화면에서 유형을 '지방공기업'으로 고치고, 그 공통 문서는 공통 자료실 '지방공기업' 탭에 새로 올린다**(기존 기관 유형은 바꾸지 않았다).

## 2026-11-08(오전 2): 관리자 조치 알림 메일

- 2026-11-08 10:30 KST 배포 `dpl_EnripJvXGWr7bCDfHMmHoZUJDKi7`(커밋 `bab42b8`, `main` fast-forward — GitHub 연동). 사용자 선택("운영 반영"). 되돌릴 때는 직전 `dpl_3BimxgmcjMWRufsk8PjJsV9QZLy4`(a7dee35)로 promote한다. 마이그레이션 없음.
- 들어간 커밋: `97209e5`(직전 배포 기록), `bab42b8` 관리자가 앱 연동을 회수하거나 예약을 멈추·잠금을 풀면 주인 직원에게 사유와 함께 메일(실제로 행을 바꿨을 때만, 관리자 이름·입력값·결과·토큰 없음, 실패는 warning만 — [관리자 통제](APP_AUTOMATION_ADMIN.md)).
- **배포 전**: 가지 Preview(`bab42b8`, `workon-73m5ozuz0`) Ready를 확인한 뒤 `main`에 올렸다(그 전에 시험 DB를 띄운 전체 시험 200파일 3,012개 통과·tsc 0).
- 배포 뒤 확인(로그인 없이, 운영 주소): `/`·`/login`·`/apps/schedules`·`/api/system/maintenance` 200, `/admin/app-automations` 307(로그인으로), 관리자 연동 회수·예약 멈춤 `PATCH` 401, 운영 주소가 새 배포를 가리킴.
- **확인하지 못한 것**(사용자 몫): 관리자가 회수·멈춤·잠금 풀기를 한 뒤 직원 메일함에 알림이 오는지(실제 메일 발송 미확인).

## 2026-11-08(오전): 예약 고치기·예약 완료 메일(0069)·앱 실행 화면의 '지난 파일'

- 2026-11-08 10:09 KST 배포 `dpl_3BimxgmcjMWRufsk8PjJsV9QZLy4`(커밋 `a7dee35`, `main` fast-forward — GitHub 연동). 사용자 선택("운영 반영"). 되돌릴 때는 직전 `dpl_CJiXcrNHWRm9LReriozmHQCVgk5L`(b587269)로 promote한다(0069 칸은 옛 코드가 읽지 않는다).
- **마이그레이션 0069 운영 적용**(코드 전, `npm run db:migrate -- 0069`): `app_schedules.notify_on_success boolean NOT NULL DEFAULT false` 확인(읽기 전용 트랜잭션), 운영 예약 0개.
- 들어간 커밋: `bf58b33`(직전 배포 기록), `a7dee35` 예약 고치기(`GET`·`PUT /api/apps/schedules/[id]`, 만들기와 같은 검사 `schedule-request.ts`, 지금 앱 판·지금 부서로, 직원이 멈춘 예약은 멈춘 채·실행기가 멈춘 예약은 다시 켬, 관리자 잠금 403·실행 중 409 — [앱 예약](APP_SCHEDULES.md))·예약 완료 메일(예약마다 고름, 앱·시각·결과 보기 링크만)·입력형 앱 실행 화면의 '지난 파일'([파일 입력](APP_FILE_INPUTS.md)).
- **배포 전**: 가지 Preview(`a7dee35`, `workon-pqxtx8amu`) Ready를 확인한 뒤 `main`에 올렸다(그 전에 시험 DB를 띄운 전체 시험 199파일 3,008개 통과·tsc 0, 0069는 시험 DB에 두 번 적용).
- 배포 뒤 확인(로그인 없이, 운영 주소): `/`·`/login`·`/apps/run`·`/apps/schedules`·`/api/system/maintenance` 200, `GET /api/apps/schedules`·`GET`·`PUT /api/apps/schedules/[id]`·`GET /api/attachments/reusable` 401, 운영 주소가 새 배포를 가리킴.
- **확인하지 못한 것**(사용자 몫): 로그인한 화면에서 예약 '고치기'(입력·시각이 미리 채워지는지·저장 뒤 목록), '완료 메일 받기'를 켠 예약이 돈 뒤 메일이 오는지(실제 메일 발송 미확인), 실행 화면 '지난 파일'로 파일을 다시 붙여 실행.

## 2026-11-08(아침): 기관 전체 외부 연동 스위치(0068)·앱 결과를 기관 한글 양식에

- 2026-11-08 09:21 KST 배포 `dpl_CJiXcrNHWRm9LReriozmHQCVgk5L`(커밋 `b587269`, `main` fast-forward — GitHub 연동). 사용자 선택("운영반영"). 되돌릴 때는 직전 `dpl_6FAbRZNgt7qqtAZngysv9CMxQ1zn`(c4fdc12)로 promote한다(0068 칸은 그대로 두어도 옛 코드는 읽지 않는다).
- **마이그레이션 0068 운영 적용**(코드 전, `npm run db:migrate -- 0068`): `organizations.app_webhooks_disabled_at`·`app_webhooks_disabled_reason` 두 칸과 `organizations_app_webhooks_switch_check` 확인(읽기 전용 트랜잭션), 기관 2곳 모두 켜짐(끈 기관 0).
- 들어간 커밋: `9f64363`(직전 배포 기록), `cc92e87` 기관 전체 외부 연동 스위치(기관 전체 관리자가 사유와 함께 끄고 켬, 끄면 외부 호출은 차지 전에 403·새 연동 403·직원 목록 안내, 토큰은 그대로, 보안 로그 high — [관리자 통제](APP_AUTOMATION_ADMIN.md)), `b587269` 앱 결과를 앱 비서의 기관 한글 양식(`{{주요 내용}}`·`{{본문}}` 자리)에 담아 내보내기(마이그레이션 없음 — [결과 내보내기](APP_RESULT_EXPORT.md)).
- **배포 전**: 가지 Preview(`b587269`, `workon-ksmo7nahz`) Ready를 확인한 뒤 `main`에 올렸다(그 전에 시험 DB를 띄운 전체 시험 199파일 3,000개 통과·tsc 0, 기관 양식 결과를 한글 2018로 열기·다시 저장·PDF 1쪽 확인).
- 배포 뒤 확인(로그인 없이, 운영 주소): `/`·`/login`·`/apps/run`·`/apps/webhooks`·`/api/system/maintenance` 200, `/admin/app-automations` 307(로그인으로), `GET /api/apps/export` 401, `PUT /api/admin/app-automations/webhook-switch` 401, 무효 토큰 `POST /api/apps/webhook` 401(스위치 칸 읽기 전 거절 그대로), 운영 주소가 새 배포를 가리킴.
- **확인하지 못한 것**(사용자 몫): 로그인한 관리자 '앱 예약·연동'에서 기관 전체 끄기·켜기와 그동안 외부 호출 403, 앱 결과 내보내기의 '담을 양식' 고르기·기관 양식 파일(브라우저로 보지 않음 — 개발 서버가 운영 DB를 씀).

## 2026-11-08(새벽): 입력형 앱 입력 항목의 조건부 필수

- 2026-11-08 00:26 KST 배포 `dpl_6FAbRZNgt7qqtAZngysv9CMxQ1zn`(커밋 `c4fdc12`, `main` fast-forward — GitHub 연동). 사용자 선택("운영반영"). 되돌릴 때는 직전 `dpl_8iudnDGn2B2xk2w7exnrb5mPDFZx`(6a7d080)로 promote한다. 마이그레이션 없음.
- 들어간 커밋: `d5ec1e1`(직전 배포 기록), `c4fdc12` 입력 항목의 조건부 필수(`fields[].requiredWhen` — 다른 입력 항목 값에 따라 필수, `renderAppInput`이 판정해 실행·예약·연동 모두 거절, 빌더 '다른 항목에 따라 필수', 실행 화면의 '(필수)'·조건 안내 — [조건 문서](CONDITIONAL_APP_STEPS.md)).
- **배포 전**: 가지 Preview(`c4fdc12`, `workon-h3lsld037`) Ready를 확인한 뒤 `main`에 올렸다(그 전에 전체 시험 197파일 2,875개 통과·100개 건너뜀(시험 DB 없이)·tsc 0 — 이 PC의 다른 프로젝트가 메모리를 써서 `--maxWorkers=1`로 돌림).
- 배포 뒤 확인(로그인 없이, 운영 주소): `/`·`/login`·`/apps/run`·`/apps/builder`·`/api/system/maintenance` 200, `GET /api/files` 401, 운영 주소가 새 배포를 가리킴.
- **확인하지 못한 것**(사용자 몫): 로그인한 빌더에서 조건부 필수를 걸어 저장하고, 실행 화면에서 조건에 따라 '(필수)'가 붙고 비우면 거절되는지(브라우저로 보지 않음).

## 2026-11-07(밤): 입력형 앱 실행 전 예상 AI 호출 수

- 2026-11-07 20:54 KST 배포 `dpl_8iudnDGn2B2xk2w7exnrb5mPDFZx`(커밋 `6a7d080`, `main` fast-forward — GitHub 연동). 사용자 선택("운영반영"). 되돌릴 때는 직전 `dpl_5pvBpre1eUxByd6fj4SiaJBwUbNg`(568b1a9)로 promote한다. 마이그레이션 없음.
- 들어간 커밋: `96871fc`(직전 배포 기록), `6a7d080` 입력형 앱 실행 화면의 예상 AI 호출 수(`src/lib/apps/call-estimate.ts` — 중간·분류 단계 한 번·마지막 단계 한 번·반복은 줄 수/파일 수·조회는 AI 사용량 없이 따로·분류 결과로 갈리는 단계는 많으면에만·긴 첨부 추리기는 안내만).
- **배포 전**: 가지 Preview(`6a7d080`, `workon-r73dksska`) Ready를 확인한 뒤 `main`에 올렸다(그 전에 전체 시험 196파일 2,967개·tsc 0).
- 배포 뒤 확인(로그인 없이, 운영 주소): `/`·`/login`·`/apps/run`·`/api/system/maintenance` 200, `GET /api/files` 401, 운영 주소가 새 배포를 가리킴.
- **확인하지 못한 것**(사용자 몫): 로그인한 실행 화면에서 예상 호출 줄이 입력·파일에 따라 바뀌는지(브라우저로 보지 않음).

## 2026-11-07(오후 3): 대화에서 만든 파일·법령 근거 조사 앱·기본 세트 갱신

- 2026-11-07 15:16 KST 배포 `dpl_5pvBpre1eUxByd6fj4SiaJBwUbNg`(커밋 `568b1a9`, `main` fast-forward — GitHub 연동). 사용자 선택("운영 반영"). 되돌릴 때는 직전 `dpl_CknxZF5uXr1d92YZQ7qMWCCbNdj6`(f84f67a)로 promote한다. 마이그레이션 없음.
- 들어간 커밋: `990275b`(직전 배포 기록), 결과물 화면 '대화에서 만든 파일'(`GET /api/files` — 내 것만, 시각·id 쪽 넘기기), `568b1a9` '법령 근거 조사' 기본 앱(조회 단계 → 정리, 능력 `public_data` law)·관리자 '기본 비서·앱 세트'의 갱신(사람이 고치지 않았는데 내용이 다른 것만 `save_agent` `preset_update`, `security_logs` `preset_agents_updated`).
- **배포 전**: 가지 Preview(`568b1a9`, `workon-f1tzpuxup`) Ready를 확인한 뒤 `main`에 올렸다(그 전에 시험 DB를 띄운 전체 시험 195파일 2,960개·tsc 0). 법령 근거 조사의 두 조회(법령 검색·조문 본문)는 이 PC의 기관 자체 `LAW_API_OC`로 실호출 확인.
- 배포 뒤 확인(로그인 없이, 운영 주소): `/login`·`/chat`·`/files` 200, `GET /api/files` 401, `POST /api/admin/preset-agents`(갱신) 403, 운영 주소가 새 배포를 가리킴.
- **운영 DB는 바꾸지 않았다** — 기본 입력형 앱 여섯은 기관 전체 관리자가 관리자 비서 화면에서 설치한다.
- **확인하지 못한 것**(사용자 몫): 로그인한 결과물 화면의 대화 파일 목록·더 보기·내려받기, 관리자 패널에서 운영 기관의 기본 비서가 '최신'/'바꿀 수 있음' 중 무엇으로 보이는지와 갱신, 법령 근거 조사 앱을 운영에서 실제로 돌린 결과(운영 `LAW_API_OC` 값은 보지 않음).

## 2026-11-07(오후 2): 기본 입력형 앱 다섯·관리자 '기본 비서·앱 세트'

- 2026-11-07 14:02 KST 배포 `dpl_CknxZF5uXr1d92YZQ7qMWCCbNdj6`(커밋 `f84f67a`, `main` fast-forward — GitHub 연동). 사용자 선택("운영반영"). 되돌릴 때는 직전 `dpl_AmntxY7NErQLnEEEYxPUYxMnjZ41`(93c8cba)로 promote한다. 마이그레이션 없음.
- 들어간 커밋: `638a950`(직전 배포 기록), 기본 입력형 앱 다섯(사업 위험 검토·안내 메일 초안·과업지시서 초안·행사 안내문 초안·질의별 답변 방향 정리, 범주 '업무 앱', 능력 없음), `f84f67a` 관리자 비서 화면 '기본 비서·앱 세트'(`GET`·`POST /api/admin/preset-agents` — 설치는 기관 전체 관리자만, 이미 있는지는 기관 전체 이름으로, `security_logs` `preset_agents_installed`).
- **배포 전**: 가지 Preview(`f84f67a`, `workon-9u0nzty8d`) Ready를 확인한 뒤 `main`에 올렸다(그 전에 시험 DB를 띄운 전체 시험 194파일 2,946개·tsc 0).
- 배포 뒤 확인(로그인 없이, 운영 주소): `/login`·`/chat` 200, `/admin/agents` 307(로그인으로), `GET`·`POST /api/admin/preset-agents` 403, 운영 주소가 새 배포를 가리킴.
- **운영 DB는 바꾸지 않았다** — 기존 기관 2곳에는 아직 기본 입력형 앱이 없다. 기관 전체 관리자가 관리자 비서 화면에서 설치하거나 사용자가 `npm run seed:agents`를 돌린다. 새로 등록하는 기관은 등록 때 함께 깔린다.
- **확인하지 못한 것**(사용자 몫): 로그인한 관리자 화면에서 패널 목록·설치(설치 뒤 공식 비서 목록·직원 앱 목록에 '업무 앱'으로 나오는지), 기관 전체 관리자가 아닌 관리자에게 설치 단추가 막혀 보이는지, 다섯 앱을 실제로 돌린 답 품질.

## 2026-11-07(오후): 반복 단계 줄 단위 이어 실행·앱 실행 시간 예산

- 2026-11-07 13:30 KST 배포 `dpl_AmntxY7NErQLnEEEYxPUYxMnjZ41`(커밋 `93c8cba`, `main` fast-forward — GitHub 연동). 사용자 선택("운영반영"). 되돌릴 때는 직전 `dpl_8yP1r9js9VX6VXry6oxbsfvYUZrT`(4e45b00)로 promote한다. 마이그레이션 없음.
- 들어간 커밋: `7d73296`(직전 배포 기록), 줄마다 반복 단계의 줄 단위 이어 실행(끝난 줄을 기록 `partial`에 쌓고 이어 실행이 남은 줄만, 반복이 첫 단계여도 이어 실행 가능), `93c8cba` 앱 실행의 시간 예산(3분이 지나면 새 모델 호출 없이 멈춰 끝난 결과 저장, `/api/chat` `maxDuration = 300`, 예약 실행기는 호출 전체 마감 200초를 실행마다 넘김).
- **배포 전**: 가지 Preview(`93c8cba`, `workon-flygho353`) Ready를 확인한 뒤 `main`에 올렸다(그 전에 시험 DB를 띄운 전체 시험 192파일 2,927개·tsc 0).
- 배포 뒤 확인(로그인 없이, 운영 주소): `/login`·`/chat`·`/` 200, `POST /api/chat` 401, `/api/cron/app-schedules`(비밀값 없이) 401, 운영 주소가 새 배포를 가리킴.
- **확인하지 못한 것**(사용자 몫): 로그인한 화면에서 줄마다 반복 앱이 도중에 멈춘 뒤 '이어 실행'이 남은 줄만 도는지와 그 표시, 실제 긴 실행에서 3분 예산 안내가 뜨는지(함수 시간을 실제로 재지 않음), 다음 예약 실행(pg_cron 5분)이 평소처럼 200인지.

## 2026-11-07(낮): 앱 반복 단계를 첨부 파일마다

- 2026-11-07 12:27 KST 배포 `dpl_8yP1r9js9VX6VXry6oxbsfvYUZrT`(커밋 `4e45b00`, `main` fast-forward — GitHub 연동). 사용자 선택("운영반영"). 되돌릴 때는 직전 `dpl_CgDMdzNTPtQ7n7mnnUkFjtapvwmn`(acdc4f2)로 promote한다. 마이그레이션 없음.
- 들어간 커밋: `a71ca3a`(직전 배포 기록), `4e45b00` 입력형 앱의 중간 단계를 첨부 파일마다 반복(올린 파일 → 문서함 문서 순서, 파일마다 모델 한 번·원자료는 매번 전부, 결과는 파일 이름 머리로 이어 붙임, 긴 첨부 추리기 지시에 파일 이름을 남기라는 줄).
- **배포 전**: 가지 Preview(`4e45b00`, `workon-avf8nvyo7`) Ready를 확인한 뒤 `main`에 올렸다(그 전에 시험 DB를 띄운 전체 시험 191파일 2,912개·tsc 0).
- 배포 뒤 확인(로그인 없이, 운영 주소): `/login`·`/chat`·`/` 200, `POST /api/chat`·`GET /api/agents/favorite` 401, 운영 주소가 새 배포를 가리킴.
- **확인하지 못한 것**(사용자 몫): 앱 빌더에서 '첨부 파일마다' 고르기·저장, 파일 둘 이상으로 실행해 파일별 결과와 '반복 N개 파일' 표시, 실제 모델이 파일을 가려 쓰는지(비용 때문에 재지 않음).

## 2026-11-07(오전): 공통 기준 문서·비서 '문서' 탭·권한 구멍 셋

- 2026-11-07 10:56 KST 배포 `dpl_CgDMdzNTPtQ7n7mnnUkFjtapvwmn`(커밋 `acdc4f2`, `main` fast-forward — GitHub 연동). 사용자 선택("운영반영"). 되돌릴 때는 직전 `dpl_GMfSVYBHt43zHzY5TKrmz6n9rXiH`(04b83f1)로 promote한다. 마이그레이션 없음.
- 들어간 커밋: `288b288`(직전 배포 기록), `1d37e72` 관리자 문서 화면 '공통 기준 문서'(이 기관 유형이 지금 근거로 쓰는 정부 기준 문서, 읽기만), `a89e8e3` 비서 편집 창 '문서' 탭(주인이 읽기 상태 보기·다시 시도·지우기·더 올리기), `657f227` 화면 없는 옛 `/api/reports` 지움(직원이 자기 사용 기록을 고쳐 쓰던 PATCH), `34e6493` 슈퍼관리자 키 화면의 옛 Voyage 키 칸·확인 뺌, `ac01c1b` 키 화면 문구를 사실대로(저장한 키는 보관만, 호출은 서버 환경 변수 키), `acdc4f2` 옛 즐겨찾기 라우트는 쓸 수 있는 비서만(같은 부서 동료의 나만의 비서 설정이 새던 길).
- **배포 전**: 가지 Preview(`acdc4f2`, `workon-4rcuffua4`) Ready를 확인한 뒤 `main`에 올렸다(그 전에 시험 DB를 띄운 전체 시험 190파일 2,904개·tsc 0).
- 배포 뒤 확인(로그인 없이, 운영 주소): `/login`·`/chat`·`/` 200, `GET`·`POST /api/agents/favorite` 401, `GET /api/reports` 404, `GET /api/admin/common-documents` 403, 운영 주소가 새 배포를 가리킴.
- **확인하지 못한 것**(사용자 몫): 로그인한 화면 — 관리자 문서 화면의 '공통 기준 문서' 목록·원본 열기, 비서 편집 창 '문서' 탭의 읽기 상태·다시 시도·지우기·올리기, 슈퍼관리자 키 화면 문구, 즐겨찾기 별표 켜고 끄기.

## 2026-11-06(밤): 기관 테마 색(0067)·위쪽 막대 없이 사이드바 하나·홈에서 바로 묻기·한글 Enter

- 2026-11-06 21:13 KST 배포 `dpl_GMfSVYBHt43zHzY5TKrmz6n9rXiH`(커밋 `04b83f1`, `main` fast-forward — GitHub 연동). 사용자 선택("0067 db 적용해줘" → "운영반영"). 되돌릴 때는 직전 `dpl_52UMLxUB2xd3VuLCJbg9yiXFYJf9`(4eadd5d)로 promote한다 — 0067 칸은 옛 코드가 읽지 않아 그대로 둬도 된다.
- **배포 전**: 운영 DB 0067 적용(`npm run db:migrate -- 0067`, 읽기 전용 확인: `theme_color text` NULL 허용·CHECK `#rrggbb` 소문자·적용 기록, 기관 2곳 모두 색 없음). 가지 Preview(`04b83f1`, `workon-kkf9hxlyq`) Ready를 확인한 뒤 `main`에 올렸다(그 전에 전체 시험 2,882개·tsc 0).
- 들어간 커밋: `8fb6697`(직전 배포 기록), `4570e2b` 기관 테마 색(관리자 '기관 정보'에서 8색·직접 고르기, 흰 글 대비 4.5:1 미만 거절, 업무 틀 안 화면의 청록 197곳을 Tailwind `ws-*` 색으로), `8e05f43` 넓은 화면은 위쪽 막대 없이(로고는 사이드바 위, 사용자 메뉴는 아래), `4a4f116` 업무 홈 '바로 묻기'(질문은 이 탭의 sessionStorage로 `/chat`에 넘김) + 한글 조합 중 Enter 9곳, `6ef81f3` 마지막 브랜딩을 사람마다 기억, `ac7aa90` 낮은 창에서 사이드바 아래가 잘리지 않게, `77bd480` 기관 전용 로그인도 테마 색(서버가 먼저 읽음), `df07f67` 브랜딩 캐시를 사람·경로별로(공용 로그인 뒤 기본값이 남던 결함), `04b83f1` 0067 적용 기록.
- 배포 뒤 확인(로그인 없이, 운영 주소): `/login`·`/chat`·`/`·`/signin/{없는 경로}` 200, `POST /api/chat` 401, `GET /api/admin/organization` 403, `GET /api/branding`이 `themeColor: null`을 싣고 옴(없는 경로도 같은 꼴), `/chat` 묶음에 `workon:chat-handoff`·`workon:branding`, CSS에 `--ws-accent:8 127 140`.
- **확인하지 못한 것**(사용자 몫): 로그인한 화면 — 사이드바 위 로고·아래 사용자 메뉴(로그아웃)·접은 모양, 업무 홈 '바로 묻기' → AI 대화에서 답, 한글 입력 뒤 Enter로 보낼 때 마지막 글자가 남지 않는지, 관리자 '기관 정보'에서 테마 색 저장 → 업무 화면·기관 전용 로그인 색, 기본 청록 화면이 예전과 같은지(가까운 청록 몇 가지를 하나로 합침).

## 2026-11-06(오후): 사이드바 접기

- 2026-11-06 15:18 KST 배포 `dpl_52UMLxUB2xd3VuLCJbg9yiXFYJf9`(커밋 `4eadd5d`, `main` fast-forward — GitHub 연동). 사용자 선택("운영반영"). 되돌릴 때는 직전 `dpl_8po4buxTsHomUkTwEsa95sFiWZQv`(04f6b70)로 promote한다. 마이그레이션 없음.
- 들어간 커밋: `2bc96b1`(직전 배포 기록), `4eadd5d` 업무 틀 사이드바 접기 — 위 단추로 72px 아이콘만 남기고 접음(이름은 title·aria-label), 접으면 최근 대화 숨김, 접은 상태는 이 브라우저의 localStorage에만(`src/lib/sidebar-pref.ts`, 못 쓰면 펼침).
- **배포 전**: 가지 Preview(`4eadd5d`, `workon-l5mwu73c9`) Ready를 확인한 뒤 `main`에 올렸다(그 전에 전체 시험 2,840개·tsc 0).
- 배포 뒤 확인(로그인 없이, 운영 주소): `/login`·`/chat`·`/` 200, `POST /api/chat`·`GET /api/conversations` 401, 운영 `/chat`이 싣는 묶음(`8349-…js`)에 `workon:sidebar-collapsed`가 들어 있음.
- **확인하지 못한 것**(사용자 몫): 로그인한 화면에서 접기·펼치기, 접은 채 새로고침해도 접혀 있는지, 접은 상태의 아이콘 이름 풍선.

## 2026-11-06(낮): 사이드바 하나·비서 없이 바로 묻기

- 2026-11-06 13:10 KST 배포 `dpl_8po4buxTsHomUkTwEsa95sFiWZQv`(커밋 `04f6b70`, `main` fast-forward — GitHub 연동). 사용자 선택("운영반영"). 되돌릴 때는 직전 `dpl_CdmkaG3Fm47gK7murQXiMhXcMqr3`(a3a2f41)로 promote한다. 마이그레이션 없음.
- 들어간 커밋: `408d325`(직전 배포 기록), `a2e9124` 왼쪽을 사이드바 하나로 — 업무 틀 사이드바의 업무 메뉴 아래 '최근 대화'(대화 목록 둘째 칸 없앰, 고르면 `/chat?conv=ID`, 작은 화면은 '지난 대화' 펼치기), `04f6b70` 첫 화면 입력창에 비서를 고르지 않고 바로 묻기(답할 비서 = 고른 비서 → 이번에 쓴 비서 → 마지막 대화의 비서 → 첫 공식 비서, '답할 비서: 이름' 표시) + 적은 질문이 대화 화면으로 넘어가며 버려지던 결함.
- **배포 전**: 가지 Preview(`04f6b70`, `workon-jgg2v2n8j`) Ready를 확인한 뒤 `main`에 올렸다(그 전에 전체 시험 2,838개·tsc 0).
- 배포 뒤 확인(로그인 없이, 운영 주소): `/login`·`/chat` 200, `POST /api/chat`·`GET /api/conversations?limit=1` 401, 운영 주소가 새 배포를 가리킴.
- **확인하지 못한 것**(사용자 몫): 로그인한 화면에서 왼쪽 사이드바의 최근 대화 고르기·'+ 새 대화'·새 대화가 목록에 바로 뜨는지, 첫 화면에서 비서 없이 적은 질문이 답할 비서로 한 번 보내지는지, 작은 화면의 '지난 대화' 펼치기.

## 2026-11-06(오전): AI 대화 화면을 업무 화면과 같은 디자인으로

- 2026-11-06 10:40 KST 배포 `dpl_CdmkaG3Fm47gK7murQXiMhXcMqr3`(커밋 `a3a2f41`, `main` fast-forward — GitHub 연동). 사용자 선택("운영반영"). 되돌릴 때는 직전 `dpl_8uQLLZPMjfPCkeoqWuSYwPatVBhN`(f6d11a1)로 promote한다. 마이그레이션 없음.
- 들어간 커밋: `3a4a394`(직전 배포 기록), `a3a2f41` `/chat`을 업무 틀(WorkShell) 안에서 그리기·밝은 대화 목록·첫 화면과 비서 탭을 업무 홈 꼴로·대화 부품의 남색을 청록으로(기능 그대로, 업무 홈을 끈 기관의 `/`는 틀 없이).
- **배포 전**: 가지 Preview(`a3a2f41`, `workon-api7rxy9a`) Ready를 확인한 뒤 `main`에 올렸다(그 전에 전체 시험 2,830개·tsc 0).
- 배포 뒤 확인(로그인 없이, 운영 주소): `/login`·`/chat`·`/api/system/maintenance` 200, `POST /api/chat` 401, 운영 주소가 새 배포를 가리킴.
- **확인하지 못한 것**(사용자 몫): 로그인한 `/chat` 화면 모양(왼쪽 업무 메뉴 + 대화 목록 + 대화)·대화·공유·첨부가 그대로 되는지, 좁은 화면에서 두 목록이 나란히 있어 대화 칸이 좁지 않은지.

## 2026-11-06(아침 3): 1,000행 상한 목록 둘

- 2026-11-06 09:33 KST 배포 `dpl_8uQLLZPMjfPCkeoqWuSYwPatVBhN`(커밋 `f6d11a1`, `main` fast-forward — GitHub 연동). 사용자 선택("운영반영"). 되돌릴 때는 직전 `dpl_CJFVQsNcwwXpBPYtE1eMX2XPLbvF`(7972d66)로 promote한다. 마이그레이션 없음.
- 들어간 커밋: `1e7eac9`(직전 배포 기록), `f6d11a1` 대화 목록 첫 메시지 미리보기(대화마다 한 줄·쪽 크기 검사)·슈퍼관리자 직원 목록의 부서·기관 끝까지 읽기(기관으로 거를 때 직원이 빠지던 것)·보안 기록 개수 `head`([1,000행 상한](USAGE_ROW_CAP.md)).
- **배포 전**: 가지 Preview(`f6d11a1`, `workon-9c5x95rre`) Ready를 확인한 뒤 `main`에 올렸다(그 전에 전체 시험 2,826개·tsc 0).
- 배포 뒤 확인(로그인 없이, 운영 주소): `/login`·`/api/system/maintenance` 200, `GET /api/conversations?limit=abc`·`/api/super/accounts/users`·`/api/security-logs` 401.
- **확인하지 못한 것**(사용자 몫): 로그인한 대화 목록·슈퍼관리자 직원 목록의 기관 거르기.

## 2026-11-06(아침 2): 날짜를 한국 시간으로

- 2026-11-06 09:06 KST 배포 `dpl_CJFVQsNcwwXpBPYtE1eMX2XPLbvF`(커밋 `7972d66`, `main` fast-forward — GitHub 연동). 사용자 선택("운영반영"). 되돌릴 때는 직전 `dpl_UWCH75NDrx4mKisQqPUtPJKeHNc9`(59a9585)로 promote한다. 마이그레이션 없음.
- 들어간 커밋: `4db1d62`(직전 배포 기록), `7972d66` UTC 날짜 셈으로 한국 00:00~09:00 기록이 전날로 가던 곳 — 내 사용현황(일별·연속 사용일·달 경계), 슈퍼관리자 대시보드·사용량(시간별 표 9시간 밀림·고른 끝 날 하루가 빠짐)·기관 사용량·접속/시스템 로그·경보·API 키·계정, 감사·이용통계 기본 기간, 계약·기관 시작일 기본값, DART·나라장터 검색 끝 날(`src/lib/kst-time.ts`).
- **배포 전**: 가지 Preview(`7972d66`, `workon-pqbc1c6j3`) Ready를 확인한 뒤 `main`에 올렸다(그 전에 전체 시험 2,822개·tsc 0).
- 배포 뒤 확인(로그인 없이, 운영 주소): `/login`·`/api/system/maintenance` 200, `GET /api/my/stats`·`/api/super/usage?period=today`·`/api/super/dashboard` 401, `GET /api/admin/audit-logs` 403.
- **알아 둘 것**: 슈퍼관리자 화면의 '이번 달'·'오늘' 숫자와 일별·시간별 표가 한국 날짜 기준으로 바뀌어 배포 전과 다르게 보일 수 있다(전에는 오전 0~9시 기록이 전날·지난달로 묶였다). 한도·예산 판정은 원래 한국 시간이라 바뀌지 않았다.
- **확인하지 못한 것**(사용자 몫): 로그인한 화면에서 시간별 표·일별 차트·감사 기본 기간이 한국 날짜로 보이는지.

## 2026-11-06(아침): 원문에서 보기·대화 입력 필터 고침

- 2026-11-06 08:32 KST 배포 `dpl_UWCH75NDrx4mKisQqPUtPJKeHNc9`(커밋 `59a9585`, `main` fast-forward — GitHub 연동). 사용자 선택("운영반영"). 되돌릴 때는 직전 `dpl_7kFNkPGYU3HvUWfoVAjJqrk2Xebc`(0b01ddb)로 promote한다. 마이그레이션 없음.
- 들어간 커밋(5개): `0a64b40`(직전 배포 기록), `7e86bb1` 근거 창 '원문에서 보기'(원본을 글로 다시 읽어 근거 자리 강조, 스캔 PDF 제외), `804b385` 필터 — **한글 금지어를 한 번도 잡지 못하던 결함**·특수 글자 금지어로 검사가 깨지던 결함·단위 붙은 큰 금액(예산 150000000원)이 계좌번호로 막히던 오탐, `ef052f9` 사무실·대표 전화번호와 이메일은 막지 않음(사용자 결정 — 휴대전화·주민등록번호·카드·계좌번호 꼴은 계속 막음), `59a9585` 금지어 맞추기 규칙 한 곳(`forbidden-match.ts`).
- **배포 전**: 가지 Preview(`59a9585`, `workon-485jgu6mm`) Ready를 확인한 뒤 `main`에 올렸다(그 전에 전체 시험 2,815개·tsc 0).
- 배포 뒤 확인(로그인 없이, 운영 주소): `/login`·`/api/system/maintenance` 200, `GET /api/documents/[id]/text`·`GET /api/common-documents/[id]/text`·`POST /api/chat` 401.
- **알아 둘 것**: 이 배포부터 관리자가 등록해 둔 **한글 금지어가 실제로 걸린다**(전에는 등록만 되고 걸리지 않았다) — 예전에 넣어 둔 금지어가 있으면 그 낱말이 든 질문이 거절되기 시작한다. 반대로 사무실 번호·이메일이 든 질문은 이제 통과한다.
- **확인하지 못한 것**(사용자 몫): 로그인한 대화에서 '원문에서 보기'의 근거 강조, 등록한 한글 금지어가 든 질문의 거절, 사무실 번호·메일이 든 질문 통과.

## 2026-11-06(새벽): 지난 파일·이어지는 질문·답변 평가·부서별 도입 현황·완료 시간·공식 앱 신청·반복 단계(0064~0066)

- 2026-11-06 01:17 KST 배포 `dpl_7kFNkPGYU3HvUWfoVAjJqrk2Xebc`(커밋 `0b01ddb`, `main` fast-forward — GitHub 연동). 사용자 선택("운영반영"). 되돌릴 때는 직전 `dpl_9j3pMNLWLi99bsn7KpTC78S1uLJg`(ee11d03)로 promote한다 — **0064~0066은 되돌리지 않는다**(표·함수 추가와 같은 이름 함수 다시 정의뿐 — 옛 코드는 새 표·칸을 읽지 않는다).
- 들어간 커밋(8개): `681dc5f`(직전 배포 기록), `acdcc66` 대화 '지난 파일' 다시 붙이기, `1ce267a` 이어지는 짧은 질문은 앞 질문과 묶어 한 번 더 찾기, `1f1f614` 답변 평가(0064), `b85887d` 부서별 도입 현황(0065), `9e189ff` 앱 빌더 공식 앱 신청, `981f953` 도입 현황 완료까지 걸린 시간(0066), `0b01ddb` 앱 반복 단계([조건 문서](CONDITIONAL_APP_STEPS.md)·[도입 현황](ADOPTION_REPORT.md)).
- **배포 전**: 운영 DB에 0064~0066이 없음을 읽기 전용으로 확인한 뒤 차례로 적용(`db:migrate -- 0064` … `-- 0066`, 모두 OK). 다시 읽기 전용 확인: `message_feedback` 표·외래 키·CHECK 셋(평가·이유·이유는 아쉬움에만)·RLS 켜짐·권한 service_role만, `adoption_by_department` 함수 하나(anon 거짓·service_role 참, 한 기관 부르기 1줄), `adoption_report`가 `completed_median_hours`를 포함(칸 16개, 이번 달 완료 작업 없어 null). 가지 Preview(`0b01ddb`, `workon-4mckexkgh`) Ready를 확인한 뒤 `main`에 올렸다(그 전에 전체 시험 2,795개·tsc 0).
- 배포 뒤 확인(로그인 없이, 운영 주소): `/login`·`/api/system/maintenance`·`/apps/builder` 200, `GET /api/attachments/reusable`·`POST /api/attachments/reuse`·`PUT /api/messages/[id]/feedback` 401, `GET /api/admin/feedback-summary`·`GET /api/admin/adoption-report/departments`·`GET /api/admin/adoption-report` 403.
- **확인하지 못한 것**(사용자 몫): 로그인한 대화에서 '지난 파일' 다시 붙이기·짧은 후속 질문의 근거·답변 '도움됨/아쉬움', 관리자 통계의 답변 평가 표·부서별 보기·완료 시간 줄, 앱 빌더의 공식 앱 신청·반복 단계를 둔 앱 실제 실행.

## 2026-11-05(밤 2): 근거 창 원본 열기·앱 분류 단계

- 2026-11-05 22:52 KST 배포 `dpl_9j3pMNLWLi99bsn7KpTC78S1uLJg`(커밋 `ee11d03`, `main` fast-forward — GitHub 연동). 사용자 선택("운영반영"). 되돌릴 때는 직전 `dpl_8WE2so5EPQFsib27LF9PpfNBqAVH`(6ed909c)로 promote한다. 마이그레이션 없음.
- 들어간 커밋: `3592c3c`(직전 배포 기록), `55aba8c` 대화 근거 창 '원본 열기'(볼 수 있는 문서·쓸 수 있는 비서·같은 기관 유형만, 60초 서명 주소, PDF는 그 쪽), `ee11d03` 입력형 앱 분류 단계(뒤 단계 조건·갈래가 `@N`으로 가름 — [조건 문서](CONDITIONAL_APP_STEPS.md)).
- **배포 전**: 가지 Preview(`ee11d03`, `workon-qqmfm4cuv`) Ready를 확인한 뒤 `main`에 올렸다(그 전에 전체 시험 2,743개·tsc 0).
- 배포 뒤 확인(로그인 없이, 운영 주소): `/login`·`/api/system/maintenance`·`/apps/builder` 200, `GET /api/documents/[id]/original?page=3`·`GET /api/common-documents/[id]/original`·`GET /api/documents/tag-vocabulary` 401.
- **확인하지 못한 것**(사용자 몫): 로그인한 대화에서 근거 창 '원본에서 p.N 열기'(PDF가 그 쪽으로 열리는지·HWPX가 원래 이름으로 내려받아지는지), 빌더에서 분류 단계를 둔 앱을 만들어 실제 모델로 실행(분류 정확도는 재지 않았다).

## 2026-11-05(밤): 문서 태그·태그 분류표·평가 세트·앱 문서함 문서(0059~0063)

- 2026-11-05 22:25 KST 배포 `dpl_8WE2so5EPQFsib27LF9PpfNBqAVH`(커밋 `6ed909c`, `main` fast-forward — GitHub 연동). 사용자 선택("운영반영"). 되돌릴 때는 직전 `dpl_4AFuMXsF6zi4dVQ3XBkN3DdsK9k4`(56d20a2)로 promote한다 — **0059~0063은 되돌리지 않는다**(표·칸·CHECK 추가뿐, 옛 코드는 새 표·칸을 읽지 않는다).
- 들어간 커밋(8개): `0bc9384`(직전 배포 기록), `89ed69f` 앱 긴 첨부 맵-리듀스, `67b50bf` 일괄 평가 세트 보관(0059, [일괄 평가](RAG_EVAL.md)), `fc67533` 입력형 앱 '문서함에서 고르기', `41c4942` 비서 문서 태그·문서 목록 찾기·거르기(0060), `aaf8fb3` AI 태그 초안, `b11fef6` 기관 태그 분류표(0061)·여러 문서 AI 초안([문서 태그](DOCUMENT_TAGS.md)), `4918c49` 앱 예약·연동에 문서함 문서(0062·0063, [예약](APP_SCHEDULES.md)·[연동](APP_WEBHOOKS.md)), `6ed909c` 문서.
- **배포 전**: 운영 DB에 0059~0063이 하나도 없음을 읽기 전용으로 확인한 뒤 차례로 적용(`db:migrate -- 0059` … `-- 0063`, 모두 OK). 다시 읽기 전용 확인: `rag_eval_sets`·`document_tag_vocabularies` 표와 CHECK, 두 표 RLS 켜짐·권한은 service_role만, `documents.tags`·`app_schedules.document_ids`·`app_webhooks.document_ids` 칸 NOT NULL·기본 빈 배열·개수 CHECK, 기존 문서 3개(태그 0)·예약 0·연동 0, 세 칸을 select 할 수 있음. **0060·0062·0063은 목록이 select 하므로 코드보다 먼저 넣었다.** 가지 Preview(`6ed909c`, `workon-1yxr1hz13`) Ready를 확인한 뒤 `main`에 올렸다(그 전에 전체 시험 2,720개·tsc 0).
- 배포 뒤 확인(로그인 없이, 운영 주소): `/login`·`/api/system/maintenance` 200, `GET /api/documents/tag-vocabulary`·`PATCH /api/documents/[id]`·`GET /api/apps/schedules`·`GET /api/apps/webhooks`·`POST /api/apps/webhook` 401, `PUT /api/documents/tag-vocabulary`·`GET /api/admin/rag-eval/sets` 403(관리자 검사가 먼저 — 다른 관리자 라우트와 같은 꼴).
- **확인하지 못한 것**(사용자 몫): 로그인한 문서 화면에서 태그 붙이기·찾기·분류표 정하기·AI 초안(한 문서·여러 문서 — 모델 사용량이 기록된다), 일괄 평가 세트 저장, 문서함 문서를 고른 앱 실행·예약·연동 만들기. 운영에는 아직 태그·예약·연동이 하나도 없다.

## 2026-11-05(오후 2): 신구대비표 한글(HWPX)

- 2026-11-05 오후 배포 `dpl_4AFuMXsF6zi4dVQ3XBkN3DdsK9k4`(커밋 `56d20a2`, `main` fast-forward — GitHub 연동). 사용자 선택("운영반영"). 되돌릴 때는 직전 `dpl_B1S3CmtpuV4mgHVDc5Z8NkmbyveK`(911f69a)로 promote한다. 마이그레이션 없음.
- 들어간 커밋: `7ab1f99`(직전 배포 기록), `56d20a2` 신구대비표 한글 내려받기 — 개정 쪽 밑줄·현행 쪽 취소선, 표 넣기의 칸 조각·열 폭 비율, `next.config.mjs` 배포 묶음에 표준 양식(`/api/documents/**`·`/api/super/common-documents/**`) ([문서 판](DOCUMENT_EDITIONS.md)).
- **배포 전**: 가지 Preview(`56d20a2`, `workon-5q6fp7rkq`) Ready — 바뀐 `next.config.mjs`로 빌드가 통과함을 확인한 뒤 `main`에 올렸다(그 전에 전체 시험 2,542개·tsc 0, 한글 2018에서 샘플 신구대비표 열기·다시 저장·PDF).
- 배포 뒤 확인(로그인 없이): `/login`·`/api/system/maintenance` 200, `GET /api/documents/[id]/compare?format=hwpx`·`?format=xlsx`·`GET /api/super/common-documents/[id]/compare?format=hwpx`·`GET /api/documents` 401, `POST /api/rag-test` 403.
- **확인하지 못한 것**(사용자 몫): 로그인한 화면에서 '신구대비표 한글'을 실제로 내려받아 한글로 열기 — 운영 함수 묶음에 표준 양식이 들어갔는지는 이것으로만 확인된다(없으면 503 '기본 한글 양식이 준비되지 않았습니다').

## 2026-11-05(오후): 사용 기록 행 상한(0057·0058)·문서 판 시행일·두 판 비교·적용 기준일 판 고르기

- 2026-11-05 오후 배포 `dpl_B1S3CmtpuV4mgHVDc5Z8NkmbyveK`(커밋 `911f69a`, `main` fast-forward — GitHub 연동). 사용자 선택("운영반영"). 되돌릴 때는 직전 `dpl_C31cvHGWgodnnCvNiWWjmTLjGN7m`(ccc5a6f)로 promote한다 — **0057·0058은 되돌리지 않는다**(함수·색인 추가뿐, 옛 코드는 부르지 않는다).
- 들어간 커밋(10개): `b356f60`(직전 배포 기록), `1f518eb` API 1,000행 상한 — 한도 판정 DB 함수·쪽 읽기(0057, [1,000행 상한](USAGE_ROW_CAP.md)), `8ea3241` 비서 문서 새 판의 시행일 예약, `e40fbc6` 일괄 평가가 대화와 똑같이 찾기·세트 다시 쓰기, `0b29eaa` 이용통계를 DB에서 묶기(0058), `221c0d5` 두 판 신구 대비, `4767c78` 신구대비표 엑셀·번호 제목 위치, `71369a4` 공통 자료실 두 판 비교, `5ebe33b` 규정 확인의 적용 기준일 판 고르기, `911f69a` 단건 검색 시험도 대화와 같은 찾기([문서 판](DOCUMENT_EDITIONS.md)·[일괄 평가](RAG_EVAL.md)).
- **배포 전**: 0057은 사용자가 오전에, 0058은 낮에 운영 DB에 적용해 두었다. 배포 직전 읽기 전용으로 다시 확인: `organization_chat_tokens`·`usage_summary` 함수 각 하나, `documents.replaces_id`·`effective_from`, `common_documents.replaces_id`·`storage_path` 칸 있음. 가지 Preview(`911f69a`, `workon-l0cyxzo3u`) Ready를 확인한 뒤 `main`에 올렸다(그 전에 전체 시험 2,530개·tsc 0, 업무 흐름 시험은 시험 DB로 41개).
- 배포 뒤 확인(로그인 없이, 운영 주소): `/login`·`/api/system/maintenance` 200, 새 라우트 `GET /api/documents/[id]/compare`(`?format=xlsx` 포함)·`GET /api/super/common-documents/[id]/compare` 401, `GET /api/admin/usage-summary`·`POST /api/rag-test`·`GET /api/admin/rag-eval` 403.
- **확인하지 못한 것**(사용자 몫): 로그인한 관리자 화면에서 이용통계 세 축·문서 화면 '옛 판과 비교'·신구대비표 엑셀 내려받기·검색 시험의 [공통] 표시, 슈퍼관리자 공통 자료실 '옛 판과 비교', 시행일을 예약한 새 판으로 대화·규정 확인. 운영에는 바꾼 옛 판이 있는 문서가 아직 없을 수 있다.

## 2026-11-05(새벽): 월별 도입 현황 보고서(0056)

- 2026-11-05 00:00 KST쯤 배포 `dpl_C31cvHGWgodnnCvNiWWjmTLjGN7m`(커밋 `ccc5a6f`, `main` fast-forward — GitHub 연동). 사용자 선택("0056 반영해줘"). 되돌릴 때는 직전 `dpl_FpeEx9eUqFb1nUcesfE9hFe9Jt6P`(b8e72a9)로 promote한다 — **0056은 되돌리지 않는다**(함수 추가뿐).
- 들어간 커밋: `90c4882`(직전 배포 기록), `ccc5a6f` 월별 도입 현황 보고서([도입 현황](ADOPTION_REPORT.md)).
- **배포 전**: 운영 DB에 0056 적용(`db:migrate -- 0056`). 읽기 전용 확인: `adoption_report` 함수 하나, 실행 권한 anon·authenticated 거짓·service_role 참, 두 기관에 11월을 불러 15개 칸이 모두 나옴(각 60ms 안). 가지 Preview(`ccc5a6f`, `workon-e4rwcea2j`) Ready를 확인한 뒤 `main`에 올렸다(그 전에 전체 시험 2,441개·tsc 0).
- 배포 뒤 확인: `/admin/stats` 로그인 없이 307, `/apps` 200, 관리자 세션 없는 `GET /api/admin/adoption-report`(달 있음·없음) 403, 예약 실행기 pg_cron 배포 뒤에도 200.
- **확인하지 못한 것**: 로그인한 관리자 통계 화면에서 보고서 표·CSV 내려받기(사용자 몫).

## 2026-11-04(밤 4): 비서 문서의 판(개정본) 관리(0055)

- 2026-11-04 23:40 KST쯤 배포 `dpl_FpeEx9eUqFb1nUcesfE9hFe9Jt6P`(커밋 `b8e72a9`, `main` fast-forward — GitHub 연동). 사용자 선택("운영 반영"). 되돌릴 때는 직전 `dpl_2MnuNeVvVmYpf7BaApBLm9pjLo1h`(6307a5c)로 promote한다 — **0055는 되돌리지 않는다**(칸·CHECK 추가, 옛 코드는 새 칸을 읽지 않고 `retired` 행도 없다).
- 들어간 커밋: `ce6e7a2`(직전 배포 기록), `b8e72a9` 비서 문서의 판 관리([문서 판](DOCUMENT_EDITIONS.md)).
- **배포 전**: 운영 DB에 0055 적용(`db:migrate -- 0055`). 읽기 전용 확인: 칸 셋(`replaces_id` uuid·`retired_at`·`effective_from` date), CHECK 셋(`documents_noda_status_check`에 `retired`·`documents_replaces_not_self`·`documents_retired_pair`), 기존 문서 3개(모두 ready) 그대로, 문서 찾기·목록과 같은 칸 묶음 select 됨. **칸이 없으면 문서 있는 비서의 대화가 막히므로 코드보다 먼저 넣었다.** 가지 Preview(`b8e72a9`, `workon-bi7q5083w`) Ready를 확인한 뒤 `main`에 올렸다(그 전에 전체 시험 2,433개·tsc 0).
- 배포 뒤 확인: `/admin/documents` 로그인 없이 307, `/apps` 200, 로그인 없는 `GET /api/documents`·`POST /api/documents/confirm` 401·`POST /api/documents/assign` 403(관리자 검사 — 전과 같음), 예약 실행기 pg_cron 배포 뒤에도 200.
- **확인하지 못한 것**: 로그인한 문서 화면에서 개정본을 '바꿀 옛 판'으로 올려 실제 NODA 읽기 → 옛 판 지난 판 → 대화가 새 판만 근거로 쓰는지(사용자 몫).

## 2026-11-04(밤 3): 문서 찾기 일괄 평가(0054)

- 2026-11-04 22:50 KST쯤 배포 `dpl_2MnuNeVvVmYpf7BaApBLm9pjLo1h`(커밋 `6307a5c`, `main` fast-forward — GitHub 연동). 사용자 선택("운영 반영"). 되돌릴 때는 직전 `dpl_3xfVqFGsFbZAj7HyZz8gyoP1vt1X`(6659a95)로 promote한다 — **0054는 되돌리지 않는다**(표 추가뿐, 옛 코드는 쓰지 않음).
- 들어간 커밋: `ed120e2`(직전 배포 기록), `6307a5c` 문서 찾기 일괄 평가([일괄 평가](RAG_EVAL.md)).
- **배포 전**: 운영 DB에 0054 적용(`db:migrate -- 0054`). 읽기 전용 확인: `rag_eval_runs` 칸 10개·CHECK 4개·RLS 켜짐, anon·authenticated는 읽기·쓰기 권한 없음, service_role만 있음, 색인 둘. 가지 Preview(`6307a5c`, `workon-8lcor95dg`) Ready를 확인한 뒤 `main`에 올렸다(그 전에 전체 시험 2,421개·tsc 0).
- 배포 뒤 확인: `/admin/documents` 로그인 없이 307, `/apps` 200, 관리자 세션 없는 `GET`·`POST /api/admin/rag-eval` 403(단건 검색 시험과 같은 꼴), 예약 실행기 pg_cron 배포 뒤에도 200.
- **확인하지 못한 것**: 로그인한 관리자 화면에서 세트를 붙여 실제 NODA로 평가 한 번(평가 기록이 운영 DB에 남는다 — 사용자 몫).

## 2026-11-04(밤 2): 입력형 앱 시험 판·배포(0053)

- 2026-11-04 22:25 KST쯤 배포 `dpl_3xfVqFGsFbZAj7HyZz8gyoP1vt1X`(커밋 `6659a95`, `main` fast-forward — GitHub 연동). 사용자 선택("운영 반영").
- 되돌릴 때는 직전 `dpl_ExPiSLnpY5PgnBfiGqVfpcPf4HJW`(f0db3e4)로 promote한다. **0053은 되돌리지 않는다** — 칸 추가뿐이고 옛 코드는 이 칸을 읽지 않는다.
- 들어간 커밋: `bbd9312`(직전 배포 기록), `6659a95` 부서·공식 입력형 앱의 시험 판([시험 판](APP_DRAFTS.md)).
- **배포 전**: 운영 DB에 0053을 적용했다(`db:migrate -- 0053`). 읽기 전용으로 확인한 것:
  - `agents.app_draft` jsonb 칸이 있다.
  - `agents_app_draft_shape` CHECK가 COALESCE 꼴로 들어갔다.
  - 비서 42개 중 시험 판이 있는 것은 0개다.
  - 대화 실행기와 같은 칸 묶음(`… app_definition, app_draft`)을 select 하면 된다. **이 칸이 없으면 모든 대화가 멈추므로 코드보다 먼저 넣었다.**
  - 가지 Preview(`6659a95`, `workon-gfg0xrn78`) Ready를 확인한 뒤 `main`에 올렸다. 그 전에 전체 시험 2,408개를 통과했고 tsc는 0이었다.
- 배포 뒤 확인:
  - 화면: `/apps`·`/apps/builder`·`/apps/run?…&draft=1` 200.
  - 로그인 없는 요청: `/api/agents`·`/api/chat`(POST)·`PUT /api/agents/[id]/app-draft` 401. `GET …/app-draft`는 처리기가 없어 405.
  - 예약 실행기 pg_cron은 배포 뒤에도 13:24·13:25·13:26(UTC) 모두 200.
- **확인하지 못한 것**:
  - 로그인한 빌더에서 시험 판 저장 → 시험 실행 → 배포 → 버리기.
  - 운영에서 실제 대화 한 번(로그인 필요). 대화가 새 칸을 읽는 길은 위 select로만 확인했다.

## 2026-11-04(밤): 앱 공공 데이터 조회 단계·법령 본문·개인 월 한도 알림(0052)

- 2026-11-04 21:30 KST쯤 배포 `dpl_ExPiSLnpY5PgnBfiGqVfpcPf4HJW`(커밋 `f0db3e4`, `main` fast-forward — GitHub 연동). 사용자 선택("운영에 올려줘"). 되돌릴 때는 직전 `dpl_HbUow4tgdQ8sS45SrEP8K4CnhL6d`(dfb8c95)로 promote한다 — **0052는 되돌리지 않는다**(CHECK를 넓히고 함수를 더했을 뿐, 옛 코드는 둘을 쓰지 않는다).
- 들어간 커밋
  - `60e8f43`: 직전 배포 기록
  - `9c2337d`: 입력형 앱 중간 단계의 공공 데이터 조회 — 법령·통계표·입찰공고 검색, 앱 전용 법령·자치법규 본문([조회 단계](APP_LOOKUP_STEPS.md))
  - `f0db3e4`: 개인 월 한도 알림 메일(0052, [예산 알림](BUDGET_ALERTS.md))
- **배포 전**: 운영 DB에 0052 적용(`db:migrate -- 0052`). 읽기 전용으로 확인했다.
  - `budget_alerts_subject_check`·`budget_alerts_kind_check`가 `user:{id}`·`user_monthly`를 받는다.
  - `organization_user_budget_usage`는 하나뿐이고, 실행 권한은 anon·authenticated 거짓, service_role 참이다.
  - 함수를 두 기관 모두에 불러 보니 돈다. **개인 한도가 있는 직원은 지금 0명**이라 다음 예산 알림(11-05 09:00 KST)에 개인 메일은 가지 않는다.
- 가지 Preview(`f0db3e4`, `workon-e7egqjhb1`) Ready를 먼저 확인했다. Vercel 빌드가 `next build`다. 로컬 `next build`는 이번에 돌리지 않았다.
- 그 전에 확인한 것
  - 전체 시험 2,393개 통과, tsc 0.
  - 첫 커밋 `9c2337d`만 따로 둔 임시 작업 폴더에서 tsc 0, 관련 시험 105개 통과.
- 배포 뒤 확인
  - `/apps`·`/apps/builder`·`/my/stats` 200.
  - 로그인 없는 `/api/connectors` 401, `/api/cron/budget-alerts`·`/api/cron/app-schedules` 비밀값 없이 401.
  - 운영 실행기 도장 12:35:00Z, `net._http_response` 최근 4번 모두 200.
- **확인하지 못한 것**
  - 로그인한 빌더 화면에서 처리 방식·조회어·조문 칸 고르기와 실제 조회 실행. 앱 능력 범위는 그 기관이 공식 비서에서 쓰는 공공 데이터에 달려 있다.
  - 개인 한도 메일의 실제 발송. 한도가 있는 직원이 없다.
  - 법제처 호출은 로컬에서 읽기 전용 3건만 확인했다.

## 2026-11-04: 앱 예약 실행기 멈춤 감지·단계 조건 또는(OR)

- 2026-11-04 17:00 KST쯤 배포 `dpl_HbUow4tgdQ8sS45SrEP8K4CnhL6d`(커밋 `dfb8c95`, `main` fast-forward — GitHub 연동). 사용자 선택("운영 반영"). 되돌릴 때는 직전 `dpl_4cmoK59Heat6g1FTzD1t7r2CppVW`(3deae59)로 promote한다. **마이그레이션 없음**.
- 들어간 커밋: `0fefb79`·`8cc6824`(배포·실측 기록), `42e0410` 실행기 멈춤 감지(실행기 도장 + 하루 한 번 Vercel 점검·운영 기록 critical·슈퍼관리자 메일, 관리자 화면 실행기 상태·지연), `dfb8c95` 단계·갈래 조건 `{ any }`.
- 가지 Preview(`dfb8c95`) Ready를 먼저 확인했고, 그 전에 로컬 `next build`·전체 시험(141파일 2,440개)·tsc 0.
- 배포 뒤 확인: `/apps/builder`·`/apps/schedules` 200, `/admin/app-automations` 로그인 없이 307, 로그인 없는 `GET /api/admin/app-automations` 401, `/api/cron/app-schedules`·`/api/cron/budget-alerts` 비밀값 없이 401. **운영 DB에 실행기 도장 `app_schedules_runner_heartbeat` = 2026-11-04T08:00:01Z**(배포 뒤 첫 pg_cron 호출이 찍음), `net._http_response` 최근 3번 200. 켜진 예약 0개라 첫 하루 점검(11-05 09:00 KST)은 문제 없음으로 끝나야 한다.
- **확인하지 못한 것**: 점검이 실제로 문제를 찾아 메일을 보내는 경로(운영에서 일부러 멈추지 않음 — 시험으로만), 빌더의 '또는' 고르기 화면.

## 2026-11-03(밤): 앱 예약·연동 관리자 통제(0050)·연동 재시도 중복 막기(0051)

- 2026-11-03 21:15 KST쯤 배포 `dpl_4cmoK59Heat6g1FTzD1t7r2CppVW`(커밋 `3deae59`, `main` fast-forward — GitHub 연동). 사용자 선택("운영 반영"). 되돌릴 때는 직전 `dpl_GENQ1nia9PBCFKebMwjmefj8a8Ub`(5717be2)로 promote한다 — **0050·0051은 되돌리지 않는다**(칸·표 추가, 차지 함수는 옛 4인자 호출도 받는다).
- 들어간 커밋: `815cdf4`(0049 배포 기록), `922bf2e` 관리자 통제(0050 — `/admin/app-automations`, 연동 회수·예약 멈춤·잠금 풀기, 탈퇴 때 예약 삭제·연동 회수), `3deae59` 연동 `Idempotency-Key`(0051).
- **배포 전**: 운영 DB에 0050·0051 적용(`db:migrate -- 0050`, `-- 0051`). 확인: `app_webhooks.revoked_reason`·`app_schedules.admin_paused_at` 칸과 CHECK 둘, 색인 셋, `app_webhook_calls` RLS 켜짐·anon·authenticated 권한 없음, `app_webhook_claim`은 6인자 하나뿐이고 실행 권한 `service_role`(과 소유자 `postgres`)만, 없는 토큰 해시로 키 없이·키와 함께 부르면 둘 다 `invalid`. **적용 직후 아직 옛 코드(5717be2)가 돌던 운영 주소에 모르는 토큰을 보내 401** — 옛 4인자 호출이 새 함수에서 도는 것을 확인했다. 가지 Preview(`3deae59`) Ready를 확인한 뒤 `main`에 올렸다(로컬 `next build`도 통과).
- 배포 뒤 확인: `/apps/webhooks`·`/apps/schedules` 200, `/admin/app-automations` 로그인 없이 `/login?error=unauthorized`로 307, 로그인 없는 `GET /api/admin/app-automations`·`PATCH …/webhooks/[id]`·`PATCH …/schedules/[id]` 401, `POST /api/apps/webhook` 모르는 토큰 401(키 없이·키와 함께), 꼴이 틀린 `Idempotency-Key` 400, 예약 실행기 비밀값 없이 401. 배포 뒤 pg_cron `workon-app-schedules` 12:20·12:25·12:30(UTC) succeeded·200.
- 같은 날 밤 로컬 시험 Supabase(0051까지)에서 실제 라우트 처리기로 예약·연동 만들기 → 관리자 목록 → 같은 키 다시 보내기(`Idempotent-Replayed`) → 회수 → 멈춤·잠금·풀기를 끝까지 확인했다(`APP_AUTOMATION_ADMIN.md` 검증). **확인하지 못한 것**: 브라우저 화면(이 PC 메모리 부족으로 `next dev`가 죽음), 운영에서 실제 토큰 호출.

## 2026-11-03(저녁): 앱 외부 연동(Webhook, 0049)

- 2026-11-03 17:00 KST쯤 배포 `dpl_GENQ1nia9PBCFKebMwjmefj8a8Ub`(커밋 `5717be2`, `main` fast-forward — GitHub 연동). 사용자 선택("운영 반영"). 되돌릴 때는 직전 `dpl_EWnBZD8kZWjfWsRhUCL6Y4hHTjiU`(273fa40)로 promote한다 — **0049는 되돌리지 않는다**(표·함수 추가뿐).
- **배포 전**: 운영 DB에 0049 적용 — 표(칸 21개)·RLS 켜짐·anon·authenticated 표 권한 없음, `app_webhook_claim` 실행 권한은 `service_role`만(anon·authenticated 거짓), 없는 토큰 해시로 부르면 `invalid`. 가지 Preview(`5717be2`) Ready를 먼저 확인했고, 그 전에 로컬 `next build`도 통과했다.
- 배포 뒤 확인: `/`·`/apps`·`/apps/run`·`/apps/schedules`·`/apps/webhooks` 200, 로그인 없는 `GET /api/apps/webhooks`·`DELETE /api/apps/webhooks/[id]` 401, `POST /api/apps/webhook` 토큰 없음 401·**꼴이 맞는 모르는 토큰 401**(차지 함수가 운영에서 돈다 — 실패면 500), 본문 70KB 413, 예약 실행기 비밀값 없이 401. 예약 실행기 pg_cron은 그때까지 8번 모두 200.
- **확인하지 못한 것**: 로그인 화면에서 연동 만들기·토큰 한 번 표시·회수, 실제 토큰으로 앱을 한 번 실행해 `[연동]` 대화가 생기는지(모델 비용이 들고 직원 계정이 필요 — 사용자 몫).

## 2026-11-03: 단계 갈래·긴 첨부 나눠 읽기·앱 예약 실행(0048)

- 2026-11-03 15:30 KST쯤 배포 `dpl_BHdvNEhXreRn9BvUmqN1Ah65YeHy`(커밋 `ef2bcbe`, GitHub 연동 — `main` fast-forward 푸시). 사용자 선택("운영 반영"). 되돌릴 때는 직전 `dpl_7TaVhjpA6jf8jra6UQkbLdYt8FPe`(fe6fece)로 promote한다 — **0048은 되돌리지 않는다**(표 추가뿐이라 옛 코드와도 맞는다).
- 들어간 커밋: `7734e0b` 단계 갈래, `1c032a7` 긴 첨부 나눠 읽기(마이그레이션 없음), `8e395d5` 앱 예약 실행(0048), `550d9e6`·`ef2bcbe` 빌드 수정.
- **배포 전**: 운영 DB에 0048(`app_schedules`) 적용 — 표·칸 24개·CHECK 10개·색인 3개, RLS 켜짐, anon·authenticated 권한 없음, 행 0을 운영 DB에서 확인. pg_cron에는 그때 `workon-work-worker` 하나뿐이었다.
- **첫 운영 빌드가 실패했다**(`dpl_CDYHSn4k98UzpXDq7kQjA4EmNrug` Error — 운영 주소는 직전 배포 그대로였다). `next build`의 라우트 타입 검사가 `src/app/api/apps/schedules/[id]/route.ts`의 `export const PAUSED_BY_USER`를 "is not a valid Route export field"로 거절했다. 고친 뒤 가지만 푸시한 Preview 빌드도 `src/app/apps/schedules/page.tsx`가 내보낸 도움 함수(`scheduleBadge`) 때문에 실패했다. 두 값을 `src/lib/apps/schedule-spec.ts`로 옮기고, **route·page·layout 파일이 Next.js가 받는 이름 밖의 값을 내보내지 않는지 전수 검사하는 `tests/route-exports.test.ts`** 를 더했다 — `tsc --noEmit`과 vitest는 이 규칙을 보지 않는다. 그 뒤 Preview(`ef2bcbe`) Ready를 확인하고 나서 `main`에 올렸다(앞으로도 새 라우트·화면이 든 묶음은 가지 Preview를 먼저 본다).
- 배포 뒤 확인(운영 주소가 새 배포를 가리킴): `/`·`/apps`·`/apps/schedules`·`/apps/run`·`/apps/history` 200, 로그인 없는 `GET /api/apps/schedules`·`PATCH /api/apps/schedules/[id]` 401, `/api/cron/app-schedules` 비밀값 없음·틀림 401(503이 아니므로 운영에 `CRON_SECRET`이 있다), `/api/cron/budget-alerts` 401.
- **예약 실행기 등록(같은 날 이어서)**: `CRON_SECRET`이 Vercel에만 있고 Vault·`.env.local`에 없어 pg_cron이 실을 수 없었다. 비밀값을 돌리는 대신 실행기가 업무 작업자 비밀값(`WORK_WORKER_SECRET` — Vault `work_worker_secret`, 작업자 작업이 매분 200을 받아 운영 값과 맞음을 확인)도 받게 고쳐(`273fa40`, Preview Ready 확인) `dpl_EWnBZD8kZWjfWsRhUCL6Y4hHTjiU`로 배포했다. 사용자가 Supabase SQL 편집기에서 `workon-app-schedules`(jobid 3, `*/5 * * * *`)를 걸었고, **첫 호출(2026-11-03 16:35 KST)이 `cron.job_run_details` succeeded · `net._http_response` 200 `{ checked: 0, … }`** 로 끝났다.
- **아직 확인하지 못한 것**: 로그인 화면에서 예약 걸기·목록·멈추기, 실제 예약 한 건이 차례에 실행돼 `[예약]` 대화가 생기는지.

## 2026-11-02: 사용자 탈퇴 처리·표 엔진 사람 열(옆 가지 합침)

- 2026-11-02 13:20 KST쯤 배포 `dpl_82VPrkePcwcQYgyMULyhDguAu2Yz`. 사용자 선택("운영 반영")으로 `--skip-domain` 빌드 → Ready → promote. 되돌릴 때는 직전 `dpl_8NSnzYddrnAAJGwcHehPqiofdG4T`로 promote한다 — **단 0047은 되돌리지 않는다**(칸 추가뿐이라 옛 코드와도 맞는다).
- 들어간 커밋: `f63b451`(문서), `3eea05a` 표 엔진 — `(단위: 천원)` 표의 참여자·대상자 등 사람 열에 캡션 천원을 붙이지 않음, `59e349d` 사용자 삭제를 탈퇴 처리로(행은 남기고 로그인·개인 내용만 없앰, 채팅 첨부 저장소까지 정리).
- **배포 전**: 운영 DB에 0047(`users.deleted_at`) 적용 — 칸이 생긴 것을 운영 DB에서 확인(탈퇴 계정 0명·전체 5명). 로그인이 이 칸을 select 하므로 코드보다 먼저여야 했다.
- 배포 뒤 확인(운영 주소가 새 배포를 가리킴): `/`·`/apps`·`/admin/stats` 200, 로그인 없는 `/api/super/accounts/users`·`/api/cron/budget-alerts`·`/api/admin/app-overview` 401, `/api/users` 403(이 라우트는 전부터 권한 검사 문구를 먼저 낸다), 없는 계정의 로그인 시도가 500이 아니라 거절로 끝남.
- **확인하지 못한 것**: 실제 계정 로그인(비밀번호를 쓰지 않음 — 사용자가 한 번 로그인해 보면 `deleted_at` select가 운영에서 도는 것이 확정됨), 슈퍼관리자 화면에서 '계정 삭제'를 실제로 눌러 행이 남고 저장소가 비는지.

## 이전: 조건 확장·예산 알림·관리자 앱 실행 현황·현행화 N1·N2

- 2026-11-02 07:40 KST 배포 `dpl_8NSnzYddrnAAJGwcHehPqiofdG4T`. 사용자 선택("운영 반영")으로 `--skip-domain` 빌드 → Ready → promote. 되돌릴 때는 직전 배포 `dpl_6XBqcsTTXeNDsh5LCfTLtYYouCY2`로 promote한다.
- 들어간 커밋(10-31 배포 뒤 쌓인 것): `2df4e75`·`6707326` 앱 결과 HWPX 내보내기의 마크다운 표 → 실제 한글 표·열 정렬, `784cb02` 단계 조건 AND 3개·입력 종류별 비교, `559a433` 기관·부서 예산 알림 메일, `b936502` 관리자 앱 실행 현황(`/admin/stats`), `9604b88` 현행화 N1·N2.
- **배포 전**: 운영 DB에 0045(`budget_alerts`)·0046(`app_run_states`) 적용 — 표·유일 키·함수·`service_role` 실행 권한을 운영 DB에서 직접 확인했다. Vercel 운영 환경 변수 `CRON_SECRET`(새 무작위 값)·`RESEND_API_KEY`·`MAIL_FROM`(`.env.local` 값)을 넣었다.
  - 첫 빌드는 `CRON_SECRET` 값 끝의 줄바꿈 때문에 실패했다(`console.log … | vercel env add`가 줄바꿈을 그대로 넣음 — Vercel은 헤더 값의 앞뒤 공백을 거절). 셋을 지우고 `printf '%s'`로 다시 넣은 뒤 빌드했다. **파이프로 넣을 때는 줄바꿈을 떼야 한다.**
  - 그 전까지 운영에는 `CRON_SECRET`이 없어 기존 예약 작업 `/api/cron/noda-events`도 매일 503이었다 — 이번부터 401/200으로 돈다.
- 배포 뒤 확인(운영 주소 `workon-ai.vercel.app`이 새 배포를 가리킴): `/`·`/apps`·`/admin/stats` 200, 로그인 없는 `GET /api/cron/budget-alerts`·`/api/cron/noda-events`·`/api/admin/app-overview`와 `POST /api/chat` 401(예약 작업 둘이 503이 아니라 401 — 비밀값이 읽힌다).
- **확인하지 못한 것**: 예약 작업을 실제로 돌려 `budget_alerts` 행이 생기는지(비밀값을 채팅·파일로 꺼내지 않아 직접 부르지 못함 — Vercel 대시보드 Cron Jobs에서 `/api/cron/budget-alerts` Run → 200 확인은 사용자 몫, 매일 09:00 KST 자동 실행), Resend 실제 발송(`MAIL_FROM` 도메인 인증 여부), 로그인 브라우저에서 `/admin/stats` 실행 현황 표·대조 보기의 '이 글로 확인'/'작년 글 그대로 두기' 단추·조건 3개 저장.

## 이전: 결과 내보내기·업무 사용 기록·재개 조건 수정

- 2026-10-31 20:12 KST 배포 `dpl_6XBqcsTTXeNDsh5LCfTLtYYouCY2`. 사용자 요청("배포해줘")으로 `--skip-domain` 빌드 → Ready 확인 → promote. 되돌릴 때는 이전 배포 `dpl_B6mjHofZCHENbH8VtEU7zs5Ni2Gy`로 promote한다.
- 배포 전 확인: 타입 검사 오류 0, 전체 Vitest 116개 파일 2,144개 통과(시험 DB가 필요한 8개 파일 건너뜀 — 앞서 시험 DB로 124개 파일 2,212개 통과), 원격 컴파일·타입 검사·페이지 생성 통과.
- 배포 뒤 확인: `/`·`/apps`·`/apps/builder`·`/apps/run`·`/apps/history` 200, 로그인 없는 `POST /api/chat`·`/api/apps/export`·`/api/work/worker` 401. 운영 화면 코드에 앱 복사 화면과 재개 안내 문구가 들어간 것을 확인했다.
- 들어간 것:
  - 앱 결과 HWPX 내보내기에서 마크다운 기호를 빼고 글·숫자는 그대로 둔다(`src/lib/apps/markdown-text.ts`). 한글 2018 열기·다시 저장 확인.
  - 업무 모델 호출이 응답 형식 오류로 끝나도 쓴 토큰을 `usage_logs`에 `failed: true`로 한 번 남긴다(`runs/shared.ts` `callModel`).
  - 파일 첨부가 켜진 입력형 앱도 그 실행에 파일이 없었으면 멈춘 실행을 이어서 할 수 있다(`apps/resume.ts` `isInputOnlyRun`).
  - 지난 배포 뒤 작업 트리에 있던 **앱 복사해 만들기**(`/apps/builder?copy=`, `src/lib/apps/copy.ts`)가 함께 나갔다. 작업 트리 전체를 배포하는 방식이라 떼어 낼 수 없었다.
- DB 마이그레이션 없음. 로그인 브라우저에서 세 수정과 앱 복사를 눌러 보는 확인은 하지 않았다. 코드는 같은 날 `feat/s6-1-currentize`에 다섯 커밋으로 넣었다(원격 미반영).

## 최신: 입력형 앱 파일 입력

- 2026-10-31 배포 `dpl_B6mjHofZCHENbH8VtEU7zs5Ni2Gy`. 기존 회귀 86개 파일 1,704개 통과 후 추출 실패 정리 테스트를 보강해 해당 파일 7개를 다시 통과했다. 타입 검사·원격 운영 빌드도 통과했다.
- 기존 주소가 새 Ready 배포를 가리킴을 확인했다. `/apps/builder`·`/apps/run` 200, 비로그인 `/api/chat` POST 401.
- [파일 입력 범위와 검증](APP_FILE_INPUTS.md). 최대 3개·10MB/개·직렬화된 추출 자료 합계 20,000자. 별도 DB 마이그레이션 없음. 로그인 브라우저 파일 업로드부터 결과까지 클릭 검증은 미완료.

## 최신: 입력형 앱 실행·대화 기록

- 2026-10-31 배포 dpl_8eRu8dysKjK1TBAAajocPcCEFKwW. 회귀/보강 기록 테스트·원격 빌드·타입 검사 통과 후 promote.
- 기존 주소의 새 Ready 배포 연결, /apps/history 200 및 비로그인 /api/apps/history GET 401 확인.
- [기록 범위·권한·검증](APP_HISTORY.md). 현재 접근 가능한 입력형 앱의 내 대화 요약이며, 실시간 실행 상태나 고정 업무 작업함을 대체하지 않는다.

## 최신: 중단된 텍스트 앱 수동 재개

- 2026-10-31 배포 dpl_CtxSL9CDi618D33oCitkaqieVQ7A. 회귀 1,680개·실제 모델 재개 시험·타입 검사/빌드 통과 후 promote.
- 기존 주소의 새 Ready 배포 연결, 실행/빌더 200 및 비로그인 /api/chat 재개 POST 401 확인.
- [지원 조건·검증과 한계](APP_MANUAL_RESUME.md). 순수 텍스트 앱의 저장된 실패 기록 대상이며, 새 DB 마이그레이션이나 자동 백그라운드 복구는 없다.

## 최신: 선택값에 따른 단계 실행

- 2026-10-31 배포 dpl_6LwUt6uieWqeaxgrbYtUscUt9Bmj. 회귀 1,667개·빌드/타입 검사 통과 후 promote.
- 기존 주소의 새 Ready 배포 연결, 빌더/실행 화면 200 및 비로그인 내보내기 POST 401 확인.
- [조건 실행 범위·실제 모델 양쪽 경로 시험](CONDITIONAL_APP_STEPS.md). DB 조건 정의 버전 시험은 전부 롤백했고 새 마이그레이션은 없다.

## 최신: 앱 결과 HWPX 내보내기

- 배포 dpl_2uFKtKyFSyqDEBfXFKP9JSxYah8F, 원격 운영 빌드/타입 검사 및 회귀 1,659개 통과 후 promote.
- 기존 주소의 새 Ready 배포 연결 확인. /apps/run 200, 비로그인 /api/apps/export POST 401.
- 시험 DB 0044 적용. 가상 대화/파일의 실제 저장·소유권 조회·서명 다운로드·SHA-256·중복 차단·정리 확인.
- [기능/권한 계약과 검증 한계](APP_RESULT_EXPORT.md). 로그인 화면 버튼 클릭 및 한글의 페이지 배치 확인은 별도다.

## 최신: 단계형 텍스트 앱

- 배포 dpl_4qTajLtsp9mtYvgreYVCcc8fQQh8, 원격 운영 빌드/타입 검사·회귀 1,647개 통과 후 promote.
- 기존 주소가 새 Ready 배포로 해석됨을 확인. /apps/builder·/apps/run 200, 비로그인 /api/chat POST 401.
- 최대 3개 순차 단계, 중간 결과/실패 상태/사용량 보존, 정책 재검사 추가. 단계 없는 기존 앱 호환 유지.
- [기능 범위·실제 모델 시험](STAGED_APPS.md). 별도 DB 마이그레이션 없음. 로그인 브라우저 전체 실행 확인은 미완료.

## 최신: 입력형 앱 빌더

- 배포: dpl_2NpUXbv6QfVJtTFqKxSBqrLyd3xE. 운영 환경변수로 --skip-domain 빌드 후 Ready 확인과 회귀 검증을 마치고 promote했다.
- 기존 운영 주소가 새 배포로 해석됨을 inspect로 확인. /apps·/apps/builder·/apps/run HTTP 200, 비로그인 /api/chat POST 401.
- 원격 빌드/타입 검사, 기존 기능 81개 파일 1,639개 회귀, 실제 DB 버전 저장/충돌/복원 및 가상 입력의 실제 모델 응답 확인.
- 0043 적용. 시험용 비서/판은 ROLLBACK. 기존 비서는 app_definition NULL 유지.
- 범위 및 로그인 브라우저 검증의 한계: [입력형 앱 빌더 1차](FORM_APP_BUILDER.md).

## 최신: 앱 즐겨찾기·업무 분야 탐색

- 배포 ID: dpl_Ey8DJg31A3Pe3pZHH6WcoWYtWEea
- 기존 운영 주소 연결 및 Production / Ready 확인.
- /apps 200, /api/apps/favorites GET/POST 비로그인 요청 401.
- 연결 시험 DB 0042 적용 및 롤백 시험 완료. 관련 테스트 44개·타입 검사·원격 빌드 통과.
- 구현과 남은 기능: [현재 차이](CURRENT_GAPS_AND_NEXT.md).
- 로그인 후 별 클릭·새로고침의 브라우저 검증은 미완료.

## 최신 디자인 반영

사용자의 색상 수정 및 다음 작업 요청에 따라 보라색을 청록색(#087f8c)으로 바꾸고 앞서 준비한 업무 공간 디자인을 운영에 반영했다.

- 배포 ID: dpl_7nofXo5kyGGyJFyC3VrNQPh3QEbt
- 기존 운영 주소 alias 및 Production / Ready 확인.
- 홈 추천 앱·앱 목록·아이콘 메뉴·공통 카드·모바일 헤더 개선 포함.
- 로컬 타입 검사와 관련 테스트 38개 통과, 원격 빌드 완료.
- 운영 첫 화면 HTTP 200 및 연결된 CSS 2개 확인. 새 청록색 토큰과 hero 스타일 포함, 이전 보라색 토큰 미포함 확인.
- 로그인 후 브라우저 화면 검증은 미완료. HTTP/CSS 확인을 화면 검증으로 간주하지 않는다.

## 이전 배포

2026-10-30 사용자가 기존 주소에 바로 반영하도록 요청하여 운영 배포했다.

- 주소: https://workon-ai.vercel.app
- 배포 ID: dpl_Hr23xVcDgr972WzWYQpL29qPmsei
- Vercel inspect에서 Production / Ready 및 기존 주소의 alias 연결 확인.
- 운영 NEXT_PUBLIC_WORKSPACE_HOME을 정확한 apps 값으로 등록하고 빌드했다.
- 운영 NODA_API_KEY는 기존 등록 상태를 유지했다. NODA_API_URL 미설정 시 코드의 https://api.readlayer.kr 기본값을 사용한다.
- 원격 컴파일·타입 검사·페이지 생성·배포 완료.

기관 소속 로그인 사용자에게 문서 업무 바로가기와 업무 앱 목록을 첫 화면으로 제공한다. 기관 미소속 사용자의 기존 안내 흐름과 업무 실행 권한 검사는 유지한다. 로그인 후 실제 업무 실행에 대한 브라우저 검증은 아직 완료하지 않았다.

PREVIEW_DEPLOYMENT.md의 운영 미승격 설명은 이전 배포 당시의 기록이다. 이번 배포에서 운영 반영을 완료했다.
