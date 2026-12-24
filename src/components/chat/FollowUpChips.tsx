'use client';

/**
 * 답 뒤 이어 물을 질문(2026-12-24, A2) — 누르면 입력창에 넣는다(보내지 않는다). 직원 창과 대화 화면이 함께 쓴다.
 * 색은 기관 테마 색(`ws-*`)만 쓴다.
 */
export function FollowUpChips({ questions, onPick, disabled }: { questions: string[]; onPick: (question: string) => void; disabled?: boolean }) {
  if (questions.length === 0) return null;
  return (
    <div className="mt-3">
      <p className="text-[12px] text-slate-500">이어서 물어볼 만한 질문 <span className="text-slate-400">— 누르면 입력창에 들어갑니다</span></p>
      <div className="mt-1.5 flex flex-col items-start gap-1.5">
        {questions.map((q) => (
          <button
            key={q}
            type="button"
            disabled={disabled}
            onClick={() => onPick(q)}
            className="max-w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-left text-[13px] text-slate-700 hover:border-ws-accent hover:text-ws-accent-text disabled:opacity-40"
          >
            {q}
          </button>
        ))}
      </div>
    </div>
  );
}
