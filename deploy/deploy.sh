#!/bin/bash
# AlphaScope 오라클 서버 배포 — GitHub 최신 코드 받기 → 설치 → 빌드 → 화면 복사 → 재시작
# 화면은 nginx 가 /var/www/alphascope 의 완성본을 보낸다 — 빌드한 dist 를 거기로 복사한다.
# 오라클에서는 관리 루트의 사본 ~/projects/alphascope/scripts/deploy.sh 로 돈다. 맥에서는 관리 루트 deploy.sh 한 줄(→ npm run deploy 가 ssh 로 이 사본을 부른다).
set -e
# 자리는 deploy/paths.sh 한 곳 — 저장소 안(app/deploy/)에서 돌면 옆 파일, 관리 루트 사본(scripts/)이면 ../app/deploy/ 의 것
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
if [ -f "$HERE/paths.sh" ]; then . "$HERE/paths.sh"; else . "$HERE/../app/deploy/paths.sh"; fi
WEB_DIR="/var/www/alphascope"
SERVER_NAME="161.33.153.189"   # nginx 설정의 server_name 과 같아야 한다(확인 요청에 쓴다)
PUBLIC_PORT=8080               # nginx 설정의 listen … ssl 과 같아야 한다 — AlphaScope 주소 https://161.33.153.189:8080 (v2.61.2 · 같은 문 http 는 https 로 넘김 · 443 은 닫음)
PUBLIC_URL="https://$SERVER_NAME:$PUBLIC_PORT"
# AlphaScope pm2 프로그램 이름 — 이 둘만 다시 켠다(같은 서버의 다른 프로젝트 pm2 프로그램은 건드리지 않는다).
# deploy/ecosystem.config.cjs 의 name 과 같아야 한다(npm run deploy:test 가 확인).
PM2_APPS="alphascope-api alphascope-indicators"
cd "$APP_DIR"
START_SEC=$(date +%s)

# 화면에는 단계마다 요약만, 명령의 전체 출력은 기록 파일에(v2.94.7) — 배포 한 번에 한 파일(600) · 최근 LOG_KEEP 개만 둔다.
LOG_KEEP=10
DEPLOY_LOG="${DEPLOY_LOG_DIR:?}/deploy_$(date +%Y%m%d-%H%M%S).log"
( umask 077; mkdir -p "$DEPLOY_LOG_DIR"; : >> "$DEPLOY_LOG" )
# 이 스크립트가 만든 이름만 골라 오래된 것부터 하나씩 지운다(이름의 날짜 순서 · 다른 파일은 건드리지 않음)
ls -1 "$DEPLOY_LOG_DIR" | grep -E '^deploy_[0-9]{8}-[0-9]{6}\.log$' | sort -r | sed "1,${LOG_KEEP}d" | while read -r OLD_LOG; do
  rm -f -- "${DEPLOY_LOG_DIR:?}/${OLD_LOG:?}" || true
done
# 화면과 기록 파일에 함께 적기
say() { printf '%s\n' "$1"; printf '%s\n' "$1" >> "$DEPLOY_LOG"; }
# 실패 알림 — 기록 파일 마지막 40줄 · 경로를 화면에 보이고 그 종료 코드로 멈춘다: stop_failed <단계> <종료 코드>
stop_failed() {
  echo "⚠️ $1 실패 — 마지막 40줄:"
  tail -n 40 "$DEPLOY_LOG"
  echo "전체: $DEPLOY_LOG"
  exit "$2"
}
# 출력은 기록 파일로만 · 실패하면 stop_failed: quiet <단계> <명령…>
quiet() {
  local step="$1" rc=0
  shift
  "$@" >> "$DEPLOY_LOG" 2>&1 || rc=$?
  if [ "$rc" != "0" ]; then stop_failed "$step" "$rc"; fi
}

say "━━━ 1/6 지금 버전"
OLD=$(git rev-parse --short HEAD)
say "$(git log -1 --format='  %h  %s')"

say "━━━ 2/6 GitHub 에서 받기"
quiet "받기" git pull --ff-only origin main
NEW=$(git rev-parse --short HEAD)
if [ "$OLD" = "$NEW" ]; then
  say "  새 커밋 없음"
else
  COMMITS=$(git log --format='    %h  %s' "$OLD..$NEW")
  COMMIT_COUNT=$(( $(printf '%s\n' "$COMMITS" | wc -l) ))
  say "  받은 커밋 ${COMMIT_COUNT}개"
  printf '%s\n' "$COMMITS" >> "$DEPLOY_LOG"
  printf '%s\n' "$COMMITS" | sed -n '1,10p'
  if [ "$COMMIT_COUNT" -gt 10 ]; then echo "    … $(( COMMIT_COUNT - 10 ))개 더(기록 파일)"; fi
fi
# 실행 중인 사본(scripts/deploy.sh)은 덮어쓰지 않는다(bash 는 스크립트를 읽으면서 돌린다) — 다르면 끝에 안내만 한다.
SCRIPT_CHANGED=0
if ! cmp -s "$APP_DIR/deploy/deploy.sh" "$SCRIPTS_DIR/deploy.sh"; then SCRIPT_CHANGED=1; fi

say "━━━ 3/6 설치"
# 배포 다시 설치 줄이기(공통 구조 12절 · v2.93.1): package-lock.json 해시와 node -v 가 지난 배포(INSTALL_STAMP)와 같고
# node_modules 가 있으면 지난 설치를 그대로 쓴다. 다르면(처음 배포 포함) 다시 설치 — Node 가 바뀌었으면 네이티브 꾸러미(better-sqlite3 등)도 다시 만든다.
# 기록은 빌드가 끝난 뒤에만 쓴다(빌드가 실패한 설치를 「지난 설치」 로 남기지 않음).
lock_hash() {
  if [ ! -f package-lock.json ]; then echo "없음"
  elif command -v sha256sum >/dev/null 2>&1; then sha256sum package-lock.json | cut -d' ' -f1
  else shasum -a 256 package-lock.json | cut -d' ' -f1; fi
}
NODE_VER=$(node -v)
WANT_STAMP="$(lock_hash) $NODE_VER"
HAVE_STAMP=$(cat "$INSTALL_STAMP" 2>/dev/null || true)
do_install() {
  quiet "설치" npm install --no-audit --no-fund
  if [ "${HAVE_STAMP##* }" != "$NODE_VER" ]; then
    say "  Node 버전이 지난 설치와 달라(${HAVE_STAMP##* } → $NODE_VER) 네이티브 꾸러미를 다시 만듭니다."
    quiet "설치" npm rebuild
  fi
}
INSTALL_T0=$(date +%s)
if [ -d node_modules ] && [ -n "$HAVE_STAMP" ] && [ "$HAVE_STAMP" = "$WANT_STAMP" ]; then
  INSTALL_MODE="지난 설치 씀"
  say "  지난 설치 씀 — package-lock.json · Node($NODE_VER) 가 지난 배포와 같음"
else
  INSTALL_MODE="다시 설치함"
  do_install
fi
if [ "$OLD" != "$NEW" ] && git diff --name-only "$OLD" "$NEW" | grep -q '^python/requirements.txt$'; then
  say "  파이썬 패키지 목록이 바뀌어 다시 설치합니다."
  # pip 실행 파일 대신 python -m pip — 폴더를 옮긴 venv 는 bin/pip 의 첫 줄(옛 경로)이 깨질 수 있다(python 자체는 그대로 돈다)
  quiet "파이썬 패키지 설치" python/.venv/bin/python -m pip install -r python/requirements.txt
fi
INSTALL_SEC=$(( $(date +%s) - INSTALL_T0 ))
if [ "$INSTALL_MODE" = "다시 설치함" ]; then say "  다시 설치함 ${INSTALL_SEC}초"; fi

say "━━━ 4/6 빌드"
# 빌드가 실패하면 set -e 로 여기서 멈춘다 — 아래 복사가 일어나지 않으므로 지금 보이는 (옛) 화면이 그대로 남는다.
# 지난 설치를 가져와 쓴 빌드가 실패하면 설치가 깨졌을 수 있다 — 한 번만 다시 설치하고 다시 빌드(그래도 실패면 멈춤).
BUILD_T0=$(date +%s)
BUILD_RC=0
npm run build >> "$DEPLOY_LOG" 2>&1 || BUILD_RC=$?
if [ "$BUILD_RC" != "0" ]; then
  if [ "$INSTALL_MODE" != "지난 설치 씀" ]; then stop_failed "빌드" "$BUILD_RC"; fi
  say "  지난 설치로 빌드가 실패해 다시 설치하고 한 번 더 빌드합니다."
  INSTALL_MODE="다시 설치함(지난 설치로 빌드 실패)"
  do_install
  quiet "빌드" npm run build
fi
BUILD_SEC=$(( $(date +%s) - BUILD_T0 ))
# dist/ 를 세어 한 줄(세지 못해도 배포는 이어 간다)
BUILD_FILES=$(node -e '
const fs = require("fs"), path = require("path");
let count = 0, top = { name: "", size: -1 };
const walk = (dir) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { walk(p); continue; }
    const size = fs.statSync(p).size;
    count++;
    if (size > top.size) top = { name: e.name, size };
  }
};
walk("dist");
const size = top.size >= 1e6 ? `${(top.size / 1e6).toFixed(1)}MB` : `${Math.ceil(top.size / 1e3)}kB`;
console.log(`파일 ${count}개` + (count ? ` · 가장 큰 파일 ${top.name} ${size}` : ""));
' 2>> "$DEPLOY_LOG") || BUILD_FILES="파일 수를 세지 못함(기록 파일)"
say "  빌드 완료 ${BUILD_SEC}초 · $BUILD_FILES"
echo "$WANT_STAMP" > "$INSTALL_STAMP"

say "━━━ 5/6 화면 복사 (dist → $WEB_DIR)"
# --delete: 이번 빌드에 없는 옛 파일(이름에 해시가 붙은 js·css)을 지운다.
quiet "화면 복사" rsync -a --delete dist/ "$WEB_DIR/"
quiet "nginx 설정 확인" sudo nginx -t
quiet "nginx 다시 읽기" sudo systemctl reload nginx
say "  복사 · nginx 설정 확인 ok"

say "━━━ 6/6 재시작 (AlphaScope 두 프로그램만 · 토큰 관리는 그 코드가 바뀌었을 때만)"
# 「모두」 명령(restart all 등)은 쓰지 않는다 — 같은 서버의 다른 프로젝트까지 다시 켜진다.
ECO="$APP_DIR/deploy/ecosystem.config.cjs"   # 자리를 이 파일 위치에서 계산한다(사본을 두지 않음)
for APP in $PM2_APPS; do
  if pm2 describe "$APP" >/dev/null 2>&1; then
    quiet "재시작($APP)" pm2 restart "$APP"
  else
    say "  알림: pm2 에 $APP 이 없어 $ECO 로 켭니다."
    quiet "켜기($APP)" pm2 start "$ECO" --only "$APP"
  fi
done
# 토스 토큰 관리(toss-token)는 PM2_APPS 에 넣지 않는다 — 그 코드(tossToken/)가 바뀐 배포에서만 다시 켠다(다시 켜도 남은 토큰이 10분 넘으면 발급 0).
# pm2 에 없으면 켜지 않는다(처음 켜기는 키 파일 · .env 스위치와 함께 — deploy/README.md 「토스 토큰 관리」 순서대로).
TOKEN_APP="toss-token"
if pm2 describe "$TOKEN_APP" >/dev/null 2>&1; then
  if [ "$OLD" != "$NEW" ] && git diff --name-only "$OLD" "$NEW" | grep -q '^tossToken/'; then
    say "  토큰 관리 코드(tossToken/)가 바뀌어 $TOKEN_APP 도 다시 켭니다(pm2 설정 파일의 env 그대로 — 표시 TOSS_TOKEN_MANAGER)."
    # 이름만으로 restart 하면 pm2 에 저장된 옛 env 를 써서 표시가 빠질 수 있다 — 설정 파일 + --update-env 로 그 이름만(v2.93.2)
    quiet "재시작($TOKEN_APP)" pm2 restart "$ECO" --only "$TOKEN_APP" --update-env
  fi
else
  say "  알림: pm2 에 $TOKEN_APP 이 없습니다 — 켜지 않습니다(처음 켜기는 deploy/README.md 「토스 토큰 관리」)."
fi
# 공용 자리 안내문 — 읽는 쪽 규칙 문서를 그대로 복사한다(공용 자리가 있을 때만)
if [ -d "$COMMON_TOSS_DIR" ]; then
  install -m 600 "$APP_DIR/docs/토스토큰공유.md" "$COMMON_TOSS_DIR/README.md"
fi
sleep 3
# 상태는 AlphaScope 두 줄만 보인다(pm2 status 표는 다른 프로젝트까지 나오므로 jlist 에서 이름으로 고른다)
say "  pm2 상태:"
if PM2_LINES=$(pm2 jlist 2>> "$DEPLOY_LOG" | node -e '
const want = process.argv[1].split(" ");
let s = "";
process.stdin.on("data", (d) => (s += d)).on("end", () => {
  const list = JSON.parse(s.slice(s.indexOf("[")));
  for (const name of want) {
    const p = list.find((x) => x.name === name);
    console.log(p ? `    ${name}  ${p.pm2_env.status}  (다시 켠 횟수 ${p.pm2_env.restart_time})` : `    ${name}  ⚠️ pm2 에 없음`);
  }
});' "$PM2_APPS" 2>> "$DEPLOY_LOG"); then say "$PM2_LINES"; else say "  (pm2 상태를 읽지 못했습니다 — 'pm2 status' 로 확인하세요)"; fi

say "━━━ 확인"
if VERSION=$(curl -sf http://127.0.0.1:4000/api/version); then
  say "  API 응답: $VERSION"
else
  say "  ⚠️ API 가 아직 응답하지 않습니다. 'pm2 logs alphascope-api --lines 30' 으로 확인하세요."
fi
# --resolve: 이름은 $SERVER_NAME 그대로(인증서 확인) 두고 이 서버(127.0.0.1)로 묻는다
CODE=$(curl -s -o /dev/null -w '%{http_code}' --resolve "$SERVER_NAME:$PUBLIC_PORT:127.0.0.1" "$PUBLIC_URL/" || true)
if [ "$CODE" = "200" ]; then
  say "  화면 응답: 200"
else
  say "  ⚠️ 화면이 응답하지 않습니다(코드 $CODE · $PUBLIC_URL). 'sudo nginx -t' 와 '$WEB_DIR' 폴더 · 'bash $APP_DIR/deploy/check-https.sh'(인증서)를 확인하세요. nginx 설정이 바뀌었으면 'bash $APP_DIR/deploy/apply-nginx.sh'."
fi
# 인증서 남은 기간 한 줄(48시간 안에 끝나면 ⚠️ — 자동 갱신이 멈췄다는 뜻)
bash "$APP_DIR/deploy/check-https.sh" --short 2>&1 | tee -a "$DEPLOY_LOG" || true
if [ "$SCRIPT_CHANGED" = "1" ]; then
  say "  ⚠️ 배포 스크립트가 바뀌었습니다 — cp $APP_DIR/deploy/deploy.sh $SCRIPTS_DIR/deploy.sh"
fi
say "완료: $OLD → $NEW · $(( $(date +%s) - START_SEC ))초(설치 ${INSTALL_SEC}초 · 빌드 ${BUILD_SEC}초) · $INSTALL_MODE"
