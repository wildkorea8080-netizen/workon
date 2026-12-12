// src/lib/writer-context.ts
// 작성자·기관 정보 읽기(2026-12-11, 0142) — 대화 준비(prepareTurn)가 부른다. 못 읽으면 null(정보 없이 답한다 — 대화를 멈추지 않음).
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { logSystem } from '@/lib/logger';
import { cleanGuide, cleanLine, type WriterContext } from '@/lib/writer-context-spec';

// 운영 기록은 서버 한 곳에서 10분에 한 번(대화마다 쌓이지 않게)
let lastReported = 0;

export async function readWriterContext(userId: string, departmentId: string): Promise<WriterContext | null> {
  try {
    const [user, dept] = await Promise.all([
      supabaseAdmin.from('users').select('full_name, email, job_title, position, phone').eq('id', userId).maybeSingle(),
      supabaseAdmin.from('departments').select('name, organization_id').eq('id', departmentId).maybeSingle(),
    ]);
    if (user.error || dept.error) throw new Error('read');
    const u = user.data as { full_name: string | null; email: string | null; job_title: string | null; position: string | null; phone: string | null } | null;
    const d = dept.data as { name: string | null; organization_id: string | null } | null;
    let org: { name: string | null; writing_guide: string | null } | null = null;
    if (d?.organization_id) {
      const o = await supabaseAdmin.from('organizations').select('name, writing_guide').eq('id', d.organization_id).maybeSingle();
      if (o.error) throw new Error('org_read');
      org = o.data as { name: string | null; writing_guide: string | null } | null;
    }
    return {
      orgName: cleanLine(org?.name, 100),
      departmentName: cleanLine(d?.name, 100),
      name: cleanLine(u?.full_name, 50),
      // 직위는 '내 정보'(0142)가 적은 job_title, 없으면 CSV 일괄 등록이 예전부터 적던 직책(users.position, 0005)
      jobTitle: cleanLine(u?.job_title ?? u?.position, 30),
      phone: cleanLine(u?.phone, 30),
      email: cleanLine(u?.email, 254),
      orgGuide: cleanGuide(org?.writing_guide)?.slice(0, 2000) ?? null,
    };
  } catch {
    if (Date.now() - lastReported > 10 * 60_000) {
      lastReported = Date.now();
      await logSystem({ level: 'warning', category: 'database', message: '작성자·기관 정보를 읽지 못해 정보 없이 답했습니다', details: {} }).catch(() => {});
    }
    return null;
  }
}
