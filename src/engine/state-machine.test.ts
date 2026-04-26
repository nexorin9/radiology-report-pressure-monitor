/**
 * 检查状态机引擎 - 单元测试
 */

import { StateMachine } from './state-machine';
import { CheckStatus, CheckType, Stage } from '../models/types';

describe('StateMachine', () => {
  // 辅助函数：创建测试用检查记录
  function createRecord(overrides: Partial<any> = {}): any {
    const now = new Date();
    return {
      id: 'TEST-001',
      checkType: CheckType.CT,
      status: CheckStatus.Pending,
      appointmentTime: new Date(now.getTime() - 120 * 60 * 1000), // 2小时前
      checkInTime: undefined,
      examinationStartTime: undefined,
      examinationEndTime: undefined,
      reportWriteStartTime: undefined,
      reportSubmitTime: undefined,
      reviewStartTime: undefined,
      signOffTime: undefined,
      ...overrides
    };
  }

  describe('determineCurrentStatus', () => {
    it('应返回 Pending 当只有预约时间', () => {
      const record = createRecord();
      const status = StateMachine.determineCurrentStatus(record);
      expect(status).toBe(CheckStatus.Pending);
    });

    it('应返回 Examining 当有报到时间和检查开始时间', () => {
      const now = new Date();
      const record = createRecord({
        checkInTime: new Date(now.getTime() - 30 * 60 * 1000),
        examinationStartTime: new Date(now.getTime() - 20 * 60 * 1000)
      });
      const status = StateMachine.determineCurrentStatus(record);
      expect(status).toBe(CheckStatus.Examining);
    });

    it('应返回 Reporting 当有撰报告开始时间', () => {
      const now = new Date();
      const record = createRecord({
        checkInTime: new Date(now.getTime() - 60 * 60 * 1000),
        examinationStartTime: new Date(now.getTime() - 50 * 60 * 1000),
        examinationEndTime: new Date(now.getTime() - 40 * 60 * 1000),
        reportWriteStartTime: new Date(now.getTime() - 30 * 60 * 1000)
      });
      const status = StateMachine.determineCurrentStatus(record);
      expect(status).toBe(CheckStatus.Reporting);
    });

    it('应返回 Reviewing 当有审核开始时间', () => {
      const now = new Date();
      const record = createRecord({
        checkInTime: new Date(now.getTime() - 90 * 60 * 1000),
        examinationStartTime: new Date(now.getTime() - 80 * 60 * 1000),
        examinationEndTime: new Date(now.getTime() - 60 * 60 * 1000),
        reportWriteStartTime: new Date(now.getTime() - 50 * 60 * 1000),
        reportSubmitTime: new Date(now.getTime() - 40 * 60 * 1000),
        reviewStartTime: new Date(now.getTime() - 30 * 60 * 1000)
      });
      const status = StateMachine.determineCurrentStatus(record);
      expect(status).toBe(CheckStatus.Reviewing);
    });

    it('应返回 Signed 当有回签时间', () => {
      const now = new Date();
      const record = createRecord({
        checkInTime: new Date(now.getTime() - 120 * 60 * 1000),
        examinationStartTime: new Date(now.getTime() - 110 * 60 * 1000),
        examinationEndTime: new Date(now.getTime() - 90 * 60 * 1000),
        reportWriteStartTime: new Date(now.getTime() - 80 * 60 * 1000),
        reportSubmitTime: new Date(now.getTime() - 60 * 60 * 1000),
        reviewStartTime: new Date(now.getTime() - 50 * 60 * 1000),
        signOffTime: new Date(now.getTime() - 40 * 60 * 1000)
      });
      const status = StateMachine.determineCurrentStatus(record);
      expect(status).toBe(CheckStatus.Signed);
    });

    it('应返回 Cancelled 当状态为 Cancelled', () => {
      const record = createRecord({ status: CheckStatus.Cancelled });
      const status = StateMachine.determineCurrentStatus(record);
      expect(status).toBe(CheckStatus.Cancelled);
    });
  });

  describe('getCurrentStage', () => {
    it('应返回 Appointment 当只有预约时间', () => {
      const record = createRecord();
      const stage = StateMachine.getCurrentStage(record);
      expect(stage).toBe(Stage.Appointment);
    });

    it('应返回 Examination 当在检查中', () => {
      const now = new Date();
      const record = createRecord({
        checkInTime: new Date(now.getTime() - 30 * 60 * 1000),
        examinationStartTime: new Date(now.getTime() - 20 * 60 * 1000)
      });
      const stage = StateMachine.getCurrentStage(record);
      expect(stage).toBe(Stage.Examination);
    });

    it('应返回 ReportWriting 当在撰报告中', () => {
      const now = new Date();
      const record = createRecord({
        checkInTime: new Date(now.getTime() - 60 * 60 * 1000),
        examinationStartTime: new Date(now.getTime() - 50 * 60 * 1000),
        examinationEndTime: new Date(now.getTime() - 40 * 60 * 1000),
        reportWriteStartTime: new Date(now.getTime() - 30 * 60 * 1000)
      });
      const stage = StateMachine.getCurrentStage(record);
      expect(stage).toBe(Stage.ReportWriting);
    });

    it('应返回 Review 当在审核中', () => {
      const now = new Date();
      const record = createRecord({
        checkInTime: new Date(now.getTime() - 90 * 60 * 1000),
        examinationStartTime: new Date(now.getTime() - 80 * 60 * 1000),
        examinationEndTime: new Date(now.getTime() - 60 * 60 * 1000),
        reportWriteStartTime: new Date(now.getTime() - 50 * 60 * 1000),
        reportSubmitTime: new Date(now.getTime() - 40 * 60 * 1000),
        reviewStartTime: new Date(now.getTime() - 30 * 60 * 1000)
      });
      const stage = StateMachine.getCurrentStage(record);
      expect(stage).toBe(Stage.Review);
    });

    it('应返回 SignOff 当已回签', () => {
      const now = new Date();
      const record = createRecord({
        checkInTime: new Date(now.getTime() - 120 * 60 * 1000),
        examinationStartTime: new Date(now.getTime() - 110 * 60 * 1000),
        examinationEndTime: new Date(now.getTime() - 90 * 60 * 1000),
        reportWriteStartTime: new Date(now.getTime() - 80 * 60 * 1000),
        reportSubmitTime: new Date(now.getTime() - 60 * 60 * 1000),
        reviewStartTime: new Date(now.getTime() - 50 * 60 * 1000),
        signOffTime: new Date(now.getTime() - 40 * 60 * 1000)
      });
      const stage = StateMachine.getCurrentStage(record);
      expect(stage).toBe(Stage.SignOff);
    });
  });

  describe('getStageElapsedMinutes', () => {
    it('应正确计算 Appointment 环节已耗时', () => {
      const now = new Date();
      const record = createRecord({
        appointmentTime: new Date(now.getTime() - 60 * 60 * 1000), // 1小时前
        checkInTime: undefined
      });
      const elapsed = StateMachine.getStageElapsedMinutes(record, Stage.Appointment, now);
      expect(elapsed).toBe(60);
    });

    it('应正确计算 Examination 环节已耗时（含结束时间）', () => {
      const now = new Date();
      const record = createRecord({
        examinationStartTime: new Date(now.getTime() - 40 * 60 * 1000),
        examinationEndTime: new Date(now.getTime() - 20 * 60 * 1000)
      });
      const elapsed = StateMachine.getStageElapsedMinutes(record, Stage.Examination, now);
      expect(elapsed).toBe(20);
    });

    it('应正确计算 Examination 环节已耗时（无结束时间，使用当前时间）', () => {
      const now = new Date();
      const record = createRecord({
        examinationStartTime: new Date(now.getTime() - 30 * 60 * 1000)
        // 无 examinationEndTime
      });
      const elapsed = StateMachine.getStageElapsedMinutes(record, Stage.Examination, now);
      expect(elapsed).toBe(30);
    });

    it('应返回 0 当环节未开始', () => {
      const record = createRecord();
      const elapsed = StateMachine.getStageElapsedMinutes(record, Stage.Examination);
      expect(elapsed).toBe(0);
    });
  });

  describe('getTotalElapsedMinutes', () => {
    it('应正确计算总已耗时', () => {
      const now = new Date();
      const record = createRecord({
        appointmentTime: new Date(now.getTime() - 120 * 60 * 1000)
      });
      const elapsed = StateMachine.getTotalElapsedMinutes(record, now);
      expect(elapsed).toBe(120);
    });

    it('应返回 0 当无预约时间', () => {
      const record = createRecord({ appointmentTime: undefined });
      const elapsed = StateMachine.getTotalElapsedMinutes(record);
      expect(elapsed).toBe(0);
    });
  });

  describe('getCurrentStageInfo', () => {
    it('应返回当前环节的完整信息', () => {
      const now = new Date();
      const record = createRecord({
        checkInTime: new Date(now.getTime() - 30 * 60 * 1000),
        examinationStartTime: new Date(now.getTime() - 20 * 60 * 1000)
      });
      const info = StateMachine.getCurrentStageInfo(record, now);
      expect(info.stage).toBe(Stage.Examination);
      expect(info.stageIndex).toBe(2);
      expect(info.elapsedMinutes).toBe(20);
      expect(info.startTime).toBeDefined();
    });
  });

  describe('getAllStagesElapsed', () => {
    it('应返回所有环节的耗时信息', () => {
      const now = new Date();
      const record = createRecord({
        appointmentTime: new Date(now.getTime() - 120 * 60 * 1000),
        checkInTime: new Date(now.getTime() - 110 * 60 * 1000),
        examinationStartTime: new Date(now.getTime() - 100 * 60 * 1000),
        examinationEndTime: new Date(now.getTime() - 80 * 60 * 1000),
        reportWriteStartTime: new Date(now.getTime() - 70 * 60 * 1000)
      });
      const stages = StateMachine.getAllStagesElapsed(record, now);
      expect(stages).toHaveLength(6);
      expect(stages[0].stage).toBe(Stage.Appointment);
      expect(stages[0].isActive).toBe(false);
      expect(stages[2].stage).toBe(Stage.Examination);
      expect(stages[2].isCompleted).toBe(true);
      expect(stages[3].stage).toBe(Stage.ReportWriting);
      expect(stages[3].isActive).toBe(true);
    });
  });

  describe('isValidTransition', () => {
    it('应正确验证有效转换', () => {
      expect(StateMachine.isValidTransition(CheckStatus.Pending, CheckStatus.Examining)).toBe(true);
      expect(StateMachine.isValidTransition(CheckStatus.Examining, CheckStatus.Reporting)).toBe(true);
      expect(StateMachine.isValidTransition(CheckStatus.Reporting, CheckStatus.Reviewing)).toBe(true);
      expect(StateMachine.isValidTransition(CheckStatus.Reviewing, CheckStatus.Signed)).toBe(true);
    });

    it('应正确验证无效转换', () => {
      expect(StateMachine.isValidTransition(CheckStatus.Pending, CheckStatus.Signed)).toBe(false);
      expect(StateMachine.isValidTransition(CheckStatus.Signed, CheckStatus.Pending)).toBe(false);
    });

    it('应允许转换到 Cancelled', () => {
      expect(StateMachine.isValidTransition(CheckStatus.Pending, CheckStatus.Cancelled)).toBe(true);
      expect(StateMachine.isValidTransition(CheckStatus.Examining, CheckStatus.Cancelled)).toBe(true);
    });
  });

  describe('getNextPossibleStatuses', () => {
    it('应返回 Pending 的后续状态', () => {
      const next = StateMachine.getNextPossibleStatuses(CheckStatus.Pending);
      expect(next).toContain(CheckStatus.Examining);
      expect(next).toContain(CheckStatus.Cancelled);
    });

    it('应返回终态的后续状态为空', () => {
      const next = StateMachine.getNextPossibleStatuses(CheckStatus.Signed);
      expect(next).toHaveLength(0);
    });
  });

  describe('isTerminalStatus', () => {
    it('应正确识别终态', () => {
      expect(StateMachine.isTerminalStatus(CheckStatus.Signed)).toBe(true);
      expect(StateMachine.isTerminalStatus(CheckStatus.Cancelled)).toBe(true);
      expect(StateMachine.isTerminalStatus(CheckStatus.Pending)).toBe(false);
      expect(StateMachine.isTerminalStatus(CheckStatus.Examining)).toBe(false);
    });
  });

  describe('isCompleted & isCancelled', () => {
    it('应正确判断已完成', () => {
      const completedRecord = createRecord({
        signOffTime: new Date()
      });
      expect(StateMachine.isCompleted(completedRecord)).toBe(true);

      const unfinishedRecord = createRecord();
      expect(StateMachine.isCompleted(unfinishedRecord)).toBe(false);
    });

    it('应正确判断已取消', () => {
      const cancelledRecord = createRecord({ status: CheckStatus.Cancelled });
      expect(StateMachine.isCancelled(cancelledRecord)).toBe(true);

      const normalRecord = createRecord();
      expect(StateMachine.isCancelled(normalRecord)).toBe(false);
    });
  });

  describe('getStageProgress', () => {
    it('应正确计算环节进度百分比', () => {
      const now = new Date();
      const record = createRecord({
        examinationStartTime: new Date(now.getTime() - 30 * 60 * 1000)
      });
      // 标准时长 60 分钟，已过 30 分钟，进度应为 50%
      const progress = StateMachine.getStageProgress(record, Stage.Examination, 60, now);
      expect(progress).toBe(50);
    });

    it('已完成环节应返回 100', () => {
      const now = new Date();
      const record = createRecord({
        examinationStartTime: new Date(now.getTime() - 60 * 60 * 1000),
        examinationEndTime: new Date(now.getTime() - 30 * 60 * 1000)
      });
      const progress = StateMachine.getStageProgress(record, Stage.Examination, 60, now);
      expect(progress).toBe(100);
    });

    it('未开始环节应返回 0', () => {
      const record = createRecord();
      const progress = StateMachine.getStageProgress(record, Stage.Examination, 60);
      expect(progress).toBe(0);
    });

    it('超过标准时长的环节进度应封顶为 100', () => {
      const now = new Date();
      const record = createRecord({
        examinationStartTime: new Date(now.getTime() - 120 * 60 * 1000)
      });
      // 标准时长 60 分钟，已过 120 分钟，进度封顶为 100%
      const progress = StateMachine.getStageProgress(record, Stage.Examination, 60, now);
      expect(progress).toBe(100);
    });
  });
});
