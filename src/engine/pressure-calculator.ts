/**
 * 气压指数计算引擎
 * 综合当前环节已耗时、该环节标准时长、距离超时剩余时间计算 0-100 气压值
 */

import {
  CheckRecord,
  BaselineConfig,
  PressureResult,
  PressureLevel,
  StagePressure,
  Stage,
  CheckStatus,
  PressureCalculationOptions
} from '../models/types';
import { StateMachine } from './state-machine';

/**
 * 气压分级阈值映射
 */
const LEVEL_THRESHOLDS = {
  [PressureLevel.Normal]: 0,
  [PressureLevel.Attention]: 1,
  [PressureLevel.Warning]: 2,
  [PressureLevel.Alert]: 3
};

/**
 * 气压计算引擎
 */
export class PressureCalculator {
  private baselineConfig: BaselineConfig;
  private currentTime: Date;
  private enableProximityBoost: boolean;
  private proximityBoostFactor: number;

  constructor(options: PressureCalculationOptions) {
    this.baselineConfig = options.baselineConfig;
    this.currentTime = options.currentTime || new Date();
    this.enableProximityBoost = options.enableProximityBoost !== false;
    this.proximityBoostFactor = options.proximityBoostFactor || 0.2;
  }

  /**
   * 计算单环节气压指数
   * 公式：
   * - elapsed <= standard: pressure = (elapsed / standard) * 50
   * - elapsed > standard: pressure = 50 + ((elapsed - standard) / (threshold - standard)) * 50
   * 结果范围 0-100，50 表示达到标准时长
   *
   * thresholdMinutes 是该环节的允许最大时长（标准 * 比例系数）
   */
  calculateStagePressure(
    elapsedMinutes: number,
    standardMinutes: number,
    thresholdMinutes: number
  ): number {
    if (standardMinutes <= 0) {
      // 没有标准时长，直接用阈值计算
      if (thresholdMinutes <= 0) {
        return 0;
      }
      const p = (elapsedMinutes / thresholdMinutes) * 100;
      return Math.min(p, 100);
    }

    if (elapsedMinutes <= standardMinutes) {
      // 在标准时长内：0-50
      const p = (elapsedMinutes / standardMinutes) * 50;
      return Math.round(p * 100) / 100;
    } else {
      // 超过标准时长：50-100
      const overage = elapsedMinutes - standardMinutes;
      const thresholdOverage = thresholdMinutes - standardMinutes;
      if (thresholdOverage <= 0) {
        return 100; // 阈值<=标准，已经超时
      }
      const p = 50 + (overage / thresholdOverage) * 50;
      return Math.min(Math.round(p * 100) / 100, 100);
    }
  }

  /**
   * 计算单个环节的气压阈值
   * 每个环节的阈值 = 标准时长 * 超限倍数（3倍标准时长作为告警线）
   */
  private calculateStageThreshold(
    stageStandardMinutes: number,
    _totalStandardMinutes: number,
    _alertThreshold: number
  ): number {
    // 使用3倍标准时长作为告警阈值
    // 这样当环节耗时超过3倍标准时，pressure会达到100
    if (stageStandardMinutes <= 0) {
      return 30; // 默认30分钟
    }
    return stageStandardMinutes * 3;
  }

  /**
   * 根据气压值确定级别
   * 压力值映射到分级阈值:
   * - pressure < 50: Normal (正常)
   * - 50 <= pressure < 75: Attention (关注)
   * - 75 <= pressure < 90: Warning (警告)
   * - pressure >= 90: Alert (告警)
   *
   * 注意: 由于气压公式在 thresholds 边界上产生的压力值等于下一级别的起点，
   * 边界值归入下一级别（使用 >= 而非 >）
   */
  static getPressureLevel(pressure: number): PressureLevel {
    if (pressure < 50) {
      return PressureLevel.Normal;
    } else if (pressure < 75) {
      return PressureLevel.Attention;
    } else if (pressure < 90) {
      return PressureLevel.Warning;
    } else {
      return PressureLevel.Alert;
    }
  }

  /**
   * 根据已耗时和阈值确定级别
   */
  static getLevelByThreshold(
    elapsedMinutes: number,
    thresholds: BaselineConfig['thresholds']
  ): PressureLevel {
    if (elapsedMinutes <= thresholds.normal) {
      return PressureLevel.Normal;
    } else if (elapsedMinutes <= thresholds.attention) {
      return PressureLevel.Attention;
    } else if (elapsedMinutes <= thresholds.warning) {
      return PressureLevel.Warning;
    } else {
      return PressureLevel.Alert;
    }
  }

  /**
   * 计算单个检查记录的气压指数
   */
  calculateRecordPressure(record: CheckRecord): PressureResult {
    const checkType = record.checkType as string;
    const baseline = this.baselineConfig;

    // 判断是否已完成（使用 signOffTime 计算实际完成时间）
    const isCompleted = StateMachine.isCompleted(record);
    const effectiveCurrentTime = isCompleted && record.signOffTime ? record.signOffTime : this.currentTime;

    // 获取当前环节和已耗时
    const currentStage = StateMachine.getCurrentStage(record, effectiveCurrentTime);
    const stageElapsed = StateMachine.getCurrentStageElapsedMinutes(record, effectiveCurrentTime);
    const totalElapsed = StateMachine.getTotalElapsedMinutes(record, effectiveCurrentTime);
    const currentStatus = StateMachine.determineCurrentStatus(record, effectiveCurrentTime);

    // 计算各环节气压
    const stagePressures: StagePressure[] = [];
    const stageOrder: Stage[] = [
      Stage.Appointment,
      Stage.CheckIn,
      Stage.Examination,
      Stage.ReportWriting,
      Stage.Review,
      Stage.SignOff
    ];

    // 计算总标准时长
    const totalStandard = baseline.stageDurations.appointment +
      baseline.stageDurations.checkIn +
      baseline.stageDurations.examination +
      baseline.stageDurations.reportWriting +
      baseline.stageDurations.review +
      baseline.stageDurations.signOff;

    for (const stage of stageOrder) {
      const standardMinutes = baseline.stageDurations[stage] || 0;
      const stageInfo = StateMachine.getStageInfo(record, stage, effectiveCurrentTime);
      const elapsed = stageInfo.elapsedMinutes;

      // 计算该环节的阈值（按比例分配总alert阈值）
      const stageThreshold = this.calculateStageThreshold(
        standardMinutes,
        totalStandard,
        baseline.thresholds.alert
      );
      const pressure = this.calculateStagePressure(elapsed, standardMinutes, stageThreshold);
      const level = PressureCalculator.getPressureLevel(pressure);

      stagePressures.push({
        stage,
        elapsedMinutes: elapsed,
        standardMinutes,
        pressure,
        level
      });
    }

    // 计算综合气压：基于总已耗时和总阈值
    // 使用与环节相同的公式，但用总阈值
    let overallPressure: number;
    if (totalElapsed <= baseline.thresholds.normal) {
      // 在正常范围内：0-50
      overallPressure = (totalElapsed / baseline.thresholds.normal) * 50;
    } else if (totalElapsed <= baseline.thresholds.attention) {
      // 超过正常，进入关注区：50-75
      const normalRange = baseline.thresholds.attention - baseline.thresholds.normal;
      const overage = totalElapsed - baseline.thresholds.normal;
      overallPressure = 50 + (overage / normalRange) * 25;
    } else if (totalElapsed <= baseline.thresholds.warning) {
      // 进入警告区：75-90
      const attentionRange = baseline.thresholds.warning - baseline.thresholds.attention;
      const overage = totalElapsed - baseline.thresholds.attention;
      overallPressure = 75 + (overage / attentionRange) * 15;
    } else if (totalElapsed <= baseline.thresholds.alert) {
      // 进入告警区：90-100
      const warningRange = baseline.thresholds.alert - baseline.thresholds.warning;
      const overage = totalElapsed - baseline.thresholds.warning;
      overallPressure = 90 + (overage / warningRange) * 10;
    } else {
      // 已超时：100
      overallPressure = 100;
    }

    // 接近加成：当接近阈值时额外加分（仅在非超时情况下）
    if (this.enableProximityBoost && totalElapsed <= baseline.thresholds.alert) {
      const proximityFactor = this.calculateProximityBoost(totalElapsed, baseline.thresholds);
      if (proximityFactor > 0) {
        overallPressure = overallPressure * (1 + proximityFactor * this.proximityBoostFactor);
        overallPressure = Math.min(overallPressure, 100);
      }
    }

    overallPressure = Math.round(overallPressure * 100) / 100;
    let overallLevel = PressureCalculator.getPressureLevel(overallPressure);

    // 对于已完成记录，如果在正常阈值内，强制为 Normal（已完成的工作不应有气压）
    if (isCompleted && totalElapsed <= baseline.thresholds.normal) {
      overallPressure = Math.round((totalElapsed / baseline.thresholds.normal) * 45); // 压缩到0-45范围
      overallLevel = PressureLevel.Normal;
    }

    // 计算风险信息
    const riskStages = stagePressures
      .filter(sp => sp.level === PressureLevel.Warning || sp.level === PressureLevel.Alert)
      .map(sp => sp.stage);

    const isAtRisk = riskStages.length > 0;

    // 计算距最近阈值分钟数
    let nearestThreshold: number | undefined;
    if (totalElapsed <= baseline.thresholds.normal) {
      nearestThreshold = baseline.thresholds.normal - totalElapsed;
    } else if (totalElapsed <= baseline.thresholds.attention) {
      nearestThreshold = baseline.thresholds.attention - totalElapsed;
    } else if (totalElapsed <= baseline.thresholds.warning) {
      nearestThreshold = baseline.thresholds.warning - totalElapsed;
    } else if (totalElapsed <= baseline.thresholds.alert) {
      nearestThreshold = baseline.thresholds.alert - totalElapsed;
    } else {
      nearestThreshold = -(totalElapsed - baseline.thresholds.alert); // 负数表示已超时
    }

    // 预计剩余时间（简化估算：按当前速率）
    let estimatedRemainingMinutes: number | undefined;
    if (currentStatus !== CheckStatus.Signed && currentStatus !== CheckStatus.Cancelled) {
      const totalStandard = baseline.stageDurations.appointment +
        baseline.stageDurations.checkIn +
        baseline.stageDurations.examination +
        baseline.stageDurations.reportWriting +
        baseline.stageDurations.review +
        baseline.stageDurations.signOff;

      if (totalElapsed > 0 && totalStandard > 0) {
        const progress = totalElapsed / totalStandard;
        if (progress < 1) {
          estimatedRemainingMinutes = Math.round(totalElapsed / progress - totalElapsed);
        }
      }
    }

    return {
      checkId: record.id,
      checkType,
      status: currentStatus,
      overallPressure,
      overallLevel,
      stagePressures,
      totalElapsedMinutes: totalElapsed,
      estimatedRemainingMinutes,
      isAtRisk,
      riskStages,
      nearestThreshold: Math.round(nearestThreshold!),
      calculatedAt: this.currentTime
    };
  }

  /**
   * 计算接近加成系数
   * 当 elapsed 接近阈值时，返回较大的加成系数
   */
  private calculateProximityBoost(
    elapsedMinutes: number,
    thresholds: BaselineConfig['thresholds']
  ): number {
    // 检查是否接近任一阈值
    const levels: Array<{ threshold: number; range: number }> = [
      { threshold: thresholds.normal, range: 10 },
      { threshold: thresholds.attention, range: 15 },
      { threshold: thresholds.warning, range: 20 },
      { threshold: thresholds.alert, range: 30 }
    ];

    for (const level of levels) {
      const distance = level.threshold - elapsedMinutes;
      if (distance >= 0 && distance <= level.range) {
        // 在阈值范围内，越近加成越高
        return 1 - distance / level.range;
      }
    }

    // 已超时，超时越多加成越高（但有上限）
    if (elapsedMinutes > thresholds.alert) {
      const overage = elapsedMinutes - thresholds.alert;
      return Math.min(overage / thresholds.alert, 1);
    }

    return 0;
  }

  /**
   * 批量计算检查记录的气压指数
   */
  calculateBatch(records: CheckRecord[]): PressureResult[] {
    return records.map(record => this.calculateRecordPressure(record));
  }

  /**
   * 获取气压级别对应的颜色（用于报告）
   */
  static getLevelColor(level: PressureLevel): string {
    switch (level) {
      case PressureLevel.Normal:
        return '#52c41a';     // 绿色
      case PressureLevel.Attention:
        return '#faad14';     // 黄色
      case PressureLevel.Warning:
        return '#fa8c16';     // 橙色
      case PressureLevel.Alert:
        return '#f5222d';     // 红色
      default:
        return '#d9d9d9';     // 灰色
    }
  }

  /**
   * 获取气压级别对应的中文名称
   */
  static getLevelName(level: PressureLevel): string {
    switch (level) {
      case PressureLevel.Normal:
        return '正常';
      case PressureLevel.Attention:
        return '关注';
      case PressureLevel.Warning:
        return '警告';
      case PressureLevel.Alert:
        return '告警';
      default:
        return '未知';
    }
  }
}

/**
 * 便捷函数：计算单条记录的气压
 */
export function calculatePressure(
  record: CheckRecord,
  baselineConfig: BaselineConfig,
  currentTime?: Date
): PressureResult {
  const calculator = new PressureCalculator({
    baselineConfig,
    currentTime
  });
  return calculator.calculateRecordPressure(record);
}

/**
 * 便捷函数：批量计算气压
 */
export function calculateBatchPressure(
  records: CheckRecord[],
  baselineConfig: BaselineConfig,
  currentTime?: Date
): PressureResult[] {
  const calculator = new PressureCalculator({
    baselineConfig,
    currentTime
  });
  return calculator.calculateBatch(records);
}
