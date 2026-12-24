import { formatDateTime } from '../../utils/dateFormat';
import Button from '../ui/Button';
import { ICON_SM } from '../ui/icon';
import { CircleCheck, TriangleAlert } from 'lucide-react';
import WarnIcon from '../ui/WarnIcon';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { InlineSpinner } from '../common/LoadingOverlay';
import { SkeletonTable } from '../common/SkeletonLoader';
import Badge from '../ui/Badge';
import PageTitle from '../ui/PageTitle';
import { LIST_TABLE_ROW, TABLE_NAME_COL, TABLE_NUM_COL, ROW_BUTTON_H, NAV_CURRENT, TOUCH_WRAP_GAP, TABLE_HEAD } from '../ui/tokens';
// 키 문자열을 여기에 다시 적지 않는다 — 옛 키만 지워 '비우기' 가 동작하지 않던 원인이다.
import { RECENT_KEY, WATCHLIST_KEYS } from '../../hooks/useWatchlist';
import { CHANGELOG } from '../../data/changelog';
import { modal, toast } from '../../store/uiStore';
import { AUTH_REQUIRED_EVENT } from '../../hooks/useAuth';
import { useLayoutMode, useTouchScreen } from '../../hooks/useLayoutMode';

/** 로그인 기기 처음에 보이는 수(테마 9-4 · 9-3 P8 · 사용자 결정 2026-11-27) — [더 보기] 로 나머지 · 모든 크기 */
const FIRST_DEVICES = 5;

interface Props {
  isMock: boolean;
  engineDown: boolean;
  /**
   * 어느 설정 화면인지.
   * - `account` 계좌 연결(토스 API·모의투자)
   * - `app` 앱 기능(지표 엔진·저장 데이터·조작)
   *
   * 한 화면에 다 두면 "어디서 키를 넣더라" 를 스크롤로 찾게 된다.
   */
  section: 'account' | 'app';
}

interface Health {
  ok: boolean;
  mock: boolean;
  /** 토스 API 에 실제로 닿는지 — 키가 있어도 IP 차단이면 false */
  toss?: boolean;
  tossError?: string | null;
  indicatorEngine: boolean;
  time: string;
}

/** 설정 · 상태 확인 화면 — 무엇이 연결돼 있고 무엇이 저장돼 있는지 한눈에 보여 준다. */
import BuyJudgeRetention from '../swing/BuyJudgeRetention';
import HomePageSetting from '../settings/HomePageSetting';
import ScrollTable from '../ui/ScrollTable';
import LoadError from '../ui/LoadError';

export default function Settings({ isMock, engineDown, section }: Props) {
  const touchScreen = useTouchScreen();
  const desk = useLayoutMode() === 'desk';
  /** 1280 이상 — 오른쪽에 보이는 묶음(처음 = 서비스 상태 · 기억하지 않음) */
  const [group, setGroup] = useState('status');
  const [health, setHealth] = useState<Health | null>(null);
  /**
   * 상태 확인이 끝났는지 — 응답 전에 "연결 실패·중지됨·응답 없음" 을 그리면
   * 멀쩡한 서버가 고장처럼 보인다. 확인 중에는 줄마다 「확인 중…」 만.
   */
  const [checking, setChecking] = useState(true);
  const [cleared, setCleared] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/health')
      .then((res) => res.json())
      .then(setHealth)
      .catch(() => setHealth(null))
      .finally(() => setChecking(false));
  }, []);

  const row = (label: string, ok: boolean, detail: string) => (
    <div className="flex items-center justify-between border-b border-border/60 py-2">
      <span className="text-sm text-text-secondary">{label}</span>
      {checking ? (
        <span className="inline-flex items-center gap-1.5 text-xs text-text-muted">
          <InlineSpinner /> 확인 중…
        </span>
      ) : (
        <span className={`inline-flex items-center gap-1 text-xs ${ok ? 'text-bullish' : 'text-warning'}`}>
          {ok ? <CircleCheck {...ICON_SM} /> : <TriangleAlert {...ICON_SM} />} {detail}
        </span>
      )}
    </div>
  );

  const clearStorage = (keys: readonly string[], label: string) => {
    for (const key of keys) localStorage.removeItem(key);
    setCleared(`${label}을(를) 비웠습니다. 새로고침하면 반영됩니다.`);
  };

  const updatedAt = health && (
    <p className="pt-2 text-caption text-text-muted">
      마지막 확인: {formatDateTime(health.time)}
    </p>
  );

  if (section === 'account') {
    return (
      <div className="h-full overflow-y-auto p-4">
        <PageTitle className="mb-4 text-base font-semibold">계좌 설정</PageTitle>

        <section className="mb-6 max-w-2xl">
          <h3 className="mb-1 text-xs font-medium text-text-secondary">증권사 연결</h3>
          {/* 키가 있다고 연결된 것은 아니다 — 실제 토큰 발급 결과로 판정한다. */}
          {row(
            '토스증권 API',
            !isMock && (health?.toss ?? false),
            isMock
              ? '모의 데이터 (서버 설정에서 연결 정보를 넣으면 실시간)'
              : health?.toss
                ? '실시간 연결됨'
                : `연결 실패 — 캐시된 데이터로 동작 중${health?.tossError ? ` (${health.tossError})` : ''}`,
          )}
          {updatedAt}
          <p className="mt-2 text-caption leading-relaxed text-text-muted">
            토스 연결 정보(아이디 · 비밀 키)는 서버 설정에서만 읽습니다. 브라우저에는
            키가 내려가지 않으므로 이 화면에서 입력받지 않습니다.
          </p>
        </section>

        <section className="max-w-2xl">
          <h3 className="mb-1.5 text-xs font-medium text-text-secondary">모의투자 계좌</h3>
          <p className="text-caption leading-relaxed text-text-muted">
            계좌 만들기·초기 자금·초기화는 <b>계좌</b> 메뉴(계좌 관리)의 「모의투자」 탭 안에 있습니다.
            설정에 또 두면 같은 조작이 두 곳이 됩니다.
          </p>
        </section>

        <p className="mt-6 text-caption text-text-muted">
          <WarnIcon />이 앱이 제공하는 모든 분석은 참고용이며 투자 조언이 아닙니다.
        </p>
        <AppVersion />
      </div>
    );
  }

  /** 앱 기능 설정 묶음 — 폰 · 패드는 위에서 아래로 모두(v2.88.0 그대로) · 1280 이상은 왼쪽 목록에서 하나를 골라 오른쪽에(v2.90.0 · 테마 9-3 P8) */
  const groups: { id: string; label: string; body: ReactNode }[] = [
    {
      id: 'status',
      label: '서비스 상태',
      body: (
        <>
          {row(
            '지표 엔진 (Python)',
            !engineDown && (health?.indicatorEngine ?? false),
            health?.indicatorEngine ? '실행 중 · 포트 5001' : '중지됨 — 서버에서 다시 켭니다',
          )}
          {row('API 서버', health?.ok ?? false, health?.ok ? '실행 중 · 포트 4000' : '응답 없음')}
          {updatedAt}
        </>
      ),
    },
    { id: 'home', label: '홈 화면', body: <HomePageSetting /> },
    {
      id: 'data',
      label: '저장된 데이터',
      body: (
        <>
          <div className={`flex gap-2 phone:flex-wrap ${TOUCH_WRAP_GAP}`}>
            <Button variant="secondary" size="md"
              onClick={() => clearStorage(WATCHLIST_KEYS, '관심 목록')}>
              관심 목록 캐시 삭제
            </Button>
            <Button variant="secondary" size="md"
              onClick={() => clearStorage([RECENT_KEY], '최근 조회')}>
              최근 조회 캐시 삭제
            </Button>
          </div>
          {cleared && <p className="mt-2 text-caption text-text-muted">{cleared}</p>}
          <p className="mt-2 text-caption text-text-muted">
            관심 목록과 최근 조회는 <b>서버에 저장</b>되고 이 브라우저에는 캐시만 남습니다 —
            위 버튼은 이 브라우저의 캐시를 삭제합니다(서버 목록은 그대로). 캔들·기업정보 캐시와
            분석 히스토리는 서버 저장소에 있습니다.
          </p>
        </>
      ),
    },
    { id: 'retention', label: '매수 판단 기록 보관 기간', body: <BuyJudgeRetention /> },
    { id: 'login', label: '로그인', body: <AuthSection /> },
    {
      id: 'keys',
      // 손가락 화면(테마 9-1 R9)은 휠 · 드래그 · 키 · 오른쪽 클릭 줄을 숨기고 손가락으로도 쓰는 줄만
      label: touchScreen ? '조작' : '단축키 · 조작',
      body: (
        <ul className="space-y-1 text-xs text-text-muted">
          {!touchScreen && (
            <>
              <li>· 휠: 커서 위치 기준 확대/축소</li>
              <li>· 드래그: 차트 좌우 이동</li>
              <li>· Esc: 드로잉 도구 해제 · Delete: 선택한 드로잉 삭제</li>
              <li>· 드로잉 우클릭: 삭제 메뉴 · 드로잉 클릭: 삭제 버튼</li>
            </>
          )}
          <li>· 관심 목록 설정 버튼: 폴더 · 순서 · 삭제 관리</li>
          {!touchScreen && <li>· 차트 하단 탭 경계 드래그: 높이 조절 · 더블클릭: 기본 높이</li>}
        </ul>
      ),
    },
  ];
  const notice = (
    <p className="mt-6 text-caption text-text-muted">
      <WarnIcon />이 앱이 제공하는 모든 분석은 참고용이며 투자 조언이 아닙니다.
    </p>
  );

  if (desk) {
    const picked = groups.find((g) => g.id === group) ?? groups[0];
    return (
      <div className="flex h-full min-h-0">
        {/* 왼쪽 묶음 목록 200 — 고른 줄 = `NAV_CURRENT`(바탕 elevated · 앞 막대 3 × 24 · 굵게 — 테마 10절 · 메뉴와 같은 표시) · 화면 안에서만 바꿈(서버 요청 · 주소 없음) */}
        <nav aria-label="앱 기능 설정 묶음" className="w-[200px] shrink-0 space-y-0.5 overflow-y-auto border-r border-border p-2">
          {groups.map((g) => (
            <button
              key={g.id}
              type="button"
              aria-current={g.id === picked.id ? 'true' : undefined}
              onClick={() => setGroup(g.id)}
              className={`flex ${ROW_BUTTON_H.settingsNav} w-full items-center rounded-lg px-3 py-1.5 text-left text-sm leading-snug transition-colors ${
                g.id === picked.id ? NAV_CURRENT : 'text-text-secondary hover:bg-bg-tertiary hover:text-text-primary'
              }`}
            >
              {g.label}
            </button>
          ))}
        </nav>
        <div className="min-w-0 flex-1 overflow-y-auto p-4">
          <PageTitle className="mb-4 text-base font-semibold">앱 기능 설정</PageTitle>
          <section data-testid={`settings-group-${picked.id}`} className="max-w-2xl">
            <h3 className="mb-1.5 text-sm font-medium text-text-primary">{picked.label}</h3>
            {picked.body}
          </section>
          {notice}
          <AppVersion />
        </div>
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto p-4">
      <PageTitle className="mb-4 text-base font-semibold">앱 기능 설정</PageTitle>

      {groups.map((g, i) => (
        <section key={g.id} className={i === groups.length - 1 ? 'max-w-2xl' : 'mb-6 max-w-2xl'}>
          <h3 className={`${g.id === 'status' ? 'mb-1' : 'mb-1.5'} text-xs font-medium text-text-secondary`}>{g.label}</h3>
          {g.body}
        </section>
      ))}

      {notice}
      <AppVersion />
    </div>
  );
}

/** 지금 돌고 있는 버전 — 업데이트 내역의 맨 앞 항목이 곧 현재 버전이다 */
function AppVersion() {
  return (
    <p className="mt-2 text-caption text-text-muted">
      AlphaScope {CHANGELOG[0]?.version ?? ''}
    </p>
  );
}

/** `GET /api/auth/sessions` 한 줄 — 토큰·해시 전체는 오지 않는다(식별값 = 해시 앞 12자) */
interface LoginSession {
  id: string;
  device: string;
  createdAt: string;
  lastSeenAt: string;
  current: boolean;
}

/**
 * 로그인 — 「로그인된 기기」 표(기기마다 로그아웃) + 모든 기기에서 로그아웃.
 *
 * 비밀번호를 바꾸는 명령(`npm run auth:set-password`)도 세션을 전부 끊지만,
 * 서버에 들어가지 않고 끊고 싶을 때가 있다 (PC 방에서 쓴 것 같을 때 등). 한 대만 끊으려면 표의 [로그아웃].
 */
function AuthSection() {
  /** 처음 5대 + [더 보기](받은 목록을 화면에서만 나눔 — 요청 · 로그아웃 동작은 그대로 · 폰 · 패드 v2.88.0 · 1280 이상 v2.90.0 테마 9-3 P8) */
  const [showAll, setShowAll] = useState(false);
  /** null = 아직 응답 전(스켈레톤) · 'error' = 못 읽음 */
  const [sessions, setSessions] = useState<LoginSession[] | 'error' | null>(null);
  const [busy, setBusy] = useState(false);
  /** 로그아웃 중인 줄 */
  const [removing, setRemoving] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/sessions');
      if (!res.ok) throw new Error(String(res.status));
      const body = (await res.json()) as { sessions?: LoginSession[] };
      setSessions(body.sessions ?? []);
    } catch {
      setSessions((prev) => (Array.isArray(prev) ? prev : 'error'));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const logoutOne = (s: LoginSession) =>
    modal.confirm({
      title: `${s.device} 로그아웃`,
      message: s.current ? '이 기기의 로그인을 끊습니다.\n지금 보고 있는 이 창이라 로그인 화면으로 돌아갑니다.' : '이 기기의 로그인을 끊습니다.',
      confirmText: '로그아웃',
      onConfirm: async () => {
        setRemoving(s.id);
        try {
          const res = await fetch(`/api/auth/sessions/${encodeURIComponent(s.id)}`, { method: 'DELETE' }).catch(() => null);
          // 이미 끊긴 기기(404)는 목록만 새로 그린다
          if (!res?.ok && res?.status !== 404) {
            const body = (await res?.json().catch(() => ({}))) as { error?: string } | undefined;
            toast.error('로그아웃하지 못했습니다', body?.error ?? (res ? `요청 실패 (${res.status})` : '서버에 연결하지 못했습니다'));
            return;
          }
          if (s.current) {
            // 이 기기 세션을 지웠다 — 로그인 화면으로
            window.dispatchEvent(new Event(AUTH_REQUIRED_EVENT));
            return;
          }
          // 지운 줄은 바로 뺀다 — 다시 읽기가 실패해도 끊긴 기기가 표에 남지 않게
          setSessions((prev) => (Array.isArray(prev) ? prev.filter((x) => x.id !== s.id) : prev));
          await load();
        } finally {
          setRemoving(null);
        }
      },
    });

  const logoutAll = () =>
    modal.confirm({
      title: '모든 기기에서 로그아웃',
      message:
        '지금 로그인된 모든 기기의 세션을 끊습니다.\n이 창도 로그인 화면으로 돌아갑니다.',
      confirmText: '로그아웃',
      onConfirm: async () => {
        setBusy(true);
        try {
          const res = await fetch('/api/auth/logout-all', { method: 'POST' }).catch(() => null);
          // ⚠️ 실패하면 다른 기기의 세션은 그대로다 — 이 창만 로그인 화면으로 보내면 끊긴 것처럼 보인다
          if (!res?.ok) {
            const body = (await res?.json().catch(() => ({}))) as { error?: string } | undefined;
            toast.error('다른 기기를 로그아웃하지 못했습니다', body?.error ?? (res ? `요청 실패 (${res.status})` : '서버에 연결하지 못했습니다'));
            return;
          }
          // 다음 요청이 401 을 받으면 fetch 래퍼가 로그인 화면으로 돌린다.
          window.dispatchEvent(new Event(AUTH_REQUIRED_EVENT));
        } finally {
          setBusy(false);
        }
      },
    });

  return (
    <div data-check="login-devices">
      <h4 className="mb-1 text-caption text-text-muted">로그인된 기기</h4>
      {sessions === null ? (
        <SkeletonTable rows={2} columns={4} />
      ) : sessions === 'error' ? (
        <LoadError className="py-2" onRetry={() => { setSessions(null); void load(); }}>
          로그인된 기기 목록을 불러오지 못했습니다.
        </LoadError>
      ) : sessions.length === 0 ? (
        <p className="py-2 text-xs text-text-muted">로그인된 기기가 없습니다.</p>
      ) : (
        <ScrollTable>
        <table className="w-full text-left text-xs">
          <thead className={TABLE_HEAD}>
            <tr className="border-b border-bg-tertiary">
              <th className={`${TABLE_NAME_COL} py-2 pr-4 font-normal`}>기기</th>
              <th className={`${TABLE_NUM_COL} py-2 pr-6 text-right font-normal`}>처음 로그인</th>
              <th className={`${TABLE_NUM_COL} py-2 pr-6 text-right font-normal`}>마지막 사용</th>
              <th className={`${TABLE_NUM_COL} py-2 font-normal`} aria-label="로그아웃" />
            </tr>
          </thead>
          <tbody>
            {(!showAll ? sessions.slice(0, FIRST_DEVICES) : sessions).map((s) => (
              <tr key={s.id} className={`border-b border-bg-tertiary last:border-b-0 ${LIST_TABLE_ROW}`}>
                <td className="pr-4">
                  <span className="inline-flex items-center gap-2 whitespace-nowrap">
                    {s.device}
                    {s.current && <Badge>이 기기</Badge>}
                  </span>
                </td>
                <td className={`${TABLE_NUM_COL} pr-6 text-right tabular-nums text-text-secondary`}>{formatDateTime(s.createdAt)}</td>
                <td className={`${TABLE_NUM_COL} pr-6 text-right tabular-nums text-text-secondary`}>{formatDateTime(s.lastSeenAt)}</td>
                <td className={`${TABLE_NUM_COL} text-right`}>
                  {/* 음수 여백(design:lint 허용 목록): 글자형 버튼의 안쪽 여백만큼 밀어 글자 끝을 표 오른쪽 끝에 맞춘다 */}
                  <Button variant="ghost" size="sm" className="-mr-2.5" busy={removing === s.id} disabled={removing !== null || busy} onClick={() => logoutOne(s)}>
                    로그아웃
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </ScrollTable>
      )}
      {!showAll && Array.isArray(sessions) && sessions.length > FIRST_DEVICES && (
        <Button variant="secondary" size="md" className="mt-2 w-full" data-testid="devices-more" onClick={() => setShowAll(true)}>
          더 보기 ({sessions.length - FIRST_DEVICES}대)
        </Button>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-3">
        {/* 음수 여백(design:lint 허용 목록): 글자 시작을 표 왼쪽 끝에 맞춘다(글자형 버튼 안쪽 여백 px-3) */}
        <Button variant="ghost" size="md" className="-ml-3" busy={busy} disabled={removing !== null} onClick={logoutAll}>
          모든 기기에서 로그아웃
        </Button>
      </div>
      <p className="mt-2 text-caption text-text-muted">
        비밀번호는 서버 설정에서만 바꿉니다. 바꾸면 모든 기기의 로그인이 끊깁니다.
      </p>
    </div>
  );
}
