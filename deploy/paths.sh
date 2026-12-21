# AlphaScope — 오라클 자리 한 곳 (v2.61.3). 배포 스크립트들이 맨 위에서 이 파일을 읽는다(`. paths.sh`) — 경로를 파일마다 따로 적지 않는다.
#
#   ~/projects/
#   ├── _common/                 여러 프로젝트가 같이 쓰는 것
#   │   └── toss/                COMMON_TOSS_DIR — 토스 토큰 공용 자리(700 · 파일 600 · 토큰 관리 프로세스 toss-token · docs/토스토큰공유.md)
#   └── alphascope/              관리 루트 PROJECT_DIR
#       ├── app/                 APP_DIR — 저장소(git) · DB 는 app/db/
#       ├── secrets/             SECRETS_DIR (700 · 파일 600)
#       ├── scripts/             SCRIPTS_DIR — deploy.sh(저장소 deploy/deploy.sh 의 사본) · backup.sh · setpw.sh
#       ├── backups/             BACKUP_DIR — db/ · node24/ · https/ · nginx/ · deploy/(배포 전체 출력 · 최근 10개 · v2.94.7)
#       ├── install-stamp        INSTALL_STAMP — 지난 배포 설치의 「package-lock.json 해시 · node -v」 한 줄(같으면 다음 배포가 설치를 건너뜀 · v2.93.1)
#       └── data/                DATA_DIR — 점검 도구 기록 자리(지금 쓰는 도구 없음)
#
# 시험(deploy:test)만 HOME · APP_DIR 을 임시 폴더로 바꾼다.
PROJECTS_ROOT="$HOME/projects"
PROJECT_DIR="$PROJECTS_ROOT/alphascope"
APP_DIR="${APP_DIR:-$PROJECT_DIR/app}"
SECRETS_DIR="$PROJECT_DIR/secrets"
SCRIPTS_DIR="$PROJECT_DIR/scripts"
BACKUP_DIR="$PROJECT_DIR/backups"
DEPLOY_LOG_DIR="$BACKUP_DIR/deploy"   # 배포 한 번에 기록 파일 하나 deploy_<날짜-시각>.log — deploy.sh 가 쓰고 오래된 것을 지움
DATA_DIR="$PROJECT_DIR/data"
COMMON_TOSS_DIR="$PROJECTS_ROOT/_common/toss"   # tossToken/files.ts commonDir() 의 기본값과 같아야 한다(tossauthfile:test)
INSTALL_STAMP="$PROJECT_DIR/install-stamp"   # 배포 다시 설치 줄이기(공통 구조 12절) — deploy.sh 가 읽고 씀
