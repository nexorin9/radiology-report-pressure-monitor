/**
 * 超时风险检测器
 * 对所有检查记录计算气压指数后，筛选出超过阈值的记录，生成超时风险清单
 */

import {
  CheckRecord,
  PressureResult,
  RiskItem,
  PressureLevel,
  Stage
} from '../models/types';
import { PressureCalculator } from './pressure-calculator';
import { BaselineManager } from './baseline-manager';
import { StateMachine } from './state-machine';

/**
 * 风险检测选项
 */
export interface RiskDetectionOptions {
  /** 气压阈值，达到此值即视为风险 */
  pressureThreshold?: number;
  /** 最小风险等级（包含此级别及以上） */
  minLevel?: PressureLevel;
  /** 是否包含已完成记录 */
  includeCompleted?: boolean;
  /** 当前时间（默认使用当前时刻） */
  currentTime?: Date;
  /** 是否只检测超时记录（nearestThreshold < 0） */
  overdueOnly?: boolean;
}

/**
 * 风险检测结果
 */
export interface RiskDetectionResult {
  /** 风险记录列表 */
  riskItems: RiskItem[];
  /** 统计信息 */
  statistics: {
    totalRecords: number;
    atRiskCount: number;
    attentionCount: number;
    warningCount: number;
    alertCount: number;
    overdueCount: number;
  };
  /** 检测选项 */
  options: RiskDetectionOptions;
  /** 检测时间 */
  detectedAt: Date;
}

/**
 * 默认风险检测选项
 */
const DEFAULT_OPTIONS: RiskDetectionOptions = {
  pressureThreshold: 50,
  minLevel: PressureLevel.Attention,
  includeCompleted: false,
  overdueOnly: false
};

/**
 * 风险检测器类
 * 根据气压指数检测超时风险记录
 */
export class RiskDetector {
  private baselineManager: BaselineManager;
  private defaultPressureThreshold: number;

  constructor(baselineManager: BaselineManager, defaultPressureThreshold: number = 50) {
    this.baselineManager = baselineManager;
    this.defaultPressureThreshold = defaultPressureThreshold;
  }

  /**
   * 检测单条记录的风险
   */
  detectRecordRisk(
    record: CheckRecord,
    options?: RiskDetectionOptions
  ): RiskItem | null {
    const mergedOptions = { ...DEFAULT_OPTIONS, ...options };
    const checkType = record.checkType as string;
    const baseline = this.baselineManager.getBaseline(checkType);

    if (!baseline) {
      // 没有基线配置，使用默认配置
      return null;
    }

    // 创建气压计算器
    const calculator = new PressureCalculator({
      baselineConfig: baseline,
      currentTime: mergedOptions.currentTime || new Date()
    });

    // 计算气压
    const pressureResult = calculator.calculateRecordPressure(record);

    // 检查是否应该跳过已完成记录
    if (!mergedOptions.includeCompleted && pressureResult.status === 'Signed') {
      return null;
    }

    // 检查气压阈值
    const threshold = mergedOptions.pressureThreshold || this.defaultPressureThreshold;
    if (pressureResult.overallPressure < threshold) {
      return null;
    }

    // 检查风险等级
    const minLevel = mergedOptions.minLevel || PressureLevel.Attention;
    if (!this.isAtOrAboveLevel(pressureResult.overallLevel, minLevel)) {
      return null;
    }

    // 检查是否只检测超时记录
    if (mergedOptions.overdueOnly && (pressureResult.nearestThreshold === undefined || pressureResult.nearestThreshold >= 0)) {
      return null;
    }

    // 获取当前环节
    const currentTime = mergedOptions.currentTime || new Date();
    const currentStage = StateMachine.getCurrentStage(record, currentTime);

    // 获取该环节的阈值
    const stageThreshold = baseline.stageDurations[currentStage] || 0;

    // 构建风险条目
    return this.buildRiskItem(record, pressureResult, currentStage, stageThreshold);
  }

  /**
   * 批量检测记录风险
   */
  detectBatchRisk(
    records: CheckRecord[],
    options?: RiskDetectionOptions
  ): RiskItem[] {
    const riskItems: RiskItem[] = [];

    for (const record of records) {
      const riskItem = this.detectRecordRisk(record, options);
      if (riskItem) {
        riskItems.push(riskItem);
      }
    }

    // 按气压降序排序
    riskItems.sort((a, b) => b.pressure - a.pressure);

    return riskItems;
  }

  /**
   * 执行完整风险检测
   */
  detect(
    records: CheckRecord[],
    options?: RiskDetectionOptions
  ): RiskDetectionResult {
    const mergedOptions = { ...DEFAULT_OPTIONS, ...options };
    const detectedAt = new Date();

    const riskItems = this.detectBatchRisk(records, mergedOptions);

    // 统计信息
    const statistics = {
      totalRecords: records.length,
      atRiskCount: riskItems.length,
      attentionCount: riskItems.filter(item => item.level === PressureLevel.Attention).length,
      warningCount: riskItems.filter(item => item.level === PressureLevel.Warning).length,
      alertCount: riskItems.filter(item => item.level === PressureLevel.Alert).length,
      overdueCount: riskItems.filter(item => item.isOverdue).length
    };

    return {
      riskItems,
      statistics,
      options: mergedOptions,
      detectedAt
    };
  }

  /**
   * 按检查类型分组风险
   */
  groupByCheckType(riskItems: RiskItem[]): Map<string, RiskItem[]> {
    const grouped = new Map<string, RiskItem[]>();

    for (const item of riskItems) {
      const existing = grouped.get(item.checkType);
      if (existing) {
        existing.push(item);
      } else {
        grouped.set(item.checkType, [item]);
      }
    }

    return grouped;
  }

  /**
   * 按风险等级分组风险
   */
  groupByLevel(riskItems: RiskItem[]): Map<PressureLevel, RiskItem[]> {
    const grouped = new Map<PressureLevel, RiskItem[]>();

    for (const item of riskItems) {
      const existing = grouped.get(item.level);
      if (existing) {
        existing.push(item);
      } else {
        grouped.set(item.level, [item]);
      }
    }

    return grouped;
  }

  /**
   * 获取高风险记录（告警级别）
   */
  getHighRiskItems(riskItems: RiskItem[]): RiskItem[] {
    return riskItems.filter(item => item.level === PressureLevel.Alert);
  }

  /**
   * 获取超时记录
   */
  getOverdueItems(riskItems: RiskItem[]): RiskItem[] {
    return riskItems.filter(item => item.isOverdue);
  }

  /**
   * 构建风险条目
   */
  private buildRiskItem(
    record: CheckRecord,
    pressureResult: PressureResult,
    currentStage: Stage,
    threshold: number
  ): RiskItem {
    return {
      checkId: record.id,
      checkType: record.checkType as string,
      status: pressureResult.status,
      currentStage: currentStage,
      elapsedMinutes: Math.round(pressureResult.totalElapsedMinutes),
      pressure: pressureResult.overallPressure,
      level: pressureResult.overallLevel,
      nearestThresholdMinutes: pressureResult.nearestThreshold,
      threshold: threshold,
      isOverdue: pressureResult.nearestThreshold !== undefined && pressureResult.nearestThreshold < 0
    };
  }

  /**
   * 检查级别是否达到最小级别
   */
  private isAtOrAboveLevel(current: PressureLevel, minimum: PressureLevel): boolean {
    const levels: PressureLevel[] = [
      PressureLevel.Normal,
      PressureLevel.Attention,
      PressureLevel.Warning,
      PressureLevel.Alert
    ];

    const currentIndex = levels.indexOf(current);
    const minimumIndex = levels.indexOf(minimum);

    return currentIndex >= minimumIndex;
  }
}

/**
 * 便捷函数：检测风险
 */
export function detectRisk(
  records: CheckRecord[],
  baselineManager: BaselineManager,
  options?: RiskDetectionOptions
): RiskDetectionResult {
  const detector = new RiskDetector(baselineManager);
  return detector.detect(records, options);
}

/**
 * 便捷函数：获取高风险记录
 */
export function getHighRiskRecords(
  records: CheckRecord[],
  baselineManager: BaselineManager,
  currentTime?: Date
): RiskItem[] {
  const detector = new RiskDetector(baselineManager);
  const riskItems = detector.detectBatchRisk(records, {
    minLevel: PressureLevel.Alert,
    currentTime,
    includeCompleted: false
  });
  return detector.getHighRiskItems(riskItems);
}

/**
 * 便捷函数：获取超时记录
 */
export function getOverdueRecords(
  records: CheckRecord[],
  baselineManager: BaselineManager,
  currentTime?: Date
): RiskItem[] {
  const detector = new RiskDetector(baselineManager);
  const riskItems = detector.detectBatchRisk(records, {
    currentTime,
    includeCompleted: false,
    overdueOnly: true
  });
  return detector.getOverdueItems(riskItems);
}
