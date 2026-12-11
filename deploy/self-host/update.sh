#!/usr/bin/env bash
# 국내 클라우드 이전 — 새 버전 올리기(서버에서, 사용자 workon으로)
#   bash /srv/workon/repo/deploy/self-host/update.sh            # main 최신으로
#   bash /srv/workon/repo/deploy/self-host/update.sh <커밋>     # 그 커밋으로
#   bash /srv/workon/repo/deploy/self-host/update.sh --rollback # 바로 앞 버전으로 되돌리기(빌드 없음)
#
# 자리:  /srv/workon/repo      — git 저장소(가져오기만)
#        /srv/workon/releases/<커밋> — 버전마다 따로 빌드
#        /srv/workon/current   — 지금 도는 버전을 가리키는 링크(서비스의 WorkingDirectory)
# 새 버전은 따로 빌드한 뒤 링크만 바꾸므로, 빌드가 실패해도 지금 버전은 그대로 돈다.
# 빌드는 메모리를 많이 쓴다(3~4GB) — 사용자가 적은 시간에. 마이그레이션은 이 스크립트가 하지 않는다(따로, 먼저).
set -euo pipefail
BASE=/srv/workon
REPO="$BASE/repo"
REL="$BASE/releases"
mkdir -p "$REL"

restart_and_check() {
  sudo systemctl restart workon
  for _ in $(seq 1 20); do
    sleep 3
    code="$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:3000/login || true)"
    [ "$code" = "200" ] && { echo "로그인 화면 응답 200 — 정상"; return 0; }
  done
  echo "로그인 화면이 200이 아닙니다 — sudo journalctl -u workon -n 100 으로 확인하세요."
  return 1
}

if [ "${1:-}" = "--rollback" ]; then
  cur="$(readlink -f "$BASE/current")"
  prev="$(ls -1dt "$REL"/*/ | sed 's:/$::' | grep -vx "$cur" | head -n 1 || true)"
  [ -n "$prev" ] || { echo "되돌릴 앞 버전이 없습니다."; exit 1; }
  ln -sfn "$prev" "$BASE/current"
  echo "되돌림: $(basename "$cur") → $(basename "$prev")"
  restart_and_check
  exit $?
fi

target="${1:-origin/main}"
git -C "$REPO" fetch --quiet origin
sha="$(git -C "$REPO" rev-parse --short=12 "$target")"
dir="$REL/$sha"

if [ ! -f "$dir/.next/BUILD_ID" ]; then
  rm -rf "$dir"
  git -C "$REPO" worktree prune
  git -C "$REPO" worktree add --quiet --detach "$dir" "$sha"
  cd "$dir"
  set -a; . /etc/workon/env; set +a      # NEXT_PUBLIC_ 값은 빌드 때 박힌다
  npm ci --no-audit --no-fund
  if ! NODE_OPTIONS=--max-old-space-size=3072 npm run build; then
    echo "빌드 실패 — 지금 버전을 그대로 둡니다."
    exit 1
  fi
fi

ln -sfn "$dir" "$BASE/current"
echo "올림: $sha"
restart_and_check

# 최근 3개만 남긴다(지금 것 제외하고 오래된 것부터)
cur="$(readlink -f "$BASE/current")"
ls -1dt "$REL"/*/ | sed 's:/$::' | grep -vx "$cur" | tail -n +3 | while read -r old; do
  git -C "$REPO" worktree remove --force "$old" || rm -rf "$old"
done
