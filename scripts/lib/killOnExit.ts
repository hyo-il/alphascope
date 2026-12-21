/**
 * 따로 띄운 시험 서버(`detached` — 제 무리의 우두머리)를 이 시험이 끝날 때 함께 끈다(v2.94.6).
 * `browserStepGuard` 가 시간 초과로 `process.exit` 하면 `finally` 의 서버 끄기를 지나치고, 무리가 달라 `check:all` 의 무리째 끄기에도 걸리지 않아 서버가 남았다.
 */
import type { ChildProcess } from 'node:child_process';

export function killOnExit(child: ChildProcess): void {
  process.on('exit', () => {
    if (!child.pid || child.exitCode !== null || child.signalCode !== null) return;
    try {
      process.kill(-child.pid, 'SIGTERM');
    } catch {
      /* 이미 꺼짐 */
    }
  });
}
