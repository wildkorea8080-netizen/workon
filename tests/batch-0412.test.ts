/**
 * 국내 클라우드 이전 — 저장소 복사 계획(2026-12-11).
 * `src/lib/storage-copy-plan.ts`(순수)와 `scripts/storage-copy.mjs`가 지키는 것.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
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
  type StoredObject,
} from '../src/lib/storage-copy-plan';

const obj = (path: string, updatedAt: string | null, size: number | null = 10): StoredObject => ({
  path,
  size,
  mimetype: 'application/pdf',
  cacheControl: null,
  updatedAt,
});

describe('저장소 복사 계획', () => {
  it('폴더 줄과 파일 줄을 가른다', () => {
    expect(isFolderEntry({ name: 'chat-uploads', id: null })).toBe(true);
    expect(isFolderEntry({ name: 'a.pdf', id: 'x' })).toBe(false);
  });

  it('경로를 잇고 줄을 파일 꼴로 바꾼다', () => {
    expect(joinStoragePath('', 'a.pdf')).toBe('a.pdf');
    expect(joinStoragePath('org/1/', 'a.pdf')).toBe('org/1/a.pdf');
    const o = toStoredObject('org', {
      name: 'a.pdf',
      id: '1',
      updated_at: '2026-12-01T00:00:00Z',
      metadata: { size: 1234, mimetype: 'application/pdf', cacheControl: 'max-age=3600' },
    });
    expect(o).toEqual({
      path: 'org/a.pdf',
      size: 1234,
      mimetype: 'application/pdf',
      cacheControl: 'max-age=3600',
      updatedAt: '2026-12-01T00:00:00Z',
    });
    const bare = toStoredObject('', { name: 'b', id: '2', metadata: { size: 'x' } });
    expect(bare.size).toBeNull();
    expect(bare.mimetype).toBeNull();
    expect(bare.updatedAt).toBeNull();
  });

  it('같은 바뀐 때로 복사한 것은 건너뛰고, 그 뒤 바뀐 것은 다시 복사한다', () => {
    const state = { copied: { 'a.pdf': '2026-12-01T00:00:00Z', 'b.pdf': '2026-12-01T00:00:00Z' } };
    const list = [obj('a.pdf', '2026-12-01T00:00:00Z'), obj('b.pdf', '2026-12-05T00:00:00Z'), obj('c.pdf', null)];
    expect(objectsToCopy(list, state).map((o) => o.path)).toEqual(['b.pdf', 'c.pdf']);
  });

  it('since 앞에 바뀐 것은 건너뛰되, 바뀐 때를 모르는 것은 늘 복사한다', () => {
    const list = [obj('old', '2026-12-01T00:00:00Z'), obj('new', '2026-12-20T01:00:00Z'), obj('unknown', null)];
    expect(objectsToCopy(list, emptyCopyState(), '2026-12-20T09:00:00+09:00').map((o) => o.path)).toEqual([
      'new',
      'unknown',
    ]);
    // 날짜로 못 읽는 since는 거르지 않는다
    expect(objectsToCopy(list, emptyCopyState(), 'nope')).toHaveLength(3);
  });

  it('상태 파일이 깨졌으면 처음부터', () => {
    expect(parseCopyState(null)).toEqual({ copied: {} });
    expect(parseCopyState('not json')).toEqual({ copied: {} });
    expect(parseCopyState('{"copied":[1]}')).toEqual({ copied: {} });
    expect(parseCopyState('{"copied":{"a":"t","b":3},"failed":["x"]}')).toEqual({ copied: { a: 't' } });
  });

  it('합계·크기 글·같은 주소 판정', () => {
    expect(summarizeObjects([obj('a', null, 1024), obj('b', null, null)])).toEqual({ count: 2, bytes: 1024, unknownSize: 1 });
    expect(formatBytes(500)).toBe('500B');
    expect(formatBytes(9_877_000)).toBe('9.4MB');
    expect(sameSupabase('https://api.example.kr/', 'HTTPS://API.EXAMPLE.KR')).toBe(true);
    expect(sameSupabase('https://a.supabase.co', 'https://api.example.kr')).toBe(false);
  });
});

describe('deploy/self-host — 서버 설정', () => {
  const env = readFileSync('deploy/self-host/workon.env.example', 'utf8');
  const cron = readFileSync('deploy/self-host/cron.sql', 'utf8');
  const nginx = readFileSync('deploy/self-host/nginx-workon.conf', 'utf8');

  it('환경 변수 틀이 앱이 꼭 읽는 이름을 모두 갖고, 값·줄 끝 주석은 없다', () => {
    for (const k of [
      'NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY', 'NEXTAUTH_URL',
      'NEXTAUTH_SECRET', 'ANTHROPIC_API_KEY', 'ENCRYPTION_KEY', 'SUPER_JWT_SECRET', 'CRON_SECRET', 'WORK_WORKER_SECRET',
      'NODA_API_KEY', 'NODA_WEBHOOK_SECRET', 'LAW_API_OC', 'RESEND_API_KEY', 'MAIL_FROM', 'NEXT_PUBLIC_WORKSPACE_HOME',
    ]) {
      expect(env).toMatch(new RegExp(`^${k}=$`, 'm'));
    }
    for (const line of env.split(/\r?\n/)) {
      if (!line || line.startsWith('#')) continue;
      // systemd는 값 뒤 주석을 값으로 읽는다 — 값 줄에 '#' 없음, 기본값이 있는 둘만 값을 가진다
      expect(line).not.toContain('#');
      if (!line.endsWith('=')) {
        expect(['NEXT_PUBLIC_APP_NAME=WORKON', 'NEXT_PUBLIC_SUPABASE_DOCUMENTS_BUCKET=documents']).toContain(line);
      }
    }
  });

  it('예약 작업 넷이 실제 라우트를 부르고, 비밀값은 psql 변수로만 받는다', () => {
    for (const [job, route] of [
      ['workon-work-worker', 'src/app/api/work/worker/route.ts'],
      ['workon-app-schedules', 'src/app/api/cron/app-schedules/route.ts'],
      ['workon-noda-events', 'src/app/api/cron/noda-events/route.ts'],
      ['workon-budget-alerts', 'src/app/api/cron/budget-alerts/route.ts'],
    ]) {
      expect(cron).toContain(`'${job}'`);
      expect(() => readFileSync(route)).not.toThrow();
    }
    expect(cron).toContain(":'worker_secret'");
    expect(cron).toContain(":'cron_secret'");
    expect(cron).not.toMatch(/Bearer [A-Za-z0-9_-]{16,}/);
    // noda-events·budget-alerts는 GET만 받는다
    expect(readFileSync('src/app/api/cron/noda-events/route.ts', 'utf8')).toMatch(/export async function GET/);
    expect(readFileSync('src/app/api/cron/budget-alerts/route.ts', 'utf8')).toMatch(/export async function GET/);
    expect(cron).toMatch(/net\.http_get\(url := %L[\s\S]*?\/api\/cron\/noda-events/);
  });

  it('nginx는 Supabase의 auth·rest·storage만 넘기고 vercel.json 머리글을 옮겼다', () => {
    expect(nginx).toContain('location ~ ^/(auth|rest|storage)/v1/');
    expect(nginx).toMatch(/location \/ \{\s*return 404;/);
    expect(nginx).toContain('proxy_buffering off');
    expect(nginx).toContain('proxy_read_timeout 320s');
    const vercel = JSON.parse(readFileSync('vercel.json', 'utf8')) as {
      headers: { headers: { key: string; value: string }[] }[];
    };
    for (const h of vercel.headers.flatMap((g) => g.headers)) {
      expect(nginx).toContain(`add_header ${h.key} "${h.value}"`);
    }
  });

  it('nginx는 접속 IP 머리글을 덮어써 브라우저가 IP를 꾸미지 못하게 한다', () => {
    // 앱은 x-vercel-forwarded-for → x-real-ip → x-forwarded-for 첫 값 순으로 믿는다(ip-access.ts·sign-in-throttle.ts).
    // Vercel 밖에서는 이 셋을 앞단이 덮어써야 한다 — 이어붙이면($proxy_add_x_forwarded_for) 브라우저가 보낸 값이 첫 값이 된다.
    expect(nginx).not.toContain('$proxy_add_x_forwarded_for');
    const servers = nginx.split(/^server \{/m).slice(1).filter((b) => b.includes('proxy_pass'));
    expect(servers).toHaveLength(2);
    for (const block of servers) {
      expect(block).toContain('proxy_set_header X-Vercel-Forwarded-For "";');
      expect(block).toContain('proxy_set_header X-Real-IP $remote_addr;');
      expect(block).toContain('proxy_set_header X-Forwarded-For $remote_addr;');
      // location 안에 proxy_set_header를 두면 server의 것을 물려받지 않아 위 덮어쓰기가 빠진다
      for (const loc of block.split(/\n\s*location /).slice(1)) {
        expect(loc.split('\n    }')[0]).not.toContain('proxy_set_header');
      }
    }
  });
});

describe('scripts/storage-copy.mjs', () => {
  const src = readFileSync('scripts/storage-copy.mjs', 'utf8');

  it('앱의 .env.local을 읽지 않고, 옛·새 주소가 같으면 멈춘다', () => {
    expect(src).not.toMatch(/\.env\.local['"]/);
    expect(src).toContain('sameSupabase(process.env.SOURCE_SUPABASE_URL, process.env.TARGET_SUPABASE_URL)');
  });

  it('기본은 보기만 — 복사는 --yes일 때만, 덮어쓰기로', () => {
    expect(src).toMatch(/if \(!apply\) \{\s*console\.log\('보기만/);
    expect(src).toContain('upsert: true');
  });

  it('옛 쪽에는 쓰지 않는다', () => {
    expect(src).not.toMatch(/source\.storage\.from\(bucket\)\.(upload|remove|move|update)/);
    expect(src).not.toMatch(/source\.storage\.createBucket/);
  });

  it('npm 명령과 커밋 금지 파일', () => {
    expect(readFileSync('package.json', 'utf8')).toContain('"storage:copy": "tsx scripts/storage-copy.mjs"');
    const ignore = readFileSync('.gitignore', 'utf8');
    expect(ignore).toContain('.storage-copy-state.json');
    expect(ignore).toContain('*.migrate.env');
  });
});
