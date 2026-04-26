/**
 * SPC 基线计算引擎
 * 基于历史数据进行统计过程控制（SPC）分析
 * 计算各检查类型各环节的标准周转时间分布（均值、标准差）
 * 支持 X-bar/S 控制图参数计算和历史数据训练
 */

import { CheckRecord, CheckType, Stage, BaselineConfig } from '../models/types';
import { StateMachine } from './state-machine';

export interface StageStatistics {
  stage: Stage;
  mean: number;           // 均值（分钟）
  stdDev: number;         // 标准差（分钟）
  sampleCount: number;     // 样本数量
  min: number;            // 最小值
  max: number;            // 最大值
  ucl: number;            // 控制上限（X-bar chart）
  lcl: number;            // 控制下限（X-bar chart）
  xBar: number;           // 总体均值
}

export interface CheckTypeStatistics {
  checkType: string;
  stageStats: StageStatistics[];
  overallMean: number;    // 总体平均耗时
  overallStdDev: number;  // 总体标准差
  totalSampleCount: number;
  trainedAt: Date;
}

export interface SPCTrainingResult {
  success: boolean;
  statistics: CheckTypeStatistics[];
  errors?: string[];
  trainedRecordCount: number;
}

export interface SPCEngineOptions {
  /** 控制图系数 A2（用于 X-bar chart，L=3） */
  a2Coefficient?: number;
  /** d2 系数（用于 S chart） */
  d2Coefficient?: number;
  /** 默认标准差倍数（用于 UCL/LCL） */
  sigmaMultiplier?: number;
}

/**
 * SPC 基线计算引擎
 * 从历史检查记录中学习各环节的标准周转时间分布
 */
export class SPCEngine {
  private options: Required<SPCEngineOptions>;

  constructor(options?: SPCEngineOptions) {
    // SPC 控制图系数（n=5 时的常用值）
    this.options = {
      a2Coefficient: options?.a2Coefficient ?? 0.577,
      d2Coefficient: options?.d2Coefficient ?? 2.326,
      sigmaMultiplier: options?.sigmaMultiplier ?? 3
    };
  }

  /**
   * 从历史数据训练 SPC 基线
   * @param records 历史检查记录（已完成或部分完成的记录）
   * @returns 各检查类型的统计信息
   */
  train(records: CheckRecord[]): SPCTrainingResult {
    const errors: string[] = [];
    const statistics: CheckTypeStatistics[] = [];
    const trainedRecords: Set<string> = new Set();

    // 按检查类型分组
    const recordsByType = this.groupRecordsByType(records);

    for (const [checkType, typeRecords] of recordsByType) {
      try {
        const typeStats = this.calculateTypeStatistics(checkType, typeRecords);
        if (typeStats) {
          statistics.push(typeStats);
          typeRecords.forEach(r => trainedRecords.add(r.id));
        }
      } catch (error) {
        errors.push(`处理检查类型 ${checkType} 时出错: ${error instanceof Error ? error.message : String(error)}`);
      }
    }

    return {
      success: errors.length === 0,
      statistics,
      errors: errors.length > 0 ? errors : undefined,
      trainedRecordCount: trainedRecords.size
    };
  }

  /**
   * 按检查类型分组记录
   */
  private groupRecordsByType(records: CheckRecord[]): Map<string, CheckRecord[]> {
    const groups = new Map<string, CheckRecord[]>();

    for (const record of records) {
      const type = record.checkType;
      if (!groups.has(type)) {
        groups.set(type, []);
      }
      groups.get(type)!.push(record);
    }

    return groups;
  }

  /**
   * 计算指定检查类型的各环节统计信息
   */
  private calculateTypeStatistics(checkType: string, records: CheckRecord[]): CheckTypeStatistics | null {
    if (records.length === 0) {
      return null;
    }

    // 获取所有环节
    const stages: Stage[] = [
      Stage.Appointment,
      Stage.CheckIn,
      Stage.Examination,
      Stage.ReportWriting,
      Stage.Review,
      Stage.SignOff
    ];

    const stageStats: StageStatistics[] = [];
    const allDurations: number[] = [];

    for (const stage of stages) {
      const durations = this.extractStageDurations(records, stage);
      if (durations.length > 0) {
        const stats = this.calculateStageStatistics(stage, durations);
        stageStats.push(stats);
        allDurations.push(...durations.map(d => d.duration));
      }
    }

    // 计算总体统计
    const overallMean = allDurations.length > 0
      ? allDurations.reduce((a, b) => a + b, 0) / allDurations.length
      : 0;
    const overallStdDev = this.calculateStdDev(allDurations, overallMean);

    return {
      checkType,
      stageStats,
      overallMean,
      overallStdDev,
      totalSampleCount: records.length,
      trainedAt: new Date()
    };
  }

  /**
   * 提取指定环节的时长数据
   */
  private extractStageDurations(records: CheckRecord[], stage: Stage): Array<{ duration: number; record: CheckRecord }> {
    const durations: Array<{ duration: number; record: CheckRecord }> = [];

    for (const record of records) {
      const stageInfo = StateMachine.getStageInfo(record, stage, new Date());

      // 只计算已完成环节的时长
      if (stageInfo.isCompleted && stageInfo.elapsedMinutes > 0) {
        durations.push({
          duration: stageInfo.elapsedMinutes,
          record
        });
      }
    }

    return durations;
  }

  /**
   * 计算单个环节的统计信息
   */
  private calculateStageStatistics(stage: Stage, durations: Array<{ duration: number; record: CheckRecord }>): StageStatistics {
    const values = durations.map(d => d.duration);

    // 计算均值
    const mean = values.reduce((a, b) => a + b, 0) / values.length;

    // 计算标准差
    const stdDev = this.calculateStdDev(values, mean);

    // 计算最小值和最大值
    const min = Math.min(...values);
    const max = Math.max(...values);

    // X-bar chart 控制限
    // UCL = X̄ + A2 * R̄ (简化版使用总体标准差)
    // LCL = X̄ - A2 * R̄
    const ucl = mean + this.options.sigmaMultiplier * stdDev;
    const lcl = Math.max(0, mean - this.options.sigmaMultiplier * stdDev);

    return {
      stage,
      mean: Math.round(mean * 100) / 100,
      stdDev: Math.round(stdDev * 100) / 100,
      sampleCount: values.length,
      min,
      max,
      ucl: Math.round(ucl * 100) / 100,
      lcl: Math.round(lcl * 100) / 100,
      xBar: mean
    };
  }

  /**
   * 计算标准差
   * @param values 数值数组
   * @param mean 均值（可选）
   */
  private calculateStdDev(values: number[], mean?: number): number {
    if (values.length === 0) {
      return 0;
    }

    const m = mean ?? (values.reduce((a, b) => a + b, 0) / values.length);

    if (values.length === 1) {
      return 0;
    }

    const squaredDiffs = values.map(v => Math.pow(v - m, 2));
    const variance = squaredDiffs.reduce((a, b) => a + b, 0) / (values.length - 1); // 样本标准差
    return Math.sqrt(variance);
  }

  /**
   * 将 SPC 统计结果转换为基线配置
   * @param stats SPC 统计结果
   * @param multiplier 标准差倍数（用于设置阈值）
   */
  toBaselineConfig(stats: CheckTypeStatistics, multiplier: number = 2): BaselineConfig {
    // 计算各环节标准时长
    const stageDurations: Record<Stage, number> = {
      [Stage.Appointment]: 0,
      [Stage.CheckIn]: 0,
      [Stage.Examination]: 0,
      [Stage.ReportWriting]: 0,
      [Stage.Review]: 0,
      [Stage.SignOff]: 0
    };

    for (const stageStat of stats.stageStats) {
      stageDurations[stageStat.stage] = Math.ceil(stageStat.mean);
    }

    // 计算总体阈值
    const normal = Math.ceil(stats.overallMean);
    const attention = Math.ceil(stats.overallMean + multiplier * stats.overallStdDev);
    const warning = Math.ceil(stats.overallMean + (multiplier + 0.5) * stats.overallStdDev);
    const alert = Math.ceil(stats.overallMean + (multiplier + 1) * stats.overallStdDev);

    return {
      checkType: stats.checkType,
      stageDurations: {
        appointment: stageDurations[Stage.Appointment],
        checkIn: stageDurations[Stage.CheckIn],
        examination: stageDurations[Stage.Examination],
        reportWriting: stageDurations[Stage.ReportWriting],
        review: stageDurations[Stage.Review],
        signOff: stageDurations[Stage.SignOff]
      },
      thresholds: {
        normal,
        attention,
        warning,
        alert
      },
      statistics: {
        mean: Math.round(stats.overallMean * 100) / 100,
        stdDev: Math.round(stats.overallStdDev * 100) / 100,
        sampleCount: stats.totalSampleCount
      }
    };
  }

  /**
   * 检测异常记录（超出控制限）
   */
  detectAnomalies(record: CheckRecord, stats: CheckTypeStatistics): Array<{
    stage: Stage;
    duration: number;
    ucl: number;
    lcl: number;
    isAnomaly: boolean;
  }> {
    const anomalies: Array<{
      stage: Stage;
      duration: number;
      ucl: number;
      lcl: number;
      isAnomaly: boolean;
    }> = [];

    for (const stageStat of stats.stageStats) {
      const stageInfo = StateMachine.getStageInfo(record, stageStat.stage, new Date());

      if (stageInfo.isCompleted) {
        const duration = stageInfo.elapsedMinutes;
        const isAnomaly = duration > stageStat.ucl || duration < stageStat.lcl;

        anomalies.push({
          stage: stageStat.stage,
          duration,
          ucl: stageStat.ucl,
          lcl: stageStat.lcl,
          isAnomaly
        });
      }
    }

    return anomalies;
  }

  /**
   * 获取 SPC 系数
   */
  getCoefficients(): SPCEngineOptions {
    return { ...this.options };
  }
}

/**
 * 便捷函数：创建 SPC 引擎
 */
export function createSPCEngine(options?: SPCEngineOptions): SPCEngine {
  return new SPCEngine(options);
}

/**
 * 便捷函数：从历史数据训练并生成基线配置
 */
export function trainAndGenerateBaselines(
  records: CheckRecord[],
  options?: SPCEngineOptions
): {
  result: SPCTrainingResult;
  baselines: BaselineConfig[];
} {
  const engine = new SPCEngine(options);
  const result = engine.train(records);
  const baselines = result.statistics.map(stats => engine.toBaselineConfig(stats));

  return { result, baselines };
}