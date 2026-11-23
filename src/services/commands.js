/**
 * [디자인 패턴] Command
 * "계획 추가", "기록 추가" 같은 사용자 요청을 execute()/undo() 를 가진 객체로 만든다.
 * CommandInvoker 가 모든 명령을 같은 방식으로 실행하므로
 *  - 실행 중 / 성공 / 실패 알림 처리 코드가 한 곳에만 있고 (실패를 성공처럼 표시하지 않음)
 *  - 되돌릴 수 있는 명령은 알림에 '되돌리기' 버튼이 붙는다.
 * 화면은 invoker.run(new AddRecordCommand(...)) 만 호출한다.
 */
import { toUserMessage } from './errorMessages.js';
import { createPlanState } from '../domain/planStates.js';

export class Command {
  constructor(label) {
    this.label = label;
  }
  async execute() {
    throw new Error('execute() 를 구현해야 합니다.');
  }
  canUndo() {
    return false;
  }
  async undo() {}
  successMessage() {
    return `${this.label} 완료`;
  }
}

export class CreatePlanCommand extends Command {
  constructor(service, input) {
    super('계획 추가');
    this.service = service;
    this.input = input;
    this.planId = null;
  }
  async execute() {
    this.planId = await this.service.createPlan(this.input);
    return this.planId;
  }
  canUndo() {
    return this.planId !== null;
  }
  async undo() {
    await this.service.deletePlan(this.planId);
  }
  successMessage() {
    return `'${this.input.title.trim()}' 계획을 추가했습니다.`;
  }
}

export class UpdatePlanCommand extends Command {
  constructor(service, planId, input) {
    super('계획 수정');
    this.service = service;
    this.planId = planId;
    this.input = input;
    this.previous = null;
  }
  async execute() {
    this.previous = await this.service.updatePlan(this.planId, this.input);
  }
  canUndo() {
    return this.previous !== null;
  }
  async undo() {
    await this.service.updatePlan(this.planId, this.previous);
  }
  successMessage() {
    return '계획을 수정했습니다.';
  }
}

export class ChangeStatusCommand extends Command {
  constructor(service, planId, nextStatus) {
    super('상태 변경');
    this.service = service;
    this.planId = planId;
    this.nextStatus = nextStatus;
  }
  async execute() {
    await this.service.changeStatus(this.planId, this.nextStatus);
  }
  successMessage() {
    return `상태를 '${createPlanState(this.nextStatus).label}'(으)로 바꿨습니다.`;
  }
}

export class DeletePlanCommand extends Command {
  constructor(service, planId) {
    super('계획 삭제');
    this.service = service;
    this.planId = planId;
  }
  async execute() {
    await this.service.deletePlan(this.planId);
  }
  successMessage() {
    return '계획을 삭제했습니다.';
  }
}

export class AddRecordCommand extends Command {
  constructor(service, planId, input) {
    super('학습 기록 추가');
    this.service = service;
    this.planId = planId;
    this.input = input;
    this.recordId = null;
  }
  async execute() {
    this.recordId = await this.service.addRecord(this.planId, this.input);
    return this.recordId;
  }
  canUndo() {
    return this.recordId !== null;
  }
  async undo() {
    await this.service.deleteRecord(this.recordId);
  }
  successMessage() {
    return `${this.input.minutes}분 학습 기록을 추가했습니다.`;
  }
}

export class DeleteRecordCommand extends Command {
  constructor(service, recordId) {
    super('학습 기록 삭제');
    this.service = service;
    this.recordId = recordId;
  }
  async execute() {
    await this.service.deleteRecord(this.recordId);
  }
  successMessage() {
    return '학습 기록을 삭제했습니다.';
  }
}

export class CommandInvoker {
  constructor(notifications) {
    this.notifications = notifications;
    this.history = [];
  }

  /** 명령 실행. 항상 { ok, result | error } 를 반환하며 예외를 밖으로 던지지 않는다 */
  async run(command) {
    try {
      const result = await command.execute();
      this.history.push(command);
      this.notifications.push({
        type: 'success',
        message: command.successMessage(),
        action: command.canUndo() ? { label: '되돌리기', run: () => this.undo(command) } : null,
      });
      return { ok: true, result };
    } catch (error) {
      this.notifications.push({ type: 'error', message: `${command.label} 실패: ${toUserMessage(error)}` });
      return { ok: false, error };
    }
  }

  async undo(command) {
    try {
      await command.undo();
      this.history = this.history.filter((c) => c !== command);
      this.notifications.push({ type: 'info', message: `'${command.label}'을(를) 되돌렸습니다.` });
      return { ok: true };
    } catch (error) {
      this.notifications.push({ type: 'error', message: `되돌리기 실패: ${toUserMessage(error)}` });
      return { ok: false, error };
    }
  }
}
