// 직원 바로 묻기(0143) — 브라우저 대화 저장(그 PC에만·상한·저장 실패에도 대화는 계속), 근거 창 바꿔 끼우기, 화면 안내
import { readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';
import { HISTORY_MAX_CONVERSATIONS, HISTORY_MAX_TURNS, historyKey, loadHistory, saveHistory, upsertTurn, type StaffConversation, type StaffTurn } from '@/lib/staff-ask/history';

const NOW = Date.parse('2026-12-15T03:00:00Z');
const DAY = 24 * 3600_000;
const turn = (q: string, at = NOW): StaffTurn => ({ question: q, answer: `답 ${q}`, agentId: 'a1', chunks: [], unverified: [], weekdayNote: null, at });

function mem() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, m };
}

describe('저장 이름', () => {
  it('열쇠 해시 앞부분만', () => expect(historyKey('abcdef012345')).toBe('workon-staff:abcdef012345'));
});

describe('불러오기', () => {
  it('깨진 값·모양이 다른 값은 빈 목록', () => {
    const s = mem();
    s.m.set('k', '{깨짐');
    expect(loadHistory(s, 'k', NOW)).toEqual([]);
    s.m.set('k', JSON.stringify({ a: 1 }));
    expect(loadHistory(s, 'k', NOW)).toEqual([]);
    expect(loadHistory(s, '없음', NOW)).toEqual([]);
  });
  it('30일 지난 대화는 버린다', () => {
    const s = mem();
    const list: StaffConversation[] = [
      { id: 'new', title: '새', agentId: 'a1', turns: [turn('새')], updatedAt: NOW - DAY },
      { id: 'old', title: '옛', agentId: 'a1', turns: [turn('옛')], updatedAt: NOW - 31 * DAY },
    ];
    s.m.set('k', JSON.stringify(list));
    expect(loadHistory(s, 'k', NOW).map((c) => c.id)).toEqual(['new']);
  });
});

describe('저장', () => {
  it('대화 50개·대화마다 질문 30개로 자른다(최근 것 남김)', () => {
    const s = mem();
    const list: StaffConversation[] = Array.from({ length: HISTORY_MAX_CONVERSATIONS + 1 }, (_, i) => ({
      id: `c${i}`, title: `${i}`, agentId: 'a1', updatedAt: NOW - i * 1000,
      turns: Array.from({ length: i === 0 ? HISTORY_MAX_TURNS + 1 : 1 }, (_, j) => turn(`q${j}`)),
    }));
    expect(saveHistory(s, 'k', list, NOW)).toBe(true);
    const back = loadHistory(s, 'k', NOW);
    expect(back).toHaveLength(HISTORY_MAX_CONVERSATIONS);
    expect(back.find((c) => c.id === `c${HISTORY_MAX_CONVERSATIONS}`)).toBeUndefined();
    const first = back.find((c) => c.id === 'c0')!;
    expect(first.turns).toHaveLength(HISTORY_MAX_TURNS);
    expect(first.turns[0].question).toBe('q1');
  });
  it('저장소가 가득 차거나 막혀 던지면 false(던지지 않는다)', () => {
    const full = { setItem: () => { throw new Error('QuotaExceededError'); } };
    expect(saveHistory(full, 'k', [], NOW)).toBe(false);
  });
});

describe('질문 더하기', () => {
  it('새 대화 — 제목은 첫 질문 앞 40자, 맨 앞에', () => {
    const q = 'ㄱ'.repeat(50);
    const { list, id } = upsertTurn([], null, turn(q), NOW);
    expect(list).toHaveLength(1);
    expect(list[0].id).toBe(id);
    expect(list[0].title).toBe('ㄱ'.repeat(40));
  });
  it('있는 대화 — 질문을 잇고 맨 앞으로', () => {
    const a = upsertTurn([], null, turn('하나'), NOW);
    const b = upsertTurn(a.list, null, turn('둘'), NOW + 1);
    const c = upsertTurn(b.list, a.id, turn('셋'), NOW + 2);
    expect(c.id).toBe(a.id);
    expect(c.list[0].id).toBe(a.id);
    expect(c.list[0].turns.map((t) => t.question)).toEqual(['하나', '셋']);
    expect(c.list[0].title).toBe('하나');
  });
});

describe('근거 창 바꿔 끼우기', () => {
  it('docAccess가 없으면 대화 화면 그대로(원본 링크·…/text)', () => {
    const src = readFileSync('src/components/chat/SourcePanel.tsx', 'utf8');
    expect(src).toContain('source && !docAccess ? sourceOriginalHref(source) : null');
    expect(src).toContain('source && !docAccess ? sourceTextHref(source) : null');
  });
});

describe('직원 화면', () => {
  it('공용 PC 안내·열쇠를 주소에서 지움·머리글로 보냄', () => {
    const src = readFileSync('src/components/staff-ask/StaffAskChat.tsx', 'utf8');
    expect(src).toContain('STAFF_ASK_DEVICE_NOTICE');
    expect(src).toContain('history.replaceState');
    expect(src).toContain('STAFF_KEY_HEADER');
    expect(src).toContain('isImeComposing');
    expect(readFileSync('src/lib/staff-ask/spec.ts', 'utf8')).toContain('대화는 이 PC 브라우저에만 저장됩니다 — 여럿이 쓰는 PC면 다 쓴 뒤 지워 주세요.');
  });
});

describe('리뷰 고침 I2', () => {
  it('답을 받은 뒤 저장은 그 사이 바뀐 최신 목록에 더한다(지운 대화가 되살아나지 않게)', () => {
    const src = readFileSync('src/components/staff-ask/StaffAskChat.tsx', 'utf8');
    expect(src).toContain('listRef.current');
    expect(src).not.toMatch(/upsertTurn\(list,/);
    expect(src).not.toMatch(/replaceLastTurn\(list,/);
  });
});

describe('Esc', () => {
  it('원문에서 보기 창이 열려 있으면 근거 창은 Esc로 닫지 않는다(위 창만 닫힘)', () => {
    const src = readFileSync('src/components/chat/SourcePanel.tsx', 'utf8');
    expect(src).toContain('if (!open || viewing) return;');
    expect(src.indexOf('const [viewing, setViewing]')).toBeLessThan(src.indexOf("if (e.key === 'Escape') onClose();"));
  });
});

