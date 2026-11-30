import { NextRequest, NextResponse } from 'next/server';
import { getServerAuthSession } from '@/lib/auth';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { conversationQuery, searchMyConversations } from '@/lib/conversation-search';

export async function GET(request: NextRequest) {
  try {
    const session = await getServerAuthSession();
    if (!session?.user?.id) {
      return NextResponse.json(
        { ok: false, error: { message: '인증이 필요합니다.' } },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(request.url);
    // 지난 대화 찾기(2026-11-28) — `?q=`면 내 모든 대화의 제목·메시지 글에서 찾는다(최근 30개, 맞은 자리 앞뒤)
    if (searchParams.has('q')) {
      const q = conversationQuery(searchParams.get('q'));
      if (!q) {
        return NextResponse.json({ ok: false, error: { message: '두 글자 이상 적어 찾아 주세요.' } }, { status: 400 });
      }
      try {
        return NextResponse.json({ ok: true, data: await searchMyConversations(session.user.id, q) });
      } catch (err) {
        console.error('대화 찾기 오류:', (err as { code?: string })?.code ?? 'unknown');
        return NextResponse.json({ ok: false, error: { message: '지금 대화를 찾지 못했습니다. 잠시 뒤 다시 찾아 주세요.' } }, { status: 503 });
      }
    }
    // 숫자가 아니거나 너무 크면 범위 조회가 깨지거나 1,000행 상한에 걸린다 — 1~100, 0 이상으로 맞춘다
    const rawLimit = parseInt(searchParams.get('limit') || '20', 10);
    const rawOffset = parseInt(searchParams.get('offset') || '0', 10);
    const limit = Number.isFinite(rawLimit) ? Math.min(100, Math.max(1, rawLimit)) : 20;
    const offset = Number.isFinite(rawOffset) ? Math.max(0, rawOffset) : 0;

    // 사용자의 대화 목록 조회 — 대화 목록 화면만 `?pinned=first`로 고정한 대화를 먼저(0139, 오래돼도 첫 쪽에 온다).
    // 그 밖(첫 화면의 '마지막으로 쓴 비서' 등)은 예전처럼 최근에 쓴 순이다
    let listQuery = supabaseAdmin
      .from('conversations')
      .select('id, title, created_at, updated_at, is_shared, pinned_at, agent:agents(id, name)')
      .eq('user_id', session.user.id);
    if (searchParams.get('pinned') === 'first') listQuery = listQuery.order('pinned_at', { ascending: false, nullsFirst: false });
    const { data: conversations, error } = await listQuery
      .order('updated_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (error) {
      console.error('대화 목록 조회 오류:', error);
      return NextResponse.json(
        { ok: false, error: { message: '대화 목록을 불러올 수 없습니다.' } },
        { status: 500 }
      );
    }

    // 각 대화의 첫 번째 사용자 메시지를 미리보기로 추가
    const conversationIds: string[] = (conversations || []).map((c: { id: string }) => c.id);
    let firstMessages: Record<string, string> = {};

    if (conversationIds.length > 0) {
      // 대화마다 첫 사용자 메시지 한 줄만(2026-11-06). 예전에는 모든 대화의 사용자 메시지를 한 번에 읽어,
      // 1,000행 상한(오류 없이 앞부분만 옴)을 넘으면 뒤 대화의 미리보기가 조용히 빠졌다. 미리보기는 200자
      const firsts = await Promise.all(conversationIds.map((id) => supabaseAdmin
        .from('messages')
        .select('content')
        .eq('conversation_id', id)
        .eq('role', 'user')
        .order('created_at', { ascending: true })
        .limit(1)
        .maybeSingle()));
      conversationIds.forEach((id, i) => {
        const content = (firsts[i].data as { content?: unknown } | null)?.content;
        if (typeof content === 'string') firstMessages[id] = content.slice(0, 200);
      });
    }

    const enriched = (conversations || []).map((c: any) => ({
      ...c,
      first_message: firstMessages[c.id] ?? null,
    }));

    return NextResponse.json({ ok: true, data: enriched });
  } catch (error) {
    console.error('대화 목록 조회 중 오류:', error);
    return NextResponse.json(
      { ok: false, error: { message: '오류가 발생했습니다.' } },
      { status: 500 }
    );
  }
}

// POST(새 대화 만들기)는 지웠다(2026-11-19). 어느 화면도 부르지 않았고, 비서를 쓸 수 있는지 보지 않았으며 부서(`department_id`,
// NOT NULL)를 넣지 않아 늘 실패했다 — 새 대화는 대화 실행기(`/api/chat` → `prepareTurn`)가 권한을 본 뒤에만 만든다.
