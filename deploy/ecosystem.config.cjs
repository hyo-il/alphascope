// AlphaScope — 오라클 pm2 설정 (v2.36.1 · v2.61.3 자리를 이 파일 위치에서 계산)
// 화면은 nginx 가 완성본(dist)으로 보낸다(개발 서버 alphascope-web 없음).
// 앱 폴더 = 이 파일(app/deploy/)의 한 단계 위 — 폴더를 옮겨도 고칠 일이 없다. 배포(deploy.sh)는 이 파일을 그대로 쓴다(사본을 두지 않음).
const path = require('node:path');

const APP_DIR = path.resolve(__dirname, '..');

module.exports = {
  apps: [
    {
      name: 'alphascope-api',
      cwd: APP_DIR,
      script: 'npx',
      args: 'tsx server/index.ts',
      env: { NODE_ENV: 'production' },
      watch: false
    },
    {
      name: 'alphascope-indicators',
      cwd: path.join(APP_DIR, 'python'),
      script: path.join(APP_DIR, 'python', '.venv', 'bin', 'python'),
      args: 'indicators.py',
      interpreter: 'none'
    },
    // 토스 토큰 관리(v2.92.4) — 공용 자리(~/projects/_common/toss)에서 발급 · 갱신하는 유일한 곳. AlphaScope .env 를 읽지 않는다(키는 공용 자리 key.env).
    // 배포(deploy.sh)는 PM2_APPS 두 이름만 다시 켜고, 이것은 tossToken/ 이 바뀐 배포에서만 따로 다시 켠다(남은 토큰이 10분 넘으면 발급 0).
    // 처음 켜기 · 되돌리기: deploy/README.md 「토스 토큰 관리」
    {
      name: 'toss-token',
      cwd: APP_DIR,
      script: 'npx',
      args: 'tsx tossToken/main.ts',
      // 표시(v2.93.2) — 이것이 없거나 맥이면 tossToken/main.ts 는 발급하지 않고 바로 끝난다(tossToken/guard.ts).
      // pm2 restart 만으로는 새 env 가 들어가지 않는다 — 이 파일로 다시 켠다(deploy.sh · deploy/README.md 「토스 토큰 관리」).
      env: { TOSS_TOKEN_MANAGER: 'on' },
      watch: false
    }
  ]
};
