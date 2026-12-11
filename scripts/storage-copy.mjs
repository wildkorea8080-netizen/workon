/**
 * 저장소 파일 복사 — 옛 Supabase → 새 Supabase(자체 설치) (2026-12-11, 국내 클라우드 이전 `docs/CLOUD_MIGRATION_GUIDE.md` 5단계).
 *
 *   npm run storage:copy -- --env 이전.env                     -- 보기만: 옛 쪽 파일 수·크기, 복사할 것 수
 *   npm run storage:copy -- --env 이전.env --yes               -- 복사(이어 하기 — 이미 복사한 것은 건너뜀)
 *   npm run storage:copy -- --env 이전.env --yes --since 2026-12-20T09:00:00+09:00
 *                                                              -- 그 뒤에 바뀐 것만(전환 날)
 *   npm run storage:copy -- --env 이전.env --verify            -- 새 쪽에서 파일마다 내려받아 크기·SHA-256을 옛 쪽과 맞댐
 *
 * `--env` 파일(또는 환경 변수)에 넷이 있어야 한다 — 앱의 `.env.local`은 읽지 않는다(헷갈려 같은 곳에 쓰지 않게):
 *   SOURCE_SUPABASE_URL · SOURCE_SERVICE_ROLE_KEY   (지금 운영 Supabase)
 *   TARGET_SUPABASE_URL · TARGET_SERVICE_ROLE_KEY   (새 서버의 Supabase — https://api.도메인)
 * `--bucket 이름`(기본 documents — 앱의 파일은 모두 이 버킷에 있다), `--state 파일`(기본 .storage-copy-state.json).
 *
 * - 같은 경로로 덮어쓴다(upsert). DB를 먼저 옮기면 `storage.objects` 줄은 이미 있고 바이트만 없기 때문이다.
 * - 새 쪽에 버킷이 없으면 옛 쪽 설정(비공개·크기 상한·허용 형식)으로 만든다(`--yes`일 때만).
 * - 새 쪽 목록은 믿지 않는다(DB를 옮기면 바이트 없이도 목록에 나온다) — 맞대기는 `--verify`가 실제로 내려받아 한다.
 * - 출력에는 키·주소·파일 경로를 싣지 않는다(실패 경로는 상태 파일에만 남긴다).
 * - 옛 쪽은 읽기만 한다.
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import {
  emptyCopyState,
  formatBytes,
  isFolderEntry,
  joinStoragePath,
  objectsToCopy,
  parseCopyState,
  sameSupabase,
  summarizeObjects,
  toStoredObject,
} from '../src/lib/storage-copy-plan.ts';

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const value = (name) => {
  const i = args.indexOf(name);
  return i >= 0 && i + 1 < args.length ? args[i + 1] : null;
};

const envFile = value('--env');
if (envFile) {
  if (!existsSync(envFile)) {
    console.error('--env 파일을 찾지 못했습니다.');
    process.exit(1);
  }
  for (const line of readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const eq = line.indexOf('=');
    if (eq > 0 && !line.trimStart().startsWith('#')) {
      const k = line.slice(0, eq).trim();
      if (!process.env[k]) process.env[k] = line.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
    }
  }
}

const need = ['SOURCE_SUPABASE_URL', 'SOURCE_SERVICE_ROLE_KEY', 'TARGET_SUPABASE_URL', 'TARGET_SERVICE_ROLE_KEY'];
const missing = need.filter((k) => !process.env[k]);
if (missing.length) {
  console.error(`값이 없습니다: ${missing.join(', ')} — --env 파일에 넣으세요.`);
  process.exit(1);
}
if (sameSupabase(process.env.SOURCE_SUPABASE_URL, process.env.TARGET_SUPABASE_URL)) {
  console.error('옛 쪽과 새 쪽 주소가 같습니다 — 복사하지 않습니다.');
  process.exit(1);
}

const apply = flag('--yes');
const verify = flag('--verify');
const since = value('--since');
if (since && !Number.isFinite(Date.parse(since))) {
  console.error('--since 값을 날짜로 읽지 못했습니다(예: 2026-12-20T09:00:00+09:00).');
  process.exit(1);
}
const bucket = value('--bucket') ?? 'documents';
const statePath = value('--state') ?? '.storage-copy-state.json';

const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const source = createClient(process.env.SOURCE_SUPABASE_URL, process.env.SOURCE_SERVICE_ROLE_KEY, opts);
const target = createClient(process.env.TARGET_SUPABASE_URL, process.env.TARGET_SERVICE_ROLE_KEY, opts);

async function retry(fn, times = 3) {
  let last;
  for (let i = 0; i < times; i += 1) {
    try {
      return await fn();
    } catch (err) {
      last = err;
      await new Promise((r) => setTimeout(r, 1000 * (i + 1)));
    }
  }
  throw last;
}

/** 버킷 안 파일을 모두 모은다(폴더는 따라 내려감). */
async function listAll(client, prefix = '') {
  const out = [];
  const pageSize = 1000;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await retry(() =>
      client.storage.from(bucket).list(prefix, { limit: pageSize, offset, sortBy: { column: 'name', order: 'asc' } }),
    );
    if (error) throw new Error(`목록을 읽지 못했습니다: ${error.message ?? '알 수 없는 오류'}`);
    const rows = data ?? [];
    for (const entry of rows) {
      if (isFolderEntry(entry)) out.push(...(await listAll(client, joinStoragePath(prefix, entry.name))));
      else out.push(toStoredObject(prefix, entry));
    }
    if (rows.length < pageSize) break;
  }
  return out;
}

async function download(client, path) {
  const { data, error } = await client.storage.from(bucket).download(path);
  if (error || !data) throw new Error(error?.message ?? '내려받지 못했습니다');
  return Buffer.from(await data.arrayBuffer());
}

const sha = (buf) => createHash('sha256').update(buf).digest('hex');

async function ensureTargetBucket() {
  const { data: have } = await target.storage.getBucket(bucket);
  if (have) return;
  if (!apply) {
    console.log(`새 쪽에 버킷 '${bucket}'이 없습니다 — --yes로 실행하면 옛 쪽 설정으로 만듭니다.`);
    return;
  }
  const { data: src, error: srcErr } = await source.storage.getBucket(bucket);
  if (srcErr || !src) throw new Error('옛 쪽 버킷 설정을 읽지 못했습니다.');
  const { error } = await target.storage.createBucket(bucket, {
    public: Boolean(src.public),
    fileSizeLimit: src.file_size_limit ?? undefined,
    allowedMimeTypes: src.allowed_mime_types ?? undefined,
  });
  if (error) throw new Error(`새 쪽 버킷을 만들지 못했습니다: ${error.message}`);
  console.log(`새 쪽에 버킷 '${bucket}'을 만들었습니다(비공개=${!src.public}).`);
}

async function main() {
  console.log(`버킷 '${bucket}' — 옛 쪽 목록을 읽는 중…`);
  const all = await listAll(source);
  const total = summarizeObjects(all);
  console.log(`옛 쪽: 파일 ${total.count}개 · ${formatBytes(total.bytes)}${total.unknownSize ? ` (크기 모름 ${total.unknownSize}개)` : ''}`);

  if (verify) {
    let ok = 0;
    const bad = [];
    for (const [i, o] of all.entries()) {
      try {
        const [a, b] = await Promise.all([retry(() => download(source, o.path)), retry(() => download(target, o.path))]);
        if (a.length === b.length && sha(a) === sha(b)) ok += 1;
        else bad.push({ path: o.path, reason: 'different' });
      } catch {
        bad.push({ path: o.path, reason: 'missing_or_unreadable' });
      }
      if ((i + 1) % 50 === 0) console.log(`  맞대는 중 ${i + 1}/${all.length}`);
    }
    console.log(`맞대기: 같음 ${ok}개 · 다름·없음 ${bad.length}개`);
    if (bad.length) {
      writeFileSync('.storage-copy-verify-failures.json', JSON.stringify(bad, null, 2));
      console.log('다르거나 없는 경로는 .storage-copy-verify-failures.json에 적었습니다.');
      process.exit(2);
    }
    return;
  }

  await ensureTargetBucket();
  const state = existsSync(statePath) ? parseCopyState(readFileSync(statePath, 'utf8')) : emptyCopyState();
  const todo = objectsToCopy(all, state, since);
  const plan = summarizeObjects(todo);
  console.log(`복사할 것: ${plan.count}개 · ${formatBytes(plan.bytes)}${since ? ' (since 뒤에 바뀐 것)' : ''}`);
  if (!apply) {
    console.log('보기만 했습니다 — 복사하려면 --yes를 붙이세요.');
    return;
  }

  let done = 0;
  const failed = [];
  for (const o of todo) {
    try {
      const buf = await retry(() => download(source, o.path));
      await retry(async () => {
        const { error } = await target.storage.from(bucket).upload(o.path, buf, {
          upsert: true,
          contentType: o.mimetype ?? 'application/octet-stream',
          cacheControl: o.cacheControl ?? undefined,
        });
        if (error) throw new Error(error.message);
      });
      state.copied[o.path] = o.updatedAt ?? '';
      done += 1;
      if (done % 20 === 0) {
        writeFileSync(statePath, JSON.stringify(state));
        console.log(`  복사 ${done}/${todo.length}`);
      }
    } catch {
      failed.push(o.path);
    }
  }
  writeFileSync(statePath, JSON.stringify({ ...state, failed }, null, 0));
  console.log(`복사 끝: ${done}개 성공 · ${failed.length}개 실패${failed.length ? ` (경로는 ${statePath}의 failed)` : ''}`);
  console.log('다음: --verify로 새 쪽 파일을 실제로 내려받아 맞대세요.');
  if (failed.length) process.exit(2);
}

main().catch((err) => {
  console.error(`멈췄습니다: ${err instanceof Error ? err.message : '알 수 없는 오류'}`);
  process.exit(1);
});
