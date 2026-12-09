# 오라클 서버 운영

오라클 서버는 미리 만들어 둔 **완성본(dist)** 을 nginx 가 바로 보냅니다. API(4000)와 지표 엔진(5001)은 pm2 가 돌립니다.
**AlphaScope 주소: `https://161.33.153.189:8080`**(v2.61.2 — Let's Encrypt IP 인증서 · 아래 「주소 8080 · 443 닫기」). `http://161.33.153.189:8080` 으로 들어와도 같은 문의 https 로 넘어갑니다. 문 번호 없는 주소(443)는 접속 거절, 80번 문은 인증서 확인 경로만 보내고 나머지는 응답 없이 끊습니다. 같은 서버의 다른 프로젝트는 8081 입니다.
개발용 서버(Vite)는 인터넷에 열지 않습니다 — 자동 탐색 요청 하나로 열린 모든 화면에 「URI malformed」 오류 창이 뜨고, 소스 파일도 그대로 나갑니다.

## 배포

맥에서 관리 루트 `Alphascope/deploy.sh` 한 번입니다(환경 변수 두 개 · 05:00~22:30 KST 사이, 05:30 전후는 피합니다 — 밖이면 멈추고 `--force` 로만 넘김).

```bash
export ALPHASCOPE_DEPLOY_SSH_KEY=<열쇠 파일 경로>     # 관리 루트 secrets/Oracle-Ssh-Key/ 의 열쇠
export ALPHASCOPE_DEPLOY_HOST=<사용자@주소>
~/Documents/ClaudeCode/Work/Alphascope/deploy.sh                     # 검사 없이 바로 npm run deploy
~/Documents/ClaudeCode/Work/Alphascope/deploy.sh --dry-run           # 접속 없이 부를 명령 한 줄만
~/Documents/ClaudeCode/Work/Alphascope/deploy.sh --check             # 맥 검사(npm run check:quick)를 먼저 — 통과할 때만 배포
~/Documents/ClaudeCode/Work/Alphascope/deploy.sh --check --dry-run   # 검사 뒤 부를 명령 한 줄만(--check 는 넘기지 않음)
```

바로가기가 하는 일(코드 `npm run deploy` = `scripts/deployRemote.ts`): `ssh -i $ALPHASCOPE_DEPLOY_SSH_KEY $ALPHASCOPE_DEPLOY_HOST '~/projects/alphascope/scripts/deploy.sh'` — 지금까지 손으로 치던 한 줄과 같습니다. 접속 정보는 셸 환경 변수로만 받고 파일에 적지 않습니다. 시험 `npm run deployremote:test`.

받기 → 설치 → 빌드 → 화면을 `/var/www/alphascope` 로 복사 + nginx 다시 읽기 → pm2 `alphascope-api` · `alphascope-indicators` 재시작 → API·화면 확인 순서로 돕니다.
토스 토큰 관리 `toss-token` 은 그 코드(`tossToken/`)가 바뀐 배포에서만 다시 켭니다(아래 「토스 토큰 관리」).
빌드가 실패하면 복사하지 않으므로 예전 화면이 그대로 남습니다. 화면만 바뀌어도 이 배포가 필요합니다.
`~/projects/alphascope/scripts/deploy.sh` 는 저장소 `deploy/deploy.sh` 의 **복사본**입니다(오라클 자리는 모두 `deploy/paths.sh` 한 곳 — v2.61.3). 받은 코드에서 배포 스크립트가 바뀌었으면 끝에 「배포 스크립트가 바뀌었습니다」 가 나옵니다(돌고 있는 스크립트는 덮어쓰지 않습니다) — 그때 아래 한 줄로 바꿉니다.

```bash
cp ~/projects/alphascope/app/deploy/deploy.sh ~/projects/alphascope/scripts/deploy.sh
```

### nginx 설정이 바뀌었을 때

배포는 nginx 설정 파일(`deploy/nginx-alphascope.conf` · `deploy/nginx-alphascope-acme.conf`)을 서버에 넣지 않습니다. 설정이 바뀐 코드를 받았으면 서버에서 한 번 돌립니다.

```bash
cd ~/projects/alphascope/app && git pull --ff-only origin main && bash deploy/apply-nginx.sh
```

지금 설정 두 개를 날짜 붙은 이름으로 백업(`~/projects/alphascope/backups/nginx/alphascope.backup-…` · `alphascope-acme.backup-…` — v2.61.3 부터 nginx 폴더 밖) → 새 설정 넣기 → `nginx -t` → 적용 → 확인(https 8080 화면 · `/api/version` 200 · http 8080 → https 넘김 · 443 접속 거절 · 80 확인 파일 · 80 그 밖 끊김) → 인증서 갱신 연습 → iptables 443 규칙 지움 순서로 돌고, 끝에 「AlphaScope 주소: https://161.33.153.189:8080」 과 되돌리는 명령이 나옵니다. 인증서 · 80 확인 경로가 아직 없거나(https 로 바꾸기 전) 다른 설정 · 프로그램이 443 을 들으면 아무것도 바꾸지 않고 멈춥니다. 검사 · 확인 · 갱신 연습이 실패하면 **자동으로 백업으로 되돌리고 예전 주소를 확인하고 멈춥니다**.

### 폴더 정리 — `~/projects/alphascope/` 한 곳으로 (v2.61.3 · 한 번만)

지난 일 — 오라클은 이미 끝남 · 스크립트(`move-to-projects.sh`)와 설명은 git 기록 `57b989f` 에 있음. 자리는 지금 `deploy/paths.sh` 한 곳에서 정합니다.

### Node 24 올리기 (v2.60.9 · 한 번만)

지난 일 — 오라클은 이미 Node 24 · 스크립트(`upgrade-node24.sh`)와 설명 · 손으로 되돌리기는 git 기록 `57b989f` 에 있음.

### 주소 8080 · 443 닫기 (v2.61.2 · 한 번만)

`https://161.33.153.189` → **`https://161.33.153.189:8080`**(사용자 결정 2026-11-06). 같은 8080 에 `http://` 로 들어와도 같은 문의 https 로 넘어갑니다(nginx `error_page 497` — 「https 문에 평문 http 요청」). 문 번호 없는 주소(443)는 **접속 거절**, 80 은 인증서 확인 경로만 보내고 나머지는 **응답 없이 끊습니다**(`return 444`). 인증서는 IP 인증서라 문 번호와 상관없이 그대로 씁니다(새로 받지 않음). 앱 서버(pm2)는 다시 켜지 않습니다 — 멈추는 시간이 거의 없습니다. 배포 시간대(05:00~22:30 KST · 05:30 전후 피함) 안에.

**① 맥에서 푸시** 한 뒤 **② 서버에서**:

```bash
ssh -i ~/Documents/ClaudeCode/Work/Alphascope/secrets/Oracle-Ssh-Key/ssh-key-2026-09-19.key ubuntu@161.33.153.189
```

```bash
cd ~/projects/alphascope/app && git pull --ff-only origin main && bash deploy/apply-nginx.sh && cp ~/projects/alphascope/app/deploy/deploy.sh ~/projects/alphascope/scripts/deploy.sh && bash deploy/check-https.sh
```

`apply-nginx.sh` 가 하는 일 — ⓪ 확인(인증서 · 80 확인 경로 설정 · **다른 설정이나 프로그램이 443 을 듣지 않는지** — 들으면 지우지 않고 아무것도 바꾸지 않고 멈춤) → ① 설정 두 개(`alphascope` · `alphascope-acme`) 백업 → ② 넣기 → ③ `nginx -t` → ④ reload → ⑤ 확인(`https://161.33.153.189:8080/` · `/api/version` 200 · `http://…:8080/…` → 같은 경로 https 301 · 443 접속 거절 · 80 확인 파일 200 · 80 그 밖 끊김) → ⑥ **인증서 갱신 연습**(`sudo certbot renew --dry-run --cert-name 161.33.153.189`) → ⑦ iptables 의 443 규칙 지우고 저장(지우기 전 목록 `~/projects/alphascope/backups/https/alphascope-iptables-INPUT.backup-<날짜>.txt`). ⑤ · ⑥ 이 실패하면 **두 설정을 백업으로 되돌리고 예전 주소(`https://161.33.153.189`)가 200 인지 확인한 뒤 멈춥니다**(iptables 는 그때까지 건드리지 않음).

- 끝에 **「적용 완료 — AlphaScope 주소: https://161.33.153.189:8080 …」** 이 나오면 성공입니다.
- 갱신 연습만 따로: `sudo certbot renew --dry-run --cert-name 161.33.153.189`(스테이징 서버 · 저장 안 함).

**③ 오라클 웹 콘솔** — 보안 목록(Default Security List)의 수신 규칙에서 **TCP 443 한 줄만 지웁니다**. 80(인증서 확인) · 8080(AlphaScope) · 8081(다른 프로젝트) · 22(ssh)는 그대로 둡니다.

**④ 확인** — `https://161.33.153.189:8080` 자물쇠 · 로그인 · 차트 · 계좌 · 자산 관리 / `http://161.33.153.189:8080` 과 맥 아이콘이 https 8080 으로 열림 / `https://161.33.153.189` 는 열리지 않음 / `check-https.sh` 「결과: 괜찮음」.

**⑤ 되돌리기**(그 뒤 문제가 보일 때 — 서버 안에서. 103차(2026-11-06) 적용 때 만든 백업은 `…-20261106-120406` 두 개이고, v2.61.3 폴더 정리 뒤에는 `~/projects/alphascope/backups/nginx/` 에 있습니다 — `ls ~/projects/alphascope/backups/nginx` 로 확인):

```bash
B=~/projects/alphascope/backups/nginx
sudo cp $B/alphascope.backup-20261106-120406 /etc/nginx/sites-available/alphascope
sudo cp $B/alphascope-acme.backup-20261106-120406 /etc/nginx/sites-available/alphascope-acme
sudo nginx -t && sudo systemctl reload nginx
sudo iptables -I INPUT 6 -p tcp --dport 443 -m state --state NEW -j ACCEPT && sudo netfilter-persistent save
```

- 배포 스크립트는 지금 것(`scripts/deploy.sh`)을 그대로 둡니다 — 옛 판(v2.61.1)은 옛 자리(`~/alphascope`)를 찾아 폴더 정리 뒤에는 돌지 않습니다. 되돌린 뒤 배포 끝의 화면 확인(8080)만 ⚠️ 로 나옵니다.

- 콘솔 보안 목록에 443 을 다시 더합니다. 맥 아이콘은 관리 루트 `launcher/_backup/AlphaScope.app.20261106-2`(`https://161.33.153.189` 를 여는 것)를 `launcher/AlphaScope.app` 자리에 되돌립니다.

### https 로 바꾸기 (v2.61.1 · 한 번만 — 오라클은 이미 함 · 새 서버에서만)

`http://161.33.153.189:8080` → **`https://161.33.153.189:8080`**(Let's Encrypt IP 인증서 · 무료 · 같은 문이 https 가 되고 평문 http 는 https 로 넘어감). 근거 · 출처는 아래 「HTTPS 조사」.

**언제** — 앱 서버(pm2)는 다시 켜지 않고 nginx 만 다시 읽으므로 **멈추는 시간이 거의 없습니다**(자동매매 · 스케줄러는 그대로 돕니다). 그래도 장 밖(서버 스케줄러가 쉬는 토 15:00 ~ 일 17:00 KST 추천 — 미국 서머타임 중에는 토 14:00 ~ 일 16:00)에, 배포 시간대(05:00~22:30 KST · 05:30 전후 피함) 안에 합니다. 5~10분.

**① 오라클 웹 콘솔** — 보안 목록에 80 을 더합니다(서버 안에서는 이것을 볼 수 없어 스크립트가 물어봅니다).
☰ → 네트워킹 → 가상 클라우드 네트워크 → VCN → 서브넷 → 공용 서브넷 → 보안 목록 → Default Security List → 수신 규칙 추가:

| 소스 CIDR | IP 프로토콜 | 대상 포트 | 설명 |
|---|---|---|---|
| `0.0.0.0/0` | TCP | `80` | 인증서 확인(약 3일마다 갱신 — 늘 열어 둠) |

8080 · 8081 규칙은 그대로 둡니다(8080 은 AlphaScope https · 8081 은 다른 프로젝트). 443 은 열지 않습니다.

**② 서버에서** — 맥 터미널:

```bash
ssh -i ~/Documents/ClaudeCode/Work/Alphascope/secrets/Oracle-Ssh-Key/ssh-key-2026-09-19.key ubuntu@161.33.153.189
```

```bash
cd ~/projects/alphascope/app && git pull --ff-only origin main && ~/projects/alphascope/scripts/deploy.sh && bash deploy/setup-https.sh
```

- 배포 스크립트 사본(`scripts/deploy.sh` · 8080 확인)으로 v2.61.1 을 먼저 올립니다(끝에 「배포 스크립트가 바뀌었습니다」 가 나오면 정상 — https 가 된 뒤에 바꿉니다).
- `setup-https.sh` 가 중간에 「보안 목록에 … 더했습니까?」 를 물으면 `yes` 를 칩니다.
- 「━━━ 1/6 … 6/6」 을 지나 끝에 **「완료 — https://161.33.153.189:8080 · 인증서 만료 … · 다음 갱신 예정 …」** 이 나오면 성공입니다. 이어서:

```bash
cp ~/projects/alphascope/app/deploy/deploy.sh ~/projects/alphascope/scripts/deploy.sh
```

- 「아무것도 바꾸지 않고 멈춥니다」 — 서버 모양이 예상과 다릅니다(8080 을 다른 사이트 · 프로그램이 씀 · apt 로 깐 certbot · 이전 시도가 남음 · 콘솔에서 안 열었다고 답함 등). 주소는 8080 그대로입니다. 나온 글을 개발 대화에 붙여 주세요.
- 「되돌리기 … 되돌렸습니다 — http://161.33.153.189:8080 가 그대로 됩니다」 — 중간(Certbot 설치 · 80번 문 시험 · 인증서 받기 · 새 nginx 설정 · 갱신 연습)에 실패해 **nginx 설정 · iptables · 받은 인증서 · 이 스크립트가 깐 Certbot 을 전으로 돌린 것**입니다. ⚠️ 줄을 붙여 주세요. 보안 목록 규칙은 그대로 남습니다(지우려면 콘솔에서).
- 이미 https 면 「할 일이 없습니다」 로 끝납니다(두 번 돌려도 해가 없음).

**③ 끝난 뒤 확인**

1. 브라우저에서 `https://161.33.153.189:8080` — 주소창에 자물쇠 · 경고 없음 → 로그인 · 차트 · 계좌.
2. `http://161.33.153.189:8080` 과 맥 아이콘(`launcher/AlphaScope.app` — https 8080 을 엶)이 https 로 열린다.
3. (원하면) 브라우저 개발자 도구 → 응용 프로그램(Application) → 쿠키 `as_session` 의 **Secure** 칸이 체크(다시 로그인한 뒤 — 옛 쿠키는 그대로 쓰이다가 다음 로그인 때 바뀝니다).
4. 서버에서 `bash ~/projects/alphascope/app/deploy/check-https.sh` → 「결과: 괜찮음」. **일주일 뒤에도** 한 번 더(자동 갱신을 두 번 넘게 지난 뒤 — 만료 날짜가 뒤로 밀려 있어야 함).

**갱신이 멈춘 것을 알아채는 법** — Let's Encrypt 만료 알림 메일은 끝났습니다. ① 배포(`scripts/deploy.sh`) 끝에 「인증서: 만료 … · 48시간 넘게 남음」 한 줄(48시간 안이면 ⚠️) ② 아무 때나 `bash ~/projects/alphascope/app/deploy/check-https.sh`(인증서 · 타이머 · 마지막 갱신 기록) ③ 마지막 안전망은 브라우저의 「안전하지 않음」 경고(HSTS 를 넣지 않아 경고를 넘겨 들어가 고칠 수 있음). 손으로 갱신: `sudo certbot renew --cert-name 161.33.153.189`.

**④ 되돌리기**(https 가 된 뒤 며칠 지나 문제가 보일 때 — 서버 안에서. `<날짜>` 는 `ls ~/projects/alphascope/backups/https`):

```bash
B=~/projects/alphascope/backups/https/alphascope-https-backup-<날짜>
sudo cp "$B/alphascope.conf" /etc/nginx/sites-available/alphascope
sudo rm -f /etc/nginx/sites-enabled/alphascope-acme /etc/nginx/sites-available/alphascope-acme
sudo nginx -t && sudo systemctl reload nginx
# 배포 스크립트는 지금 것(scripts/deploy.sh)을 그대로 둔다 — 옛 판(fe034fe)은 옛 자리(~/alphascope)를 찾아 폴더 정리(v2.61.3) 뒤에는 돌지 않는다
```

- 이것으로 `http://161.33.153.189:8080` 이 예전처럼 열립니다(멈춤 없음). 인증서 · Certbot · 80 문은 남아도 해가 없습니다 — 다 지우려면 이어서 `sudo certbot delete --cert-name 161.33.153.189 && sudo snap remove certbot && sudo rm -f /usr/local/bin/certbot` · `sudo iptables -D INPUT -p tcp --dport 80 -m state --state NEW -j ACCEPT && sudo netfilter-persistent save` · 콘솔 보안 목록의 80 규칙 삭제.
- 맥 아이콘은 관리 루트 `launcher/_backup/AlphaScope.app.20261106`(`http://…:8080` 을 여는 옛것)을 `launcher/AlphaScope.app` 자리에 되돌립니다.

### 같은 서버에 다른 프로젝트가 있을 때

배포는 **AlphaScope 두 프로그램(`alphascope-api` · `alphascope-indicators`)만** 다시 켭니다 — `pm2 restart all` 같은 「모두」 명령은 쓰지 않으므로 다른 프로젝트의 pm2 프로그램은 그대로 돕니다. 둘 가운데 하나가 pm2 에 없으면 `ecosystem.config.cjs` 로 그 이름만 켜고 알립니다. 끝의 pm2 상태도 AlphaScope 두 줄만 보입니다. 다른 프로젝트의 pm2 설정 · nginx 설정 파일은 AlphaScope 것(`ecosystem.config.cjs` · `/etc/nginx/sites-available/alphascope`)과 **따로** 두고, 문은 AlphaScope 8080(https · 같은 문 http 는 https 로 넘김) · 80(인증서 확인 — `sites-available/alphascope-acme`) · 다른 프로젝트 8081 로 나눕니다(443 은 아무도 듣지 않음). `sudo nginx -t` · `reload` 는 모든 사이트에 함께 걸리므로, 다른 사이트 설정이 틀려 있으면 AlphaScope 배포도 `nginx -t` 에서 멈춥니다(화면 복사는 이미 끝난 뒤 — pm2 는 다시 켜지지 않음).

## 토스 토큰 관리 (v2.92.4)

토스 토큰은 **키당 하나만 유효**합니다. 두 곳이 따로 발급하면 서로의 토큰을 끊습니다. 그래서 오라클에서는 **토큰 관리 프로세스 `toss-token`(pm2) 하나만 발급 · 갱신**하고, AlphaScope 는 스위치 `TOSS_TOKEN_SOURCE=file` 로 공용 자리 `~/projects/_common/toss/token.json` 을 **읽기만** 합니다.

- 규칙(파일 형식 · 401 때 다시 받기 요청 · 꺼졌을 때)은 `docs/토스토큰공유.md`에 있습니다. 배포할 때 공용 자리의 `README.md` 로도 복사됩니다.
- 맥 개발 · 시험은 스위치가 없어 지금처럼 스스로 발급합니다.
- 배포(`deploy.sh`)는 지금처럼 AlphaScope 두 이름만 다시 켭니다. `toss-token` 은 그 코드(`tossToken/`)가 바뀐 배포에서만 따로 다시 켭니다. 다시 켜도 남은 토큰이 10분 넘으면 발급하지 않습니다.
- pm2 에 `toss-token` 이 없으면 배포는 켜지 않고 「알림」 한 줄만 남깁니다. 처음 켜기는 아래 순서대로 합니다.

### 처음 켜기 (한 번만)

- **언제**: 평일 **16:00 ~ 22:00 KST**. 국내 정규장(09:00 ~ 15:30 KST)과 미국 정규장(09:30 ~ 16:00 ET — 12월은 23:30 ~ 06:00 KST · 서머타임 때는 22:30 ~ 05:00 KST · `server/marketHours.ts`)이 모두 닫힌 때이고, 배포 시간대(05:00 ~ 22:30 KST) 안입니다. 주말도 됩니다.
- **값을 화면에 찍지 않습니다**: `cat` · `less` 로 `.env` · `key.env` · `token.json` 을 열지 않습니다. 아래 명령은 이름 · 개수 · 권한만 보여 줍니다.
- ① · ② · ④ ~ ⑧ 은 **오라클에 접속한 상태에서** 칩니다. ③ 만 맥에서 칩니다.

① 공용 자리를 만듭니다(700).

```bash
mkdir -p ~/projects/_common/toss && chmod 700 ~/projects/_common/toss && stat -c '%a %n' ~/projects/_common/toss
```

② AlphaScope `.env` 의 토스 키 줄을 **값을 찍지 않고** `key.env`(600)로 복사합니다. 나오는 것은 칸 이름(2 ~ 3개)과 권한 `600` 뿐입니다.

```bash
( umask 077; grep -E '^(TOSS_CLIENT_ID|TOSS_CLIENT_SECRET|TOSS_BASE_URL)=' ~/projects/alphascope/app/.env > ~/projects/_common/toss/key.env ) && chmod 600 ~/projects/_common/toss/key.env && cut -d= -f1 ~/projects/_common/toss/key.env && stat -c '%a' ~/projects/_common/toss/key.env
```

③ 맥에서 코드를 배포합니다(위 「배포」 — `Alphascope/deploy.sh`).
- 이때는 스위치가 아직 없어 AlphaScope 는 예전처럼 스스로 발급합니다.
- 끝에 「알림: pm2 에 toss-token 이 없습니다」 가 나오면 맞습니다.
- 「배포 스크립트가 바뀌었습니다」 가 나오면 그 `cp` 한 줄도 칩니다.

④ AlphaScope `.env` 에 스위치 한 줄을 넣습니다. 이미 있으면 그 줄만 고칩니다. 마지막 숫자 `1` 이 나오면 됩니다.

```bash
F=~/projects/alphascope/app/.env; if grep -q '^TOSS_TOKEN_SOURCE=' "$F"; then sed -i 's/^TOSS_TOKEN_SOURCE=.*/TOSS_TOKEN_SOURCE=file/' "$F"; else [ -n "$(tail -c1 "$F")" ] && echo >> "$F"; echo 'TOSS_TOKEN_SOURCE=file' >> "$F"; fi; grep -c '^TOSS_TOKEN_SOURCE=file$' "$F"
```

⑤ · ⑥ 토큰 관리를 켜고, `token.json` 이 생기면 **바로** AlphaScope API 를 다시 켭니다. 이 둘은 한 줄로 칩니다.
- 관리 프로세스가 발급하는 순간 AlphaScope 의 옛 토큰은 끊깁니다. 그래서 사이를 짧게 둡니다.
- 20초 안에 `token.json` 이 안 생기면 API 를 다시 켜지 않고 멈춥니다. 그때는 `pm2 logs toss-token --lines 30` 을 봅니다. 키 파일 권한 · 이름이 틀렸거나 발급 실패 종류가 나옵니다.

```bash
pm2 start ~/projects/alphascope/app/deploy/ecosystem.config.cjs --only toss-token && for i in $(seq 1 20); do [ -f ~/projects/_common/toss/token.json ] && break; sleep 1; done; stat -c '%a %n' ~/projects/_common/toss/token.json && pm2 restart alphascope-api
```

⑦ 확인합니다.
- 확인 줄이 「결과: 정상」 이어야 합니다. pm2 online · 마지막 살핌 2분 안 · `token.json` 600 · 만료까지 남은 분을 봅니다.
- API 로그에 401 이 되풀이되지 않아야 합니다. 「공용 토큰을 쓰지 못합니다」 가 이어져도 안 됩니다.
- 앱 「계좌 설정」 → 「증권사 연결」 의 토스증권 API 가 「실시간 연결됨」 이어야 합니다(「연결 실패 — …」 · 「모의 데이터」 가 아니어야 함).

```bash
bash ~/projects/alphascope/app/deploy/check-toss-token.sh
pm2 logs alphascope-api --lines 50 --nostream | grep -cE ' 401|공용 토큰' ; pm2 logs toss-token --lines 20 --nostream
```

⑧ pm2 목록을 저장합니다. 서버를 다시 켜도 `toss-token` 이 함께 켜집니다.

```bash
pm2 save
```

- **⑤ 와 ⑥ 사이에 AlphaScope 가 401 을 받아 스스로 다시 발급했다면**: 이번에는 관리 프로세스의 토큰이 끊깁니다.
  - 그래도 ⑥ 뒤에는 저절로 풀립니다. 읽기 모드 AlphaScope 가 401 을 받으면 `refresh.request` 를 남깁니다.
  - 관리 프로세스는 마지막 발급 1분 뒤부터 다시 발급합니다. 그 1분 동안은 토스 요청이 「연결 실패」 일 수 있습니다.
- **오라클에 남은 ussample 파일**(토큰 관리 ① 에서 지운 점검 도구의 기록)도 이때 지웁니다.

```bash
rm -f ~/projects/alphascope/data/us-close.jsonl ~/projects/alphascope/data/.toss-token.json ~/projects/alphascope/data/cron.log && ls -la ~/projects/alphascope/data
```

### 되돌리기

스위치 줄을 지우고 API 를 다시 켜면 AlphaScope 가 다시 스스로 발급합니다. 그 바로 뒤에 토큰 관리를 멈추고 저장합니다. 한 줄로 칩니다.

```bash
sed -i '/^TOSS_TOKEN_SOURCE=/d' ~/projects/alphascope/app/.env && pm2 restart alphascope-api && pm2 stop toss-token && pm2 save
```

- 공용 자리(`~/projects/_common/toss/`)는 그대로 둬도 해가 없습니다. 읽는 곳이 없습니다.
- 아래 「나중에」 로 `.env` 의 키 줄을 이미 지웠다면, 되돌리기 **앞에** 키 줄을 공용 자리에서 다시 붙입니다.

```bash
F=~/projects/alphascope/app/.env; [ -n "$(tail -c1 "$F")" ] && echo >> "$F"; grep -E '^(TOSS_CLIENT_ID|TOSS_CLIENT_SECRET)=' ~/projects/_common/toss/key.env >> "$F"; grep -cE '^(TOSS_CLIENT_ID|TOSS_CLIENT_SECRET)=' "$F"
```

### 나중에 — AlphaScope `.env` 의 토스 키 지우기 (며칠 문제없이 돈 뒤)

키는 공용 자리 `key.env` 에만 두고, AlphaScope 쪽에서는 지웁니다.
- 읽기 모드는 키가 없어도 모의 모드가 되지 않습니다.
- 지우는 것은 `TOSS_CLIENT_ID` · `TOSS_CLIENT_SECRET` 두 줄입니다.
- `TOSS_BASE_URL` 줄은 남깁니다. 비밀값이 아니고, AlphaScope 가 토스 주소로 씁니다(`src/services/toss/httpClient.ts`).
- 마지막 숫자가 `0` 이면 됩니다.

```bash
F=~/projects/alphascope/app/.env; sed -i -E '/^(TOSS_CLIENT_ID|TOSS_CLIENT_SECRET)=/d' "$F"; grep -cE '^(TOSS_CLIENT_ID|TOSS_CLIENT_SECRET)=' "$F"; pm2 restart alphascope-api
```

## 테스트 데이터 지우기 (v2.92.4 · 한 번)

실제 테스트(2026-10-19 ~ 12-09)의 기록을 지우고 계좌를 처음 상태로 돌립니다(사용자 결정 12-09 — 나중에 쓰지 않을 데이터는 모두 지움).
- **지우는 것**(줄만 · 표는 그대로):
  - 모의 계좌의 주문 · 체결 · 보유 · 입출금 · 날마다 기록(`paper_orders` · `paper_trades` · `paper_positions` · `paper_cash_flows` · `paper_snapshots`)
  - 매수 판단 기록 · 다시 계산 기록(`buy_judgments` · `buy_judgment_rechecks` · `buy_judgment_recheck_days`)
  - AI 검증 기록(`ai_checks` · `ai_check_uses`)
  - 자동매매 「최근 판단」 · 판단 날짜 · 손절 날짜 · 트레일링 최고가 · 하루 손실 기록(`gemini_settings` 의 `autoTrading.*` 키 다섯)
- **바꾸는 것**: 계좌마다 앱 [초기화]와 같게(현금 = 초기 자금 · 보유 0) · 자동매매는 모두 [끄기](규칙 · 종목 · 비중 등 설정은 그대로)
- **남기는 것**: 계좌 · 매매 규칙 · 관심 목록 · 자산 관리 · 앱 설정 · 로그인 · 시세 · 캐시 · 오늘 시황 · Gemini 분석 · 백테스트 · 매수 판단 「매일 기록」 설정
- 명령은 `DB_PATH` 를 **앞에 직접** 적어야 돕니다(`.env` 에서 읽지 않음). 출력은 표 이름 · 줄 수 · 계좌 수뿐입니다(금액 · 종목 · 가격 없음).
- **언제**: 배포 시간대(05:00 ~ 22:30 KST) 안, 미국 정규장(12월 23:30 ~ 06:00 KST) 밖. API 가 몇 분 멈춥니다.
- 모두 **오라클에 접속한 상태에서** 칩니다.

① 백업을 손으로 한 번 만듭니다. 마지막 줄이 「완료 — …alphascope_YYYYMMDD.db … integrity_check ok」 여야 합니다(「실패」 면 멈춥니다).

```bash
bash ~/projects/alphascope/app/deploy/backup-db.sh
```

② API 를 멈춥니다(지표 엔진은 DB 를 쓰지 않아 그대로 둡니다).

```bash
pm2 stop alphascope-api
```

③ 보기만 — 지울 줄 수 표가 나옵니다(바꾸지 않음). 첫 줄 `DB:` 가 `/home/…/projects/alphascope/app/db/alphascope.db` 인지 봅니다.

```bash
cd ~/projects/alphascope/app && DB_PATH=db/alphascope.db npm run -s testdata:clear
```

④ 지웁니다(한 트랜잭션 — 중간에 실패하면 바뀐 것 없음). 남은 줄이 모두 `0` · `계좌 0개`, 마지막 줄이 「계좌 3개 · 자동매매 켬 0개 · 현금 = 초기 자금 3개」 여야 합니다.

```bash
cd ~/projects/alphascope/app && DB_PATH=db/alphascope.db npm run -s testdata:clear -- --yes
```

⑤ API 를 다시 켜고 pm2 목록을 저장합니다.

```bash
pm2 start alphascope-api && pm2 save
```

⑥ 앱 「계좌 관리」 에서 계좌 3개가 초기 자금 그대로 · 보유 0 · 자동매매 「꺼짐」 인지 봅니다(브라우저 Cmd + Shift + R).

### 되돌리기 (① 의 백업으로)

API 를 멈추고, 지금 DB 와 WAL 파일(`-wal` · `-shm`)을 `.before-restore` 로 옮긴 뒤 백업을 DB 자리로 복사하고 다시 켭니다. `YYYYMMDD` 는 ① 의 날짜로 바꿉니다(`ls ~/projects/alphascope/backups/db/`).
- WAL 파일을 남겨 두면 옛 WAL 이 백업 위에 덮여 DB 가 깨질 수 있어 함께 옮깁니다. 백업 파일은 한 파일(WAL 없음)입니다.

```bash
pm2 stop alphascope-api && cd ~/projects/alphascope/app/db && for f in alphascope.db alphascope.db-wal alphascope.db-shm; do [ -f "$f" ] && mv "$f" "$f.before-restore"; done; cp ~/projects/alphascope/backups/db/alphascope_YYYYMMDD.db alphascope.db && pm2 start alphascope-api && pm2 save
```

- 잘 돌면 며칠 뒤 `.before-restore` 파일 셋을 지웁니다(`cd ~/projects/alphascope/app/db && rm -f alphascope.db.before-restore alphascope.db-wal.before-restore alphascope.db-shm.before-restore`).
- 이 명령(`scripts/clearTestData_v2_92_4.ts` · `testdata:clear`)은 다음 코드 정리 차수에서 지웁니다.

## 로그인 비밀번호

비밀번호는 서버에서만 정합니다. **정하기 전에는 앱이 잠겨 있습니다**(모든 API 503 — 의도된 동작).

```bash
ssh -i ~/Documents/ClaudeCode/Work/Alphascope/secrets/Oracle-Ssh-Key/ssh-key-2026-09-19.key ubuntu@161.33.153.189
cd ~/projects/alphascope/app && npm run auth:set-password
```

비밀번호를 잊었을 때도 같은 명령을 다시 돌립니다. 바꾸면 모든 기기의 로그인이 끊깁니다.
기기 하나만 끊으려면 앱의 「설정 > 앱 기능 설정 > 로그인된 기기」 에서 [로그아웃] 을 누릅니다.


## 처음 서버를 완성본 방식으로 바꿀 때 (한 번만 — 이미 했음)

지난 일 — 스크립트(`switch-to-static.sh`)와 순서는 git 기록 `57b989f` 에 있음.

## 되돌리기

- **nginx 설정을 바꾼 뒤 문제가 생기면**: `apply-nginx.sh` 는 검사 · 확인이 실패하면 스스로 되돌립니다. 적용된 뒤에 되돌리려면 그때 남긴 백업을 넣습니다(이름은 `ls /etc/nginx/sites-available/` 로 확인).

  ```bash
  sudo cp /etc/nginx/sites-available/alphascope.backup-<날짜> /etc/nginx/sites-available/alphascope && sudo nginx -t && sudo systemctl reload nginx
  ```

- 옛 Vite 시절(80번)로 되돌리기 — 지난 일 · 지금은 쓰지 않음(스크립트 `rollback-to-vite.sh` 는 git 기록 `57b989f` 에 있음).

## 자주 생길 일

| 보이는 것 | 뜻 | 할 일 |
|---|---|---|
| 403 Forbidden | nginx 가 화면 폴더를 못 읽는다 | `ls -ld /var/www/alphascope` 로 권한 확인 → `sudo chmod 755 /var/www/alphascope`(화면 폴더를 홈 폴더 `~/projects/alphascope/app/dist` 에 두지 않는다) |
| 502 Bad Gateway (로그인·데이터가 안 뜸) | API 서버가 꺼져 있다 | `pm2 logs alphascope-api --lines 30` 으로 이유 확인 → `pm2 restart alphascope-api` |
| 모든 화면이 잠겨 있다(503) | 비밀번호를 아직 정하지 않았다 | 위 「로그인 비밀번호」 |
| 배포했는데 화면이 옛날 것 | 브라우저가 예전 화면을 들고 있다 | 새로고침(맥 `Cmd+Shift+R`, 윈도 `Ctrl+F5`) — 앱 위에 「서버가 옛 버전」 띠가 보이면 반대로 서버 배포가 덜 된 것이다 |

| 「오늘 시황」 수집 상태에 뉴스 · 시장 데이터 실패 | 오라클에서 RSS(연합뉴스 · 매일경제 · 전자신문 · CNBC · MarketWatch · 연준) · 미국 재무부(미 2년물) · yfinance 가 막혔거나 그 사이트가 죽었다 | 화면 「수집 상태 보기」 에 곳마다 실패 이유가 보인다. 한 곳만 실패면 나머지로 만든다(국내 4곳이 다 실패하면 SBS 경제로 대신). 오래 막히면 `curl -sI <주소>` 로 오라클에서 닿는지 확인 · `pm2 logs alphascope-api --lines 50 \| grep market-brief` |
| 「오늘 시황」 이 아침에 안 생김 | 07:05 무렵 서버가 꺼져 있었거나(13시 전에 켜지면 보충) · 자동 실행 중 재시작됐다(그날은 다시 안 만듦 — Gemini 두 번 쓰기 방지) · `MARKET_BRIEF_ENABLED=false` | 화면 「시황 분석」 으로 만든다. 07:00~07:20 에는 배포를 피한다 |

진단 리포트 파일은 서버의 `~/projects/alphascope/app/reports/` 에 쌓입니다.

### 실적일 날짜 (v2.59.1)

실적 발표일을 그 종목 시장의 현지 날짜로 자르게 고쳤습니다(전에는 UTC 날짜 — 국내 아침 발표가 하루 이르게 될 수 있었다). **이미 저장된 날짜는 배포 다음 실적일 갱신(하루 1번 — 서버가 켜지고 90초 뒤 · 6시간마다 「오늘(KST) 받았나」 확인)부터 맞는 날짜로 바뀝니다.** 따로 DB 를 고치지 않습니다. 기업정보 화면의 실적일은 그 종목 기업정보 캐시(24시간)가 새로 받아질 때 바뀝니다. 2026-10-30 맥에서 본 영향 목록은 0종목(지금 yfinance 의 국내 시각은 15:00 · 19:59 KST 라 UTC 로도 같은 날)입니다.

### 오늘 시황 스위치 (v2.59.0)

- `MARKET_BRIEF_ENABLED`(기본 켬) — 평일 06:55 KST 뒤 첫 10분 확인(07:05 무렵)에 오전판을 자동으로 만든다. `false` 면 자동만 끄고 「시황 분석」 버튼(횟수 제한 없음)은 그대로.
- `GEMINI_BRIEF_MODEL`(기본 비움 = `GEMINI_MODEL`) — 오늘 시황만 다른 Gemini 모델로. 브리핑 1번 = Gemini 1번(실패하면 1번만 다시 · 429 면 다시 하지 않음).
- 자동 한 번에 RSS 8곳(대체 소스는 첫 후보가 안 되면 다음 후보) · 미국 재무부 1~2번 · 지표 엔진(yfinance 지수 13종 + 60일 안 실적 종목의 전망치 — 종목당 4번, 엔진이 6시간 캐시).

### 자산 관리 시트 가격 스위치 (v2.65.0)

- `ASSET_PRICE_WRITE_ENABLED`(**기본 꺼짐** — 값이 정확히 `true` 일 때만 켬) — 설정 창 「시트 가격」 의 [시트 가격을 토스로 바꾸기] · [되돌리기] 와, 토스로 바꾼 뒤 장이 열린 동안 10초마다 바뀐 가격 · 환율만 시트 「티커」 에 쓰는 일. `ASSET_SYNC_ENABLED` 도 켜져 있어야 한다.
- **오라클에서만 켠다**(맥 사용자 서버가 같은 시트에 함께 쓰면 겹친다). 오라클에 **접속한 상태에서** 한 줄(이미 있으면 그 줄만 `true` 로 고치고, 없으면 끝에 더함 → AlphaScope 두 이름만 다시 켬):

```bash
F=~/projects/alphascope/app/.env; if grep -q '^ASSET_PRICE_WRITE_ENABLED=' "$F"; then sed -i 's/^ASSET_PRICE_WRITE_ENABLED=.*/ASSET_PRICE_WRITE_ENABLED=true/' "$F"; else [ -n "$(tail -c1 "$F")" ] && echo >> "$F"; echo 'ASSET_PRICE_WRITE_ENABLED=true' >> "$F"; fi; grep -c '^ASSET_PRICE_WRITE_ENABLED=true$' "$F"; pm2 restart alphascope-api && pm2 restart alphascope-indicators
```

- 확인: `pm2 logs alphascope-api --lines 50 --nostream | grep '시트 가격'` 에 「시트 가격 쓰기를 하지 않습니다」 가 **없어야** 한다(꺼져 있으면 서버가 켜질 때 이 줄을 남긴다). 끄려면 그 줄을 `false` 로 고치고 같은 두 이름을 다시 켠다(시트는 그때 모양 그대로 — 먼저 [되돌리기] 를 누른다).
- 부담: 토스 시세 10초에 1번 · 환율 60초에 1번 · 구글 쓰기 10초에 1번 이하(바뀐 칸이 없거나 두 시장이 닫히면 0) · 쓰기 전 줄 코드 확인 읽기 1번.

## 점검 도구

- 자산 시트 점검(`asset:check-sheet`) — 읽기만(쓰기 0) · `--sheet` 가 없으면 `.env` 의 `ASSET_SHEET_ID`. 마지막 줄이 「✅ 연결해도 됩니다」 인지 본다(「❌」 이면 그 위의 칸을 고치고 다시). 시트 ID 는 구글 시트 주소 `https://docs.google.com/spreadsheets/d/<여기>/edit` 의 `<여기>` 부분이다. 시트는 오라클에만 연결돼 있어 **오라클에 접속한 상태에서** 친다:

```bash
cd ~/projects/alphascope/app && npm run -s asset:check-sheet
```

  - 끝의 8번 「적립식 투자」 탭 모양(v2.78.0 · 다음 차수 계좌 · 종목별 구매 목록 준비 — 읽기 3번 · 칸 주소 · 개수 · 칸 지도만, 금액 · 비율 · 이름은 나오지 않음)은 연결 판단에 넣지 않는 알림이다. 필요하면 8번 줄만 Claude 에게 붙여 준다.
  - 연결한 시트 ID 를 바꾸면 서버가 켜질 때 한 번 정리한다(하루 기록 · 옛 시트 백업을 보관표로 — 로그 「[asset] 시트가 바뀜」). 바꾸기 전에 「시트 가격」 [되돌리기] 를 먼저 누른다.

### 오늘 시황 소스 점검 (`marketbrief:sources`)

오늘 시황이 받는 뉴스 RSS · 해외 대체 소스 후보(MarketWatch → 미국 연준 보도자료) · 미국 2년물 금리 출처(미국 재무부)가 **오라클에서** 열리는지 봅니다.
각 소스 · 후보를 **1번씩** 열어 표를 찍습니다 — 앱 DB 를 열지 않고 Gemini · 토스를 부르지 않습니다. 미2년물은 지표 엔진 가상환경의 파이썬(`python/.venv`)으로 엽니다:

```bash
cd ~/projects/alphascope/app && npm run -s marketbrief:sources
```

「묶음 | 후보 | HTTP | 걸린 시간 | 받은 건수/값」 표와 「N곳 중 M곳 받음」 한 줄이 나옵니다. 뉴스 칸은 「N건 · 72시간 안 N건 · 최신 날짜」 — 72시간 안 0건인 소스는 묵은 피드입니다(오늘 시황은 72시간 넘은 글을 빼고 씁니다). 표를 개발 대화에 붙이면 다음 차수에서 후보를 정합니다. 1분 남짓 걸릴 수 있습니다(막힌 곳은 15초 제한).

### 미국 매수 판단 다시 계산 결과 (`recheck:report`)

서버가 미국 거래일 20:45 ET 뒤(한국 다음 날 09:45 · 11-02 부터 10:45) 매수 판단을 최종 일봉으로 한 번 더 계산해 16:30 기록과 달라진 것만 남깁니다(v2.58.0).
결과는 **오라클에 들어가서** 봅니다(앱 DB 를 읽기 전용으로 엽니다 — 쓰지 않고 토스도 부르지 않습니다):

```bash
cd ~/projects/alphascope/app && npm run -s recheck:report
```

「다시 계산 N건 · 달라짐 M건(action 바뀜 a · code 바뀜 b · 점수만 바뀜 c)」 · 달라진 줄 표 · 한 줄 결론이 나옵니다. 기간만 보려면 `npm run -s recheck:report -- --from 2026-11-02 --to 2026-11-06`. 끄려면 `.env` 에 `BUYJUDGE_RECHECK_ENABLED=false` 를 넣고 pm2 를 다시 켭니다.

### 오늘 시황 「예상 방향」 채점 보고 (`brief:score-report`)

오늘 시황 「오늘 예상 방향」 채점(`market_brief_scores` — 코스피 · S&P500)을 대상마다 셉니다(v2.70.1). **오라클에 들어가서** 봅니다(앱 DB 를 읽기 전용으로 엽니다 — 쓰지 않고 토스 · 지표 엔진 · Gemini 를 부르지 않습니다):

```bash
cd ~/projects/alphascope/app && npm run -s brief:score-report
```

대상별 채점한 날 · 맞음 / 틀림 / 채점 못 함(최근 30일 — 브리핑 보관 기간) · 예상 방향별 · 확신별 맞은 비율 · 실제 등락률 크기(0.3% 미만 · 0.3~0.5 · 0.5~1 · 1% 넘음) · 보합 기준을 ±0.3 · ±0.5 · ±0.7 · ±1.0% 로 바꿨다면의 맞은 비율(저장하지 않음)과 한 줄 결론이 나옵니다. 기간만 보려면 `-- --from YYYY-MM-DD --to YYYY-MM-DD`.

### 계좌 자동매매 테스트 결과 보고 (`autotrade:report`)

모든 모의 계좌의 자동매매 결과를 계좌마다 한 줄 + 합계로 봅니다(v2.70.1). **오라클에 들어가서** 봅니다(읽기 전용 — 쓰지 않고 토스 · Gemini 를 부르지 않으며 주문을 내지 않습니다 · 금액 · 수량 · 가격은 찍지 않고 손익은 %):

```bash
cd ~/projects/alphascope/app && npm run -s autotrade:report
```

계좌 · 규칙 · AI 검증 켬/끔 · 시작일 · 거래일 · 산 · 판 · 보유 종목 수 · 수익률 · 같은 기간 기준 지수(SPY · KODEX 200) · 「못 산 이유」 별 횟수 · 「사도 됨」 인데 사지 않은 날과 까닭 · 같은 규칙 · 같은 종목의 AI 켬/끔 계좌 견주기와 한 줄 결론이 나옵니다. 계좌의 판단 기록은 그날 하루치만 남아, 지난 날 「못 산 이유」 는 매수 판단 기록(같은 `judgeOnClose`)에서 그 계좌의 규칙 · 종목 줄로 셉니다(매수 판단 목록에 없는 종목은 「덮은 종목」 칸에 빠짐으로 보입니다). 기간만 보려면 `-- --from YYYY-MM-DD --to YYYY-MM-DD`.

## HTTPS 조사 (v2.61.1 · 2026-11-06 · 공식 자료만)

IP 주소(`161.33.153.189`)에 Let's Encrypt 인증서를 받아 https 로 여는 방법을 공식 자료로 확인한 결과입니다(인증서 대상은 IP 라 문 번호와 상관없음 — 지금 주소는 `https://161.33.153.189:8080`). 「모름」 은 공식 자료에서 확인하지 못한 것입니다.

| 물음 | 결과 | 출처 |
|---|---|---|
| IP 인증서를 받을 수 있나 | 됩니다(IPv4 · IPv6). **`shortlived` 프로필만** — 수명 160시간(약 6일). `classic` · `tlsserver` 프로필은 도메인만 | [6일 · IP 인증서 정식 제공(2026-01-15)](https://letsencrypt.org/2026/01/15/6day-and-ip-general-availability) · [프로필 문서](https://letsencrypt.org/docs/profiles/)(shortlived 「Identifier Types: DNS, IP」 · Validity 160 hours) |
| 확인 방식 | **HTTP-01**(80번 문에서만) · **TLS-ALPN-01**(443번 문) 이 IP 에 됩니다. **DNS-01 은 IP 에 안 됩니다** | [Challenge Types](https://letsencrypt.org/docs/challenge-types/) — 「HTTP-01 … can only be done on port 80 … can be used to validate IP Addresses」 · 「DNS-01 … cannot be used to validate IP Addresses」 · 「TLS-ALPN-01 … on port 443 … can be used to validate IP Addresses」 |
| 클라이언트 | **Certbot 5.4 이상**(`--ip-address` 는 5.3 · webroot 로 IP 는 5.4 · `--preferred-profile` 는 4.0). nginx · apache 설치 기능(`--nginx`)은 IP 를 아직 못 함 → **`certonly --webroot` 로 받기만** 하고 nginx 설정은 `/etc/letsencrypt/live/<IP>/fullchain.pem` · `privkey.pem` 을 직접 가리키고, 갱신 뒤 다시 읽게 `--deploy-hook` | [Certbot 의 6일 · IP 인증서(2026-03-11)](https://letsencrypt.org/2026/03/11/shorter-certs-certbot) |
| `--required-profile` | 「프로필을 못 주면 기본 프로필로 넘어가지 않고 실패」 — IP 인증서는 shortlived 밖에 안 되므로 이것을 씁니다 | [Certbot 사용 설명](https://eff-certbot.readthedocs.io/en/stable/using.html)(CLI 도움말) |
| Certbot 이 TLS-ALPN-01 을 하나 | Certbot 문서에는 http-01 · dns-01 만 나옵니다 → **이 서버에서는 HTTP-01(80번 문)** | 위 Certbot 사용 설명 |
| 설치 | Certbot 공식 안내 = **snap**(`sudo snap install --classic certbot` · `ln -s /snap/bin/certbot /usr/local/bin/certbot`) · apt 로 깐 certbot 이 있으면 먼저 지우라고 함. 우분투 apt 의 certbot 은 24.04 = 2.9.0 · 26.04 = 4.0.0 으로 **5.4 미만이라 쓸 수 없음**. snap 지금 판 = 5.9.0(2026-10-29) | [Certbot 설치 안내(nginx · snap)](https://certbot.eff.org/instructions?ws=nginx&os=snap) · [Ubuntu 패키지](https://packages.ubuntu.com/search?keywords=certbot&searchon=names&exact=1) · [snapcraft certbot](https://snapcraft.io/certbot) |
| snap 이 ARM(arm64)에 있나 | **모름**(snapcraft 페이지가 아키텍처를 보여 주지 않음) → 스크립트가 설치에 실패하면 아무것도 바꾸지 않은 채 멈춥니다 | — |
| nginx 를 멈추나 | 멈추지 않습니다 — webroot 방식은 돌고 있는 웹 서버가 `/.well-known/acme-challenge/` 파일을 보내게 함(standalone 은 80 을 쓰는 서버를 멈춰야 해서 쓰지 않음). webroot 는 숨은 폴더를 보낼 수 있어야 함 | 위 Certbot 글 · 사용 설명 |
| 자동 갱신 주기 | snap 은 **systemd 타이머**를 함께 깜(`systemctl list-timers` 로 확인). Certbot 은 하루 2번 `certbot renew` 를 돌리는 방식 · **수명 10일 이하 인증서는 수명의 1/2 이 남으면 갱신**(6일 인증서 = 받은 지 약 3.3일 뒤) | 위 설치 안내 · 사용 설명 「As of Certbot 4.0.0 … For certificates with a lifetime of 10 days or less, that threshold is 1/2」 |
| 실패하면 몇 번 다시 하나 | 따로 「다시 시도」 는 없고 **다음 타이머(약 12시간 뒤)에 또 함** → 만료까지 남은 약 80시간 동안 6번쯤 기회. ARI(서버가 갱신 시각을 알려 주는 것)를 Certbot 이 쓰는지는 **모름** | 위 사용 설명(타이머 · 1/2) — 횟수는 그 둘로 셈 |
| 갱신 뒤 nginx | `--deploy-hook "systemctl reload nginx"` — **갱신에 성공했을 때만** 돎(설정은 갱신 설정 파일에 남음) | 위 Certbot 글 · 사용 설명 「--deploy-hook … only after a successful renewal」 |
| 갱신 연습 | `certbot renew --dry-run`(스테이징 서버 · 저장 안 함) · 처음 받기 전에 `--staging` / `--dry-run` 으로 시험 | 위 설치 안내 · Certbot 글 |
| 만료 알림 메일 | Let's Encrypt 만료 알림 메일은 **2025-06-04 에 끝남** → 메일로 알 수 없음 | [만료 알림 종료](https://letsencrypt.org/2025/06/26/expiration-notification-service-has-ended) |
| 열어 둘 문 | HTTP-01 은 **80** 이 늘 열려 있어야 함(6일 인증서를 약 3일마다 갱신 — 잠깐 여는 것은 맞지 않음). 확인 요청이 넘김(리다이렉트)을 따라가긴 하지만 **80 · 443 으로만** 감 → 80 은 확인 경로만 보내고(넘기지 않음) 나머지는 끊습니다(`return 444`). https 는 8080 · 443 은 닫음 | Challenge Types(「only to ports 80 or 443」) |
| TLS 설정 | Mozilla 권장 **intermediate**(지침 6.0): TLSv1.2 · TLSv1.3 · ECDHE + AES-GCM / CHACHA20 6개 · 서버 순서 우선 안 함. 곡선 목록의 `X25519MLKEM768` 은 OpenSSL 3.5 가 있어야 해서 넣지 않음(우분투 nginx 가 그보다 옛 OpenSSL 이면 `nginx -t` 실패). OCSP 스테이플링은 하지 않음 — shortlived 인증서는 폐기 정보가 없음(프로필 문서). **HSTS 는 넣지 않음** — 6일 인증서 갱신이 한 번 늦으면 브라우저가 「그래도 계속」 을 막음 | [Mozilla 지침 latest.json](https://ssl-config.mozilla.org/guidelines/latest.json) · 프로필 문서 |
| 서버 방화벽(iptables) | 11-03 과 같은 방식: `sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport <문> -j ACCEPT` → `sudo netfilter-persistent save` | 관리 루트 `docs/reference/oracle-setup-guide.html` Phase 4 ④ |
| 오라클 보안 목록 | 웹 콘솔에서 사용자가 **80** 수신 규칙을 더함(8080 은 이미 열림 · 443 은 지움)(서버 안에서는 열렸는지 알 수 없음 → 스크립트가 물어봄) | 같은 가이드 Phase 4 ①~③ |

결정: **Certbot(snap) + webroot(HTTP-01, 80번 문) + `--required-profile shortlived` + `--ip-address 161.33.153.189`** · 80 을 늘 엶 · https 는 8080(같은 문 http → https · `error_page 497`) · 443 은 닫음(v2.61.2). 유료 · 도메인 · 다른 웹 서버는 필요 없음.
갱신 실패 알아채기(이 앱에서 할 수 있는 가장 간단한 것): `deploy/check-https.sh` 한 줄(남은 시간 · 타이머 · 마지막 갱신 기록) · 배포(`scripts/deploy.sh`) 끝에 남은 시간 한 줄(48시간 미만이면 ⚠️) · 마지막 안전망은 브라우저 경고. 앱 화면에 띄우는 것은 앱 코드를 바꿔야 해서 넣지 않음.

## 이 폴더의 파일

| 파일 | 하는 일 |
|---|---|
| `nginx-alphascope.conf` | nginx 설정 — **8080 https**(Let's Encrypt IP 인증서 · TLS Mozilla intermediate · HSTS 없음 · 같은 문 평문 http → `error_page 497` 로 https 301) · 443 블록 없음 · 화면은 `/var/www/alphascope`(`/assets/` 1년 캐시 · `index.html` 캐시 안 함), `/api/` 는 127.0.0.1:4000(`Host $http_host` — 문 번호까지 넘겨야 로그인 · 저장이 403 이 아니다 · `X-Forwarded-Proto` — 로그인 쿠키 Secure) |
| `nginx-alphascope-acme.conf` | 80번 문 — 인증서 확인 경로(`/var/www/letsencrypt`)만 보내고 나머지는 끊음(`return 444`) · `setup-https.sh` 가 `sites-available/alphascope-acme` 로 처음 넣고, 바뀌면 `apply-nginx.sh` 가 넣음 |
| `setup-https.sh` | https 로 바꾸기(손으로 한 번 · 위 「https 로 바꾸기」) — 상태가 예상과 다르면 아무것도 바꾸지 않고 멈춤 · Certbot(snap) · iptables 80 · 인증서 · 새 nginx · 자동 갱신 확인 · 실패하면 nginx · iptables · 인증서 · Certbot 을 전으로 |
| `check-https.sh` | 인증서 상태 보기(바꾸지 않음) — 만료 · 48시간 경고 · 갱신 타이머 · 마지막 갱신 기록. `--short` 한 줄은 배포 끝에서 |
| `apply-nginx.sh` | nginx 설정 두 개가 바뀌었을 때 손으로 한 번 — (인증서 · 80 확인 경로가 없거나 다른 설정 · 프로그램이 443 을 들으면 멈춤) 백업 · 넣기 · 검사 · 적용 · 확인(https 8080 · http → https · 443 거절 · 80 확인 파일 · 80 끊김) · 갱신 연습 · iptables 443 지움 · 실패하면 되돌리고 예전 주소 확인 |
| `paths.sh` | 오라클 자리 한 곳(v2.61.3) — `~/projects/alphascope/` 아래 `app` · `secrets` · `scripts` · `backups` · `data` · 토스 토큰 공용 자리 `COMMON_TOSS_DIR`(`~/projects/_common/toss`). 배포 스크립트들이 맨 위에서 읽는다(경로를 파일마다 적지 않음) |
| `ecosystem.config.cjs` | pm2 설정 — api·indicators 두 개(개발 서버 없음) + 토스 토큰 관리 `toss-token`(v2.92.4 · 위 「토스 토큰 관리」) · cwd · venv 는 이 파일 자리(`app/deploy/`)에서 계산 · 배포가 이 파일을 그대로 씀 |
| `backup-db.sh` · `backup-db.cjs` | 주간 DB 백업(crontab 일요일 03:00 → `scripts/backup.sh` → 이것) — SQLite 온라인 백업(WAL 이어도 온전) · `integrity_check` · 실패하면 사본 지움 · 성공했을 때만 30일 넘은 것 지움 · 로그 `backups/db/backup.log` |
| `deploy.sh` | 배포 스크립트 — `~/projects/alphascope/scripts/deploy.sh` 로 복사되어 쓰인다 · pm2 는 AlphaScope 두 이름만(`PM2_APPS` — `ecosystem.config.cjs` 에서 `toss-token` 을 뺀 것과 같게 · `npm run deploy:test`) · `toss-token` 은 `tossToken/` 이 바뀐 배포에서만 다시 켬(pm2 에 없으면 켜지 않음) · 공용 자리가 있으면 `docs/토스토큰공유.md` 를 그 `README.md`(600)로 복사 |
| `check-toss-token.sh` | 토스 토큰 관리 확인(바꾸지 않음 · 값 0) — pm2 `toss-token` 상태 · `status.json` 마지막 살핌 2분 안 · 이어진 발급 실패 · `token.json` 권한 600 · 만료까지 남은 분 · 어긋나면 ⚠️ 와 종료 1 |
