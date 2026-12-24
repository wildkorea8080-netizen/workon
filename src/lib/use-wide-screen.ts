'use client';

import { useEffect, useState } from 'react';
import { SOURCE_DOCK_MIN_WIDTH } from '@/components/chat/source-dock';

/**
 * 화면이 근거를 나란히 볼 만큼 넓은가(2026-12-24, A3). 서버 그리기·첫 그림에서는 거짓(좁은 화면 창) —
 * 근거 창은 누른 뒤에야 열리므로 그림이 어긋나지 않는다. 창 크기를 바꾸면 따라 바뀐다
 */
export function useWideScreen(): boolean {
  const [wide, setWide] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia(`(min-width: ${SOURCE_DOCK_MIN_WIDTH}px)`);
    const update = () => setWide(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return wide;
}
