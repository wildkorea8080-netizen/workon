import { NextRequest, NextResponse } from 'next/server';
import { IS_PRODUCTION, SUPABASE_ANON_KEY, SUPABASE_URL } from '@/lib/config';
import { BAD_BODY_MESSAGE, readJsonObject } from '@/lib/request-body';
import { createClient } from '@supabase/supabase-js';
import { timedFetch, supabaseTimeout } from '@/lib/timed-fetch';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { signSuperJWT, SUPER_COOKIE_NAME } from '@/lib/super-auth';
import { logAccess } from '@/lib/logger';
import { canSignIn } from '@/lib/user-withdrawal';
import { IP_LOCKED_MESSAGE, LOCKED_MESSAGE, noteSignInFailure, noteSignInSuccess, requestIp, signInLock, throttleDeps } from '@/lib/sign-in-throttle';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const body = await readJsonObject(request);
    if (!body) return NextResponse.json({ ok: false, error: BAD_BODY_MESSAGE }, { status: 400 });
    const { email, password } = body;

    if (!email || !password) {
      return NextResponse.json(
        { ok: false, error: '이메일과 비밀번호를 입력하세요.' },
        { status: 400 }
      );
    }

    const normalizedEmail = email.trim().toLowerCase();

    // 로그인 실패 잠금(2026-11-13, `sign-in-throttle.ts`) — 30분 안에 5번 틀린 계정·30번 틀린 IP는 맞는 비밀번호도 받지 않는다
    const throttle = throttleDeps();
    const ip = requestIp(request.headers);
    const lock = await signInLock(throttle, 'super', normalizedEmail, ip);
    if (lock) {
      await logAccess({ action: 'login_locked', path: '/super/login', ipAddress: ip, userAgent: request.headers.get('user-agent'), statusCode: 429, details: { lock } });
      return NextResponse.json({ ok: false, error: lock === 'ip' ? IP_LOCKED_MESSAGE : LOCKED_MESSAGE }, { status: 429 });
    }

    // 1) anon key 클라이언트로 비밀번호 검증
    //    service role 키는 signInWithPassword 용도에 적합하지 않음
    const supabaseUrl = SUPABASE_URL;
    const supabaseAnonKey = SUPABASE_ANON_KEY;
    const authClient = createClient(supabaseUrl, supabaseAnonKey, {
      auth: { persistSession: false },
      global: { fetch: timedFetch(supabaseTimeout) },
    });

    const { data: authData, error: authError } = await authClient.auth.signInWithPassword({
      email: normalizedEmail,
      password,
    });

    if (authError || !authData.user) {
      await noteSignInFailure(throttle, 'super', normalizedEmail, ip);
      await logAccess({ action: 'login_failed', path: '/super/login',
        ipAddress: request.headers.get('x-forwarded-for'),
        userAgent: request.headers.get('user-agent'),
        statusCode: 401, details: { email: normalizedEmail } });
      return NextResponse.json(
        { ok: false, error: '이메일 또는 비밀번호가 올바르지 않습니다.' },
        { status: 401 }
      );
    }

    // 2) users 테이블에서 is_super_admin 확인 (service role로 조회)
    const { data: user, error: userError } = await supabaseAdmin
      .from('users')
      .select('id, email, full_name, is_super_admin, is_active, deleted_at')
      .eq('id', authData.user.id)
      .eq('is_super_admin', true)
      .maybeSingle();

    // 비활성화한 슈퍼관리자는 들이지 않는다(2026-11-13 — 예전에는 '비활성화'가 is_active만 바꾸고 로그인은 보지 않았다)
    if (userError || !user || !canSignIn(user)) {
      return NextResponse.json(
        { ok: false, error: '슈퍼관리자 권한이 없습니다.' },
        { status: 403 }
      );
    }

    // 3) updated_at 갱신
    await supabaseAdmin
      .from('users')
      .update({ updated_at: new Date().toISOString() })
      .eq('id', user.id);

    await noteSignInSuccess(throttle, 'super', normalizedEmail);

    // 4) 커스텀 JWT 발급
    const jwt = signSuperJWT(
      user.id,
      user.email,
      user.full_name ?? user.email
    );

    // 5) 로그인 성공 기록
    await logAccess({ userId: user.id, action: 'login', path: '/super/login',
      ipAddress: request.headers.get('x-forwarded-for'),
      userAgent: request.headers.get('user-agent'),
      statusCode: 200 });

    // 6) httpOnly 쿠키 설정
    const response = NextResponse.json({ ok: true });
    response.cookies.set({
      name: SUPER_COOKIE_NAME,
      value: jwt,
      httpOnly: true,
      secure: IS_PRODUCTION,
      sameSite: 'lax',
      path: '/',
      maxAge: 86400,
    });

    return response;
  } catch (err) {
    console.error('[super/auth/login]', err);
    return NextResponse.json(
      { ok: false, error: '서버 오류가 발생했습니다.' },
      { status: 500 }
    );
  }
}
