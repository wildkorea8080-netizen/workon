-- 국내 클라우드 이전 — 새 DB에 예약 작업 걸기 (docs/CLOUD_MIGRATION_GUIDE.md 8단계)
--
-- 실행(새 서버에서, 비밀값은 화면·기록에 남지 않게 환경 변수로):
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -v app_url="https://app.도메인" \
--        -v worker_secret="$WORK_WORKER_SECRET" -v cron_secret="$CRON_SECRET" -f deploy/self-host/cron.sql
--
-- 여러 번 돌려도 된다 — 같은 이름의 작업·비밀값은 지우고 다시 건다. 주소를 바꾸면 다시 돌린다.
-- 앱 쪽 자격: /api/work/worker·/api/cron/app-schedules는 WORK_WORKER_SECRET(또는 CRON_SECRET),
--            /api/cron/noda-events·/api/cron/budget-alerts는 CRON_SECRET만 받는다(GET).

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- 1) Vault 비밀값 — 옛 DB의 암호문은 새 서버의 열쇠로 풀리지 않으므로 다시 넣는다
delete from vault.secrets where name in ('work_worker_secret', 'cron_secret');
select vault.create_secret(:'worker_secret', 'work_worker_secret');
select vault.create_secret(:'cron_secret', 'cron_secret');

-- 2) 예전 작업 지우기(이름으로)
select cron.unschedule(jobname) from cron.job
 where jobname in ('workon-work-worker', 'workon-app-schedules', 'workon-noda-events', 'workon-budget-alerts');

-- 3) 작업 넷 — pg_cron 시각은 UTC. 주소는 format(%L)로 작업 글에 박는다.
-- 업무 작업자: 1분마다
select cron.schedule('workon-work-worker', '* * * * *', format($job$
  select net.http_post(url := %L,
    headers := jsonb_build_object('Authorization', 'Bearer ' ||
      (select decrypted_secret from vault.decrypted_secrets where name = 'work_worker_secret')),
    timeout_milliseconds := 290000);
$job$, :'app_url' || '/api/work/worker'));

-- 앱 예약·일괄 실행·결과 보내기 실행기: 5분마다
select cron.schedule('workon-app-schedules', '*/5 * * * *', format($job$
  select net.http_post(url := %L,
    headers := jsonb_build_object('Authorization', 'Bearer ' ||
      (select decrypted_secret from vault.decrypted_secrets where name = 'work_worker_secret')),
    timeout_milliseconds := 290000);
$job$, :'app_url' || '/api/cron/app-schedules'));

-- 놓친 NODA 웹훅 다시 받기: 매일 03:00 KST (= 18:00 UTC) — 예전 Vercel Cron
select cron.schedule('workon-noda-events', '0 18 * * *', format($job$
  select net.http_get(url := %L,
    headers := jsonb_build_object('Authorization', 'Bearer ' ||
      (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')),
    timeout_milliseconds := 60000);
$job$, :'app_url' || '/api/cron/noda-events'));

-- 예산 알림 메일: 매일 09:00 KST (= 00:00 UTC) — 예전 Vercel Cron
select cron.schedule('workon-budget-alerts', '0 0 * * *', format($job$
  select net.http_get(url := %L,
    headers := jsonb_build_object('Authorization', 'Bearer ' ||
      (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')),
    timeout_milliseconds := 60000);
$job$, :'app_url' || '/api/cron/budget-alerts'));

-- 4) 확인 — 몇 분 뒤에:
--   select jobname, schedule, active from cron.job order by jobname;
--   select status, start_time from cron.job_run_details order by start_time desc limit 10;
--   select status_code, created from net._http_response order by created desc limit 10;   -- 200이어야 한다
