# 국내 클라우드 이전 안내서 — iwinv 서버 한 대에 앱 + Supabase 자체 설치

**작성**: 2026-12-11 · **대상**: 운영자(사용자) · **상태**: 준비물만 있음 — 아직 아무것도 옮기지 않음

**정한 것(사용자 2026-12-11)**: 클라우드는 **iwinv**, 서버는 **한 대**, DB는 **Supabase를 그 서버에 직접 설치**한다.

지금 WORKON은 Vercel(화면·API)과 Supabase(DB·로그인·파일)에서 돈다. 이 문서는 둘을 iwinv 서버 한 대로 옮기는 순서다.

> **왜 Supabase를 직접 설치하나** — 앱이 Supabase 방식으로 DB를 읽고 쓰는 곳이 약 900곳, 파일 저장 141곳, 로그인 17곳이다.
> PostgreSQL만 두면 이것을 모두 다시 짜야 한다. Supabase(안에 PostgreSQL이 들어 있다)를 그대로 설치하면 **코드는 그대로이고 주소·키만 바뀐다.**

### 준비물 (저장소에 있음)

| 파일 | 쓰는 단계 |
|---|---|
| `deploy/self-host/workon.env.example` — 앱 환경 변수 틀(새로·그대로·선택 표시) | 6 |
| `deploy/self-host/workon.service` — 앱 서비스(systemd) | 6 |
| `deploy/self-host/update.sh` — 새 버전 올리기·되돌리기 | 6, 12 |
| `deploy/self-host/nginx-workon.conf` — HTTPS·답변 흐름·보안 머리글(vercel.json에서 옮김) | 6 |
| `deploy/self-host/cron.sql` — 예약 작업 넷(Vercel Cron 둘 + pg_cron 둘) | 8 |
| `npm run storage:copy` — 파일 복사·맞대기(`scripts/storage-copy.mjs`) | 5 |

---

## 0. 먼저 정할 것 (사용자 몫)

- **도메인** — 예: `workon.kr` → 화면 `app.workon.kr`, Supabase API `api.workon.kr`. 지금 주소(`workon-ai.vercel.app`)는 가져갈 수 없다.
  같은 도메인으로 메일 보내는 주소를 인증하면(Resend) 지금 막힌 운영 메일도 살아난다.
- **이전 날짜** — 평일 저녁, 점검 모드로 2시간쯤(지금 데이터는 작다: 2026-12-11 실측 DB 112MB · 파일 16개 9.4MB).
- **비밀값 원본 확보** — Vercel의 `ENCRYPTION_KEY`·`NEXTAUTH_SECRET`·`SUPER_JWT_SECRET`·`CRON_SECRET`·`WORK_WORKER_SECRET` 등 **지금 값**.
  `vercel env pull`은 Sensitive 값을 **빈 값으로** 준다 — 처음 넣을 때 따로 적어 둔 원본이 있어야 한다.
  특히 `ENCRYPTION_KEY`를 못 찾으면 저장된 API 키·결과 보낼 곳 비밀값·기관 SSO 비밀값을 새로 다시 입력해야 한다.
- **공공기관 인증** — 공공기관이 CSAP를 요구하면 iwinv(스마일서브)의 인증 범위·등급을 **KISA 공식 목록**에서 확인한다.

---

## 1. 서버 만들기 (iwinv 콘솔)

| | 최소 | 권장(기관이 늘면) |
|---|---|---|
| CPU | 4 vCPU | 4 vCPU |
| 메모리 | **8GB** + 스왑 4GB | 16GB |
| 디스크 | SSD 80GB | SSD 160GB |
| 운영체제 | Ubuntu 24.04 LTS | 같음 |
| 공인 IP | 고정 1개 | 같음 |

- 4GB로는 안 된다: Supabase 핵심 부품 1.5~2GB + 앱 0.5~1GB에, 새 버전 빌드가 순간 3~4GB를 더 쓴다.
- **서버의 공인 IP가 그대로 나가는 IP**다 — 적어 둔다(9단계 국가법령정보 등록).
- 방화벽(iwinv 콘솔과 서버 `ufw` 둘 다): 80·443만 전체 허용, 22(SSH)는 사무실 IP만. **5432·8000·3000은 열지 않는다.**
- iwinv의 자동 백업(스냅숏)을 켠다.

첫 설정(서버에서):
```bash
sudo timedatectl set-timezone Asia/Seoul
sudo apt update && sudo apt -y upgrade && sudo apt -y install unattended-upgrades nginx certbot python3-certbot-nginx git ufw postgresql-client
sudo fallocate -l 4G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
sudo ufw allow 80 && sudo ufw allow 443 && sudo ufw allow from <사무실IP> to any port 22 && sudo ufw enable
# Docker(공식 저장소) · Node.js 20 LTS(NodeSource) 설치
sudo adduser --system --group --home /srv/workon workon
```

---

## 2. 도메인 연결

DNS에 `app.도메인`·`api.도메인` A 레코드 → 서버 공인 IP. **전환 날 전에는** 아직 사용자가 쓰지 않으므로 미리 걸어 두고 연습한다.
전환 하루 전 TTL을 300초로 낮춘다.

---

## 3. Supabase 설치 (같은 서버, Docker)

```bash
sudo mkdir -p /opt/supabase && sudo chown $USER /opt/supabase && cd /opt/supabase
git clone --depth 1 https://github.com/supabase/supabase src
cp -r src/docker/. . && cp .env.example .env
```

`.env`에서 **반드시 새 값**(기본값이면 누구나 들어온다):
- `POSTGRES_PASSWORD`, `JWT_SECRET`(40자 이상), `ANON_KEY`·`SERVICE_ROLE_KEY`(그 JWT_SECRET으로 서명 — Supabase 자체 설치 문서의 키 만들기),
  `DASHBOARD_USERNAME`·`DASHBOARD_PASSWORD`
- `API_EXTERNAL_URL`·`SUPABASE_PUBLIC_URL` = `https://api.도메인`, `SITE_URL` = `https://app.도메인`
- **로그인 메일(SMTP)**: 도메인 가입은 Supabase가 확인 메일을 보낸다 → `SMTP_HOST=smtp.resend.com`·`SMTP_USER=resend`·`SMTP_PASS=<RESEND_API_KEY>`·
  `SMTP_ADMIN_EMAIL=<인증한 도메인 주소>`
- 파일: 서버 디스크에 둔다(기본). 업로드 상한 `FILE_SIZE_LIMIT`은 **52428800(50MB) 이상** — 작년 파일(현행화)이 50MB까지다.
- 포트는 서버 안에서만: Kong(8000)·Postgres(5432)가 `127.0.0.1`에만 묶이게 `docker-compose.yml`의 `ports`를 `127.0.0.1:8000:8000`처럼 고친다.

**메모리 아끼기 — 앱이 쓰지 않는 부품**: Realtime, Edge Functions(functions), imgproxy, Analytics(Logflare)·Vector.
Supabase 버전에 따라 다른 부품이 Analytics에 기대게(`depends_on`) 묶여 있으니, 끄기 전에 그 버전의 compose 파일에서 `depends_on`을 확인하고
함께 고친다. 8GB에서 빠듯하면 먼저 Realtime·functions·imgproxy만 끄고 메모리를 본다(`docker stats`).

```bash
docker compose up -d && docker compose ps     # 모두 healthy
docker compose exec db psql -U postgres -c "select extname from pg_extension where extname in ('vector','pg_cron','pg_net','pgcrypto','supabase_vault')"
```
다섯이 다 있어야 한다(없는 것은 `create extension`). Studio(관리 화면)는 nginx로 열지 않는다 — `ssh -L 8000:127.0.0.1:8000 서버`로 본다.

---

## 4. DB 옮기기 (연습 한 번, 전환 날 한 번)

새 DB 포트는 바깥에 열지 않았으므로, 이 PC에서 할 때는 SSH 터널을 먼저 연다:
`ssh -N -L 15432:127.0.0.1:5432 <서버>` → `NEW_DB_URL=postgresql://postgres.<POOLER_TENANT_ID>:<POSTGRES_PASSWORD>@127.0.0.1:15432/postgres`
(자체 설치의 5432는 풀러(Supavisor)라 사용자 이름이 `postgres.<Supabase .env의 POOLER_TENANT_ID>` 꼴이다 — 그 버전 문서로 확인).

1. 지금 운영 Supabase의 DB 주소(`OLD_DB_URL`)에서 셋을 뽑는다(Supabase CLI — 공식 '프로젝트 옮기기' 방식):
   ```bash
   supabase db dump --db-url "$OLD_DB_URL" -f roles.sql --role-only
   supabase db dump --db-url "$OLD_DB_URL" -f schema.sql
   supabase db dump --db-url "$OLD_DB_URL" -f data.sql --use-copy --data-only
   ```
   로그인 계정(`auth.users`)의 비밀번호 해시도 들어 있어 **직원이 비밀번호를 다시 정하지 않는다.**
2. 새 DB에 넣는다:
   ```bash
   psql "$NEW_DB_URL" --single-transaction -v ON_ERROR_STOP=1 \
     -f roles.sql -f schema.sql -c 'SET session_replication_role = replica' -f data.sql
   ```
3. 맞대기:
   - 행 수: `users`·`organizations`·`conversations`·`messages`·`documents`·`usage_logs`·`auth.users`·`storage.objects`가 옛 DB와 같은지.
   - 스키마: 이 PC에서 `npm run work:testdb -- reset` 뒤 `DATABASE_URL`을 새 DB로 두고 `npm run db:drift` → 어긋남 없음.
   - `npm run db:check` · `npm run isolation:check`.
4. 예약 작업·Vault 비밀값은 옮겨지지 않는다(옛 암호문은 새 서버에서 안 풀림) → 8단계 `cron.sql`이 다시 만든다.

> 덤프 파일에는 직원 정보·비밀번호 해시가 들어 있다. 끝나면 지운다.

---

## 5. 파일 옮기기 — `npm run storage:copy`

앱의 파일(문서 원본·첨부·만든 파일·자료함·업무 결과·로고)은 모두 버킷 `documents` 하나에 있다.
DB를 옮기면 파일 **목록**은 옮겨지지만 **내용(바이트)** 은 따로 복사해야 한다.

이 PC에서 `이전.migrate.env`(커밋 금지 — `.gitignore`에 `*.migrate.env`)에 넷을 적는다:
```
SOURCE_SUPABASE_URL=<지금 운영 Supabase 주소>
SOURCE_SERVICE_ROLE_KEY=<지금 운영 서비스 키>
TARGET_SUPABASE_URL=https://api.도메인
TARGET_SERVICE_ROLE_KEY=<새 SERVICE_ROLE_KEY>
```
```bash
npm run storage:copy -- --env 이전.migrate.env                 # 보기만: 파일 수·크기·복사할 것
npm run storage:copy -- --env 이전.migrate.env --yes           # 복사(이어 하기 — 이미 한 것은 건너뜀)
npm run storage:copy -- --env 이전.migrate.env --verify        # 새 쪽에서 실제로 내려받아 크기·SHA-256 맞대기
# 전환 날: 연습 이후 바뀐 것만
npm run storage:copy -- --env 이전.migrate.env --yes --since 2026-12-20T18:00:00+09:00
```
- 새 쪽에 버킷이 없으면 옛 쪽 설정(비공개·상한·허용 형식)으로 만든다. 옛 쪽에는 쓰지 않는다. 옛·새 주소가 같으면 멈춘다.
- 2026-12-11에 운영을 읽기만 해 '보기만'을 돌려 16개·9.4MB를 셌다(복사는 아직 안 함).

---

## 6. 앱 올리기

```bash
# 저장소·버전 자리
sudo -u workon git clone <저장소 주소> /srv/workon/repo     # 읽기 전용 배포 키로
# 환경 변수 — 틀을 복사해 값 채우기(권한 640, 그룹 workon)
sudo mkdir -p /etc/workon
sudo install -m 640 -g workon /srv/workon/repo/deploy/self-host/workon.env.example /etc/workon/env
sudo nano /etc/workon/env
# 서비스
sudo cp /srv/workon/repo/deploy/self-host/workon.service /etc/systemd/system/
echo 'workon ALL=NOPASSWD: /usr/bin/systemctl restart workon' | sudo tee /etc/sudoers.d/workon
sudo systemctl daemon-reload && sudo systemctl enable workon
# 첫 빌드·실행(버전마다 따로 빌드하고 /srv/workon/current 링크를 바꾼다)
sudo -u workon bash /srv/workon/repo/deploy/self-host/update.sh
# nginx·인증서
sudo cp /srv/workon/repo/deploy/self-host/nginx-workon.conf /etc/nginx/sites-available/workon
sudo sed -i 's/example\.kr/<도메인>/g' /etc/nginx/sites-available/workon
sudo ln -s /etc/nginx/sites-available/workon /etc/nginx/sites-enabled/ && sudo rm -f /etc/nginx/sites-enabled/default
sudo certbot --nginx -d app.<도메인> -d api.<도메인>
sudo nginx -t && sudo systemctl reload nginx
```
환경 변수에서 **새로** 정하는 것은 주소(`NEXTAUTH_URL`·`NEXT_PUBLIC_APP_URL`·`NEXT_PUBLIC_SUPABASE_URL`)와 3단계의 Supabase 키, 그 밖은 **지금 값 그대로**(틀의 표시를 따른다).
`NEXT_PUBLIC_` 값은 빌드 때 박히므로 값을 바꾸면 `update.sh`로 다시 빌드한다.

확인: `https://app.도메인/login` 200 · 로그인 없이 `POST /api/chat` 401 · `https://api.도메인/` 404(Studio 안 열림) · `https://api.도메인/auth/v1/health` 응답.

---

## 7. 메일 도메인

Resend에서 우리 도메인을 인증(DNS 레코드) → `/etc/workon/env`의 `MAIL_FROM`과 Supabase `.env`의 `SMTP_ADMIN_EMAIL`을 그 도메인 주소로.

---

## 8. 예약 작업 — `deploy/self-host/cron.sql`

```bash
set -a; . /etc/workon/env; set +a
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -v app_url="https://app.<도메인>" \
  -v worker_secret="$WORK_WORKER_SECRET" -v cron_secret="$CRON_SECRET" -f /srv/workon/current/deploy/self-host/cron.sql
```
작업 넷: 업무 작업자(1분)·앱 예약 실행기(5분)·놓친 NODA 웹훅(매일 03:00)·예산 알림(매일 09:00). 여러 번 돌려도 된다.
몇 분 뒤 `select status_code from net._http_response order by created desc limit 10;`가 200인지 본다.
**전환 직후 옛 Supabase의 pg_cron 작업은 끈다**(`select cron.unschedule('workon-work-worker'); select cron.unschedule('workon-app-schedules');`) — 안 끄면 옛 쪽도 실행기를 부른다.
Vercel 쪽 예약 작업은 Vercel 프로젝트를 넘기기 화면만 남길 때(11단계) 함께 멈춘다.

---

## 9. 바깥 연결 다시 걸기

| 연결 | 할 일 | 누가 |
|---|---|---|
| **국가법령정보(law.go.kr)** | 서버 공인 IP를 OPEN API 신청 정보에 등록 → 운영에서 법령 조회가 처음으로 열린다 | 사용자 |
| NODA 웹훅 | `npm run noda:webhook -- register https://app.<도메인>/api/noda/webhook` → 한 번 나오는 비밀값을 `NODA_WEBHOOK_SECRET`에 → `update.sh`(또는 서비스 재시작) → 옛 웹훅 `delete` → `ping` OK | 사용자 |
| 기관 SSO | SSO를 켠 기관은 계정 서비스에 새 콜백 `https://app.<도메인>/api/sso/callback`(과 back-channel 로그아웃 주소)을 등록 | 각 기관(미리 안내) |
| 시민 상담 홈페이지 붙이기 | 기관 홈페이지의 `/ask/embed.js` 주소를 새 도메인으로 | 각 기관 |
| 기관 API·연동 | 외부 시스템이 부르는 주소(`/api/v1/*`, `/api/apps/webhook`)를 새 도메인으로 | 각 기관 |
| 앱 결과 보낼 곳 | 받는 쪽이 IP를 허용 목록으로 막으면 새 서버 IP를 알림 | 각 기관 |

---

## 10. 연습 이전 (전환 날 전에 한 번)

운영을 멈추지 않고 4·5단계를 한 번 돌려, 새 서버에서 슈퍼관리자·시험 계정으로 로그인·대화·문서 올리기·업무 작업 초안을 해 본다.
걸린 시간을 재 전환 날 점검 시간을 정한다. 연습 데이터는 전환 날 다시 덮인다.

**접속 IP 확인**: 관리자 '기관 정보'의 '현재 접속 IP'가 내 실제 공인 IP인지 본다(`127.0.0.1`이나 서버 IP·빈 값이면 nginx 머리글 설정이 빠진 것 —
기관 접속 허용 IP·로그인 IP 잠금·기관 API IP 제한·시민 상담 횟수가 모두 이 값으로 돈다). nginx 설정은 브라우저가 보낸 `X-Forwarded-For`·`X-Real-IP`·`X-Vercel-Forwarded-For`를
덮어쓰거나 지운다 — 앞에 다른 프록시·로드밸런서를 두게 되면 그쪽이 실제 주소를 넘기도록 `real_ip_header`·`set_real_ip_from`을 따로 맞춘다.

---

## 11. 전환 날 순서

1. 하루 전: 슈퍼관리자 공지로 점검 시간 알림, SSO·홈페이지 붙이기 기관에 새 주소 안내, DNS TTL 300초.
2. **점검 모드 켜기**(슈퍼관리자 설정 — 옛 쪽).
3. 옛 Supabase pg_cron 작업 끄기(8단계).
4. DB 마지막 덤프·복원(4단계, 새 DB는 비우고 다시) → 행 수 맞대기.
5. 파일 바뀐 것만 복사(5단계 `--since`) → `--verify`.
6. 새 DB에 `cron.sql`(8단계). 새 DB의 점검 모드도 켜져 있으니(옛 값이 옮겨짐) 확인 뒤 끈다.
7. 확인(새 주소로):
   - 슈퍼관리자 로그인 → 대시보드 숫자가 옛 것과 같은지
   - 시험 계정 로그인 → 대화 한 번(답이 흘러나오는지) → 문서 하나 올려 '읽음'까지(NODA 웹훅) → 지난 문서 원본 열기(옮긴 파일)
   - 업무 작업 초안 → 한글 파일 내려받기
   - `net._http_response`에 200, 법령 조회 앱 한 번(IP 등록 뒤)
8. **새 쪽 점검 모드 끄기.**
9. Vercel 프로젝트는 지우지 말고, 옛 주소로 오는 요청을 새 도메인으로 넘기게(301) 바꾼다 — 이미 보낸 초대·재설정·공유 링크와 북마크가 산다. 몇 달 둔다.
10. 옛 Supabase는 **한 달 이상** 지우지 않는다(되돌릴 길).

**되돌리기**: 7번에서 막히면 사용자를 옛 주소로 계속 쓰게 두고(옛 쪽 점검 모드만 끔), 옛 pg_cron을 다시 건다. 점검 중이라 새 쪽에 쓰인 것은 없다.

---

## 12. 옮긴 뒤 운영

| 일 | 방법 |
|---|---|
| 배포 | 지금(가지 → Preview → `main` → Vercel)과 달라진다: 마이그레이션이 있으면 먼저 적용(`npm run db:migrate`, `DATABASE_URL`=새 DB) → `sudo -u workon bash /srv/workon/repo/deploy/self-host/update.sh` |
| 되돌리기 | `update.sh --rollback`(앞 버전으로 링크만 바꿈, 빌드 없음) |
| DB 백업 | 매일 밤 `pg_dump`를 **서버 밖**(다른 저장소·이 PC)으로 30일 보관 + iwinv 스냅숏. **복원 연습을 분기마다** |
| 파일 백업 | Supabase 파일 폴더(`/opt/supabase/volumes/storage`)도 매일 서버 밖으로 |
| 감시 | 외부에서 `https://app.<도메인>/login` 5분마다 점검(무료 감시 서비스로 충분), 디스크 80% 경보, 슈퍼관리자 대시보드 critical 띠(이미 있음) |
| 업데이트 | Ubuntu 자동 보안 업데이트, Supabase 이미지는 분기마다(연습 뒤) |
| 서버 한 대의 약점 | 서버가 멈추면 전부 멈춘다 — 백업을 서버 밖에 두는 것이 가장 중요하다 |

---

## 이 문서가 모르는 것

- iwinv의 상품 이름·요금, 콘솔 메뉴 이름 — iwinv 사이트에서 위 사양으로 고른다.
- Supabase 자체 설치의 그 시점 환경 변수·부품 이름 — 3단계는 설치할 때 Supabase 공식 자체 설치 문서와 맞댄다.
- `deploy/self-host/`의 nginx·systemd·update.sh는 **실제 서버에서 돌려 보지 않았다**(이 PC는 Windows). `cron.sql`은 이 PC의 시험 Postgres에서
  pg_cron·Vault 대신 흉내 함수로 두 번 돌려 작업 넷·비밀값 둘이 만들어지는 것만 확인했다.
