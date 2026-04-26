/**
 * 检查状态机引擎
 * 根据当前时间戳和状态转换规则判断当前所处环节和状态
 */

import { CheckRecord, CheckStatus, Stage } from '../models/types';

/**
 * 状态转换规则定义
 * 定义了每个状态可以转换到哪些后续状态
 */
const STATUS_TRANSITIONS: Record<CheckStatus, CheckStatus[]> = {
  [CheckStatus.Pending]: [CheckStatus.Examining, CheckStatus.Cancelled],
  [CheckStatus.Examining]: [CheckStatus.Reporting, CheckStatus.Cancelled],
  [CheckStatus.Reporting]: [CheckStatus.Reviewing, CheckStatus.Cancelled],
  [CheckStatus.Reviewing]: [CheckStatus.Signed, CheckStatus.Cancelled],
  [CheckStatus.Signed]: [], // 终态
  [CheckStatus.Cancelled]: [] // 终态
};

/**
 * 状态与环节的映射关系
 * 每个状态对应一个主要环节
 */
const STATUS_TO_STAGE: Record<CheckStatus, Stage> = {
  [CheckStatus.Pending]: Stage.Appointment,
  [CheckStatus.Examining]: Stage.Examination,
  [CheckStatus.Reporting]: Stage.ReportWriting,
  [CheckStatus.Reviewing]: Stage.Review,
  [CheckStatus.Signed]: Stage.SignOff,
  [CheckStatus.Cancelled]: Stage.Appointment
};

/**
 * 环节顺序（用于确定当前环节）
 */
const STAGE_ORDER: Stage[] = [
  Stage.Appointment,
  Stage.CheckIn,
  Stage.Examination,
  Stage.ReportWriting,
  Stage.Review,
  Stage.SignOff
];

/**
 * 获取环节的开始时间字段名
 */
function getStageStartField(stage: Stage): keyof CheckRecord | null {
  const mapping: Record<Stage, keyof CheckRecord | null> = {
    [Stage.Appointment]: 'appointmentTime',
    [Stage.CheckIn]: 'checkInTime',
    [Stage.Examination]: 'examinationStartTime',
    [Stage.ReportWriting]: 'reportWriteStartTime',
    [Stage.Review]: 'reviewStartTime',
    [Stage.SignOff]: 'signOffTime'
  };
  return mapping[stage];
}

/**
 * 获取环节的结束时间字段名
 */
function getStageEndField(stage: Stage): keyof CheckRecord | null {
  const mapping: Record<Stage, keyof CheckRecord | null> = {
    [Stage.Appointment]: 'checkInTime',
    [Stage.CheckIn]: 'examinationStartTime',
    [Stage.Examination]: 'examinationEndTime',
    [Stage.ReportWriting]: 'reportSubmitTime',
    [Stage.Review]: 'signOffTime',
    [Stage.SignOff]: null // 回签环节没有结束时间，回签完成即进入 Signed 状态
  };
  return mapping[stage];
}

export class StateMachine {
  /**
   * 根据检查记录和时间戳判断当前状态
   */
  static determineCurrentStatus(record: CheckRecord, currentTime: Date = new Date()): CheckStatus {
    // 如果已有明确状态且记录了回签时间，则为已回签
    if (record.status === CheckStatus.Signed || record.signOffTime) {
      return CheckStatus.Signed;
    }

    // 如果已取消
    if (record.status === CheckStatus.Cancelled) {
      return CheckStatus.Cancelled;
    }

    // 根据时间戳判断实际状态
    // 优先判断终态
    if (record.signOffTime) {
      return CheckStatus.Signed;
    }

    // 按顺序检查各阶段
    if (record.reviewStartTime && !record.signOffTime) {
      return CheckStatus.Reviewing;
    }

    if (record.reportWriteStartTime) {
      return CheckStatus.Reporting;
    }

    if (record.examinationStartTime) {
      return CheckStatus.Examining;
    }

    if (record.checkInTime) {
      return CheckStatus.Examining; // 报到后进入检查中
    }

    if (record.appointmentTime) {
      return CheckStatus.Pending;
    }

    // 默认状态
    return record.status || CheckStatus.Pending;
  }

  /**
   * 获取当前所处环节
   */
  static getCurrentStage(record: CheckRecord, currentTime: Date = new Date()): Stage {
    const status = this.determineCurrentStatus(record, currentTime);
    return STATUS_TO_STAGE[status];
  }

  /**
   * 计算指定环节的已耗时（分钟）
   */
  static getStageElapsedMinutes(record: CheckRecord, stage: Stage, currentTime: Date = new Date()): number {
    const startField = getStageStartField(stage);
    const endField = getStageEndField(stage);

    if (!startField) {
      return 0;
    }

    const startTime = record[startField] as Date | undefined;
    if (!startTime) {
      return 0;
    }

    // 如果有结束时间，使用结束时间计算
    if (endField) {
      const endTime = record[endField] as Date | undefined;
      if (endTime) {
        return Math.floor((endTime.getTime() - startTime.getTime()) / (1000 * 60));
      }
    }

    // 如果没有结束时间，使用当前时间计算
    return Math.floor((currentTime.getTime() - startTime.getTime()) / (1000 * 60));
  }

  /**
   * 计算当前环节的已耗时（分钟）
   */
  static getCurrentStageElapsedMinutes(record: CheckRecord, currentTime: Date = new Date()): number {
    const currentStage = this.getCurrentStage(record, currentTime);
    return this.getStageElapsedMinutes(record, currentStage, currentTime);
  }

  /**
   * 计算从预约到现在的总已耗时（分钟）
   */
  static getTotalElapsedMinutes(record: CheckRecord, currentTime: Date = new Date()): number {
    if (!record.appointmentTime) {
      return 0;
    }
    return Math.floor((currentTime.getTime() - record.appointmentTime.getTime()) / (1000 * 60));
  }

  /**
   * 获取当前环节信息
   */
  static getCurrentStageInfo(record: CheckRecord, currentTime: Date = new Date()): {
    stage: Stage;
    stageIndex: number;
    elapsedMinutes: number;
    startTime: Date | null;
    endTime: Date | null;
  } {
    const stage = this.getCurrentStage(record, currentTime);
    const stageIndex = STAGE_ORDER.indexOf(stage);
    const startField = getStageStartField(stage);
    const endField = getStageEndField(stage);

    return {
      stage,
      stageIndex,
      elapsedMinutes: this.getStageElapsedMinutes(record, stage, currentTime),
      startTime: startField ? (record[startField] as Date | undefined) || null : null,
      endTime: endField ? (record[endField] as Date | undefined) || null : null
    };
  }

  /**
   * 获取所有环节的耗时信息
   */
  static getAllStagesElapsed(record: CheckRecord, currentTime: Date = new Date()): Array<{
    stage: Stage;
    elapsedMinutes: number;
    startTime: Date | null;
    endTime: Date | null;
    isCompleted: boolean;
    isActive: boolean;
  }> {
    return STAGE_ORDER.map(stage => {
      const stageInfo = this.getStageInfo(record, stage, currentTime);
      const currentStage = this.getCurrentStage(record, currentTime);
      return {
        stage,
        elapsedMinutes: stageInfo.elapsedMinutes,
        startTime: stageInfo.startTime,
        endTime: stageInfo.endTime,
        isCompleted: stageInfo.isCompleted,
        isActive: stage === currentStage
      };
    });
  }

  /**
   * 获取指定环节的详细信息
   */
  static getStageInfo(record: CheckRecord, stage: Stage, currentTime: Date = new Date()): {
    elapsedMinutes: number;
    startTime: Date | null;
    endTime: Date | null;
    isCompleted: boolean;
  } {
    const startField = getStageStartField(stage);
    const endField = getStageEndField(stage);

    const startTime = startField ? (record[startField] as Date | undefined) || null : null;
    const endTime = endField ? (record[endField] as Date | undefined) || null : null;

    let elapsedMinutes = 0;
    if (startTime) {
      if (endTime) {
        elapsedMinutes = Math.floor((endTime.getTime() - startTime.getTime()) / (1000 * 60));
      } else {
        elapsedMinutes = Math.floor((currentTime.getTime() - startTime.getTime()) / (1000 * 60));
      }
    }

    return {
      elapsedMinutes,
      startTime,
      endTime,
      isCompleted: !!endTime
    };
  }

  /**
   * 验证状态转换是否合法
   */
  static isValidTransition(fromStatus: CheckStatus, toStatus: CheckStatus): boolean {
    const allowedTransitions = STATUS_TRANSITIONS[fromStatus];
    return allowedTransitions.includes(toStatus);
  }

  /**
   * 获取下一可能状态列表
   */
  static getNextPossibleStatuses(currentStatus: CheckStatus): CheckStatus[] {
    return STATUS_TRANSITIONS[currentStatus] || [];
  }

  /**
   * 判断是否处于终态
   */
  static isTerminalStatus(status: CheckStatus): boolean {
    return status === CheckStatus.Signed || status === CheckStatus.Cancelled;
  }

  /**
   * 判断记录是否已完成（已回签）
   */
  static isCompleted(record: CheckRecord): boolean {
    return record.status === CheckStatus.Signed || !!record.signOffTime;
  }

  /**
   * 判断记录是否已取消
   */
  static isCancelled(record: CheckRecord): boolean {
    return record.status === CheckStatus.Cancelled;
  }

  /**
   * 获取环节进度百分比（0-100）
   * 如果环节已完成，返回100；如果未开始，返回0
   */
  static getStageProgress(record: CheckRecord, stage: Stage, standardMinutes: number, currentTime: Date = new Date()): number {
    if (standardMinutes <= 0) {
      return 0;
    }

    const stageInfo = this.getStageInfo(record, stage, currentTime);
    if (stageInfo.isCompleted) {
      return 100;
    }

    const progress = (stageInfo.elapsedMinutes / standardMinutes) * 100;
    return Math.min(progress, 100);
  }
}

export { Stage, CheckStatus, CheckRecord };
