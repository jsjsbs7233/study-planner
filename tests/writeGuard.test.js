import { afterEach, describe, expect, it, vi } from 'vitest';
import { createWriteGuard, WRITE_ERROR } from '../src/data/writeGuard.js';
import { toUserMessage } from '../src/services/errorMessages.js';
import { CommandInvoker, Command } from '../src/services/commands.js';
import { NotificationCenter } from '../src/services/observable.js';

afterEach(() => {
  vi.useRealTimers();
});

describe('writeGuard: 오프라인·무응답 쓰기를 실패로 처리 (Issue #1)', () => {
  it('온라인이고 서버가 응답하면 결과를 그대로 돌려준다', async () => {
    const guard = createWriteGuard({ isOnline: () => true });
    await expect(guard(async () => 'doc-1')).resolves.toBe('doc-1');
  });

  it('오프라인이면 쓰기 함수를 호출하지 않고 바로 실패한다', async () => {
    const guard = createWriteGuard({ isOnline: () => false });
    const write = vi.fn(async () => 'doc-1');
    await expect(guard(write)).rejects.toMatchObject({ code: WRITE_ERROR.OFFLINE });
    expect(write).not.toHaveBeenCalled();
  });

  it('서버 응답이 제한 시간 안에 오지 않으면 실패한다 (저장 중에 멈추지 않음)', async () => {
    vi.useFakeTimers();
    const guard = createWriteGuard({ isOnline: () => true, timeoutMs: 10000 });
    const neverAcked = () => new Promise(() => {});
    const result = guard(neverAcked);
    const assertion = expect(result).rejects.toMatchObject({ code: WRITE_ERROR.TIMEOUT });
    await vi.advanceTimersByTimeAsync(10000);
    await assertion;
  });

  it('쓰기 자체의 오류(예: 권한 거절)는 그대로 전달한다', async () => {
    const guard = createWriteGuard({ isOnline: () => true });
    const denied = Object.assign(new Error('denied'), { code: 'permission-denied' });
    await expect(guard(async () => { throw denied; })).rejects.toBe(denied);
  });

  it('오프라인·무응답 오류는 사용자에게 보여줄 문장으로 바뀐다', () => {
    expect(toUserMessage({ code: WRITE_ERROR.OFFLINE })).toContain('오프라인');
    expect(toUserMessage({ code: WRITE_ERROR.TIMEOUT })).toContain('서버 응답이 없어');
  });

  it('오프라인 저장은 성공 알림 없이 실패 알림만 남긴다', async () => {
    const notifications = new NotificationCenter();
    const invoker = new CommandInvoker(notifications);
    const guard = createWriteGuard({ isOnline: () => false });

    class SaveCommand extends Command {
      async execute() {
        return guard(async () => 'doc-1');
      }
    }

    const result = await invoker.run(new SaveCommand('학습 기록 추가'));
    expect(result.ok).toBe(false);
    const types = notifications.getState().map((n) => n.type);
    expect(types).toEqual(['error']);
  });
});
