/**
 * 检查类型基线管理器
 * 管理各检查类型的标准周转时间和阈值配置
 */

import * as fs from 'fs';
import * as path from 'path';
import { BaselineConfig, CheckType, Stage, BaselineLoadResult } from '../models/types';

/**
 * 默认基线配置（内置常用检查类型基线）
 * 单位：分钟
 */
export const DEFAULT_BASELINES: BaselineConfig[] = [
  {
    checkType: CheckType.XRay,
    stageDurations: {
      appointment: 30,     // 预约到报到：30分钟
      checkIn: 15,        // 报到到检查开始：15分钟
      examination: 10,    // 检查时长：10分钟
      reportWriting: 20,  // 撰报告时长：20分钟
      review: 10,         // 审核时长：10分钟
      signOff: 5          // 回签时长：5分钟
    },
    thresholds: {
      normal: 30,         // 正常上限：30分钟
      attention: 45,     // 关注阈值：45分钟
      warning: 60,       // 警告阈值：60分钟
      alert: 90          // 告警阈值：90分钟
    }
  },
  {
    checkType: CheckType.CT,
    stageDurations: {
      appointment: 60,    // 预约到报到：60分钟
      checkIn: 20,        // 报到到检查开始：20分钟
      examination: 15,    // 检查时长：15分钟
      reportWriting: 30,  // 撰报告时长：30分钟
      review: 15,         // 审核时长：15分钟
      signOff: 10         // 回签时长：10分钟
    },
    thresholds: {
      normal: 60,         // 正常上限：60分钟
      attention: 90,      // 关注阈值：90分钟
      warning: 120,      // 警告阈值：120分钟
      alert: 180         // 告警阈值：180分钟
    }
  },
  {
    checkType: CheckType.MRI,
    stageDurations: {
      appointment: 120,   // 预约到报到：120分钟
      checkIn: 30,        // 报到到检查开始：30分钟
      examination: 30,    // 检查时长：30分钟
      reportWriting: 45,  // 撰报告时长：45分钟
      review: 20,         // 审核时长：20分钟
      signOff: 10         // 回签时长：10分钟
    },
    thresholds: {
      normal: 120,        // 正常上限：120分钟
      attention: 180,     // 关注阈值：180分钟
      warning: 240,      // 警告阈值：240分钟
      alert: 360         // 告警阈值：360分钟
    }
  },
  {
    checkType: CheckType.Ultrasound,
    stageDurations: {
      appointment: 30,     // 预约到报到：30分钟
      checkIn: 10,        // 报到到检查开始：10分钟
      examination: 15,    // 检查时长：15分钟
      reportWriting: 15,  // 撰报告时长：15分钟
      review: 10,         // 审核时长：10分钟
      signOff: 5          // 回签时长：5分钟
    },
    thresholds: {
      normal: 30,         // 正常上限：30分钟
      attention: 45,      // 关注阈值：45分钟
      warning: 60,       // 警告阈值：60分钟
      alert: 90          // 告警阈值：90分钟
    }
  }
];

/**
 * 基线管理器类
 * 提供基线配置的加载、查询、更新功能
 */
export class BaselineManager {
  private baselines: Map<string, BaselineConfig> = new Map();
  private configFilePath: string | null = null;

  constructor() {
    // 初始化默认基线
    this.loadDefaultBaselines();
  }

  /**
   * 加载默认基线配置
   */
  private loadDefaultBaselines(): void {
    this.baselines.clear();
    for (const baseline of DEFAULT_BASELINES) {
      this.baselines.set(baseline.checkType, baseline);
    }
  }

  /**
   * 从 JSON 文件加载基线配置
   * @param filePath 配置文件路径
   * @returns 加载结果
   */
  loadFromFile(filePath: string): BaselineLoadResult {
    const errors: string[] = [];

    try {
      // 解析绝对路径
      const absolutePath = path.isAbsolute(filePath) ? filePath : path.resolve(process.cwd(), filePath);

      if (!fs.existsSync(absolutePath)) {
        return {
          success: false,
          configs: [],
          errors: [`配置文件不存在: ${absolutePath}`]
        };
      }

      const fileContent = fs.readFileSync(absolutePath, 'utf-8');
      const data = JSON.parse(fileContent);

      // 支持单对象或数组格式
      let configs: BaselineConfig[] = [];
      if (Array.isArray(data)) {
        configs = data;
      } else if (typeof data === 'object' && data !== null) {
        configs = [data];
      } else {
        return {
          success: false,
          configs: [],
          errors: ['配置文件格式错误：期望 JSON 对象或数组']
        };
      }

      // 验证和规范化配置
      const validatedConfigs = this.validateAndNormalizeConfigs(configs, errors);

      // 合并到现有基线（覆盖同名类型）
      for (const config of validatedConfigs) {
        this.baselines.set(config.checkType, config);
      }

      this.configFilePath = absolutePath;

      return {
        success: true,
        configs: validatedConfigs,
        errors: errors.length > 0 ? errors : undefined
      };
    } catch (error) {
      return {
        success: false,
        configs: [],
        errors: [`加载配置文件失败: ${error instanceof Error ? error.message : String(error)}`]
      };
    }
  }

  /**
   * 验证并规范化配置
   */
  private validateAndNormalizeConfigs(configs: BaselineConfig[], errors: string[]): BaselineConfig[] {
    const validated: BaselineConfig[] = [];

    for (let i = 0; i < configs.length; i++) {
      const config = configs[i];

      if (!config.checkType) {
        errors.push(`配置[${i}]：缺少 checkType 字段`);
        continue;
      }

      if (!config.stageDurations) {
        errors.push(`配置[${i}]（${config.checkType}）：缺少 stageDurations 字段`);
        continue;
      }

      // 验证环节时长
      const requiredStages: Stage[] = [
        Stage.Appointment,
        Stage.CheckIn,
        Stage.Examination,
        Stage.ReportWriting,
        Stage.Review,
        Stage.SignOff
      ];

      for (const stage of requiredStages) {
        const duration = config.stageDurations[stage];
        if (typeof duration !== 'number' || duration < 0) {
          errors.push(`配置[${i}]（${config.checkType}）：stageDurations.${stage} 应为非负数字`);
        }
      }

      // 验证阈值
      if (!config.thresholds) {
        errors.push(`配置[${i}]（${config.checkType}）：缺少 thresholds 字段`);
        continue;
      }

      const requiredThresholds: (keyof BaselineConfig['thresholds'])[] = ['normal', 'attention', 'warning', 'alert'];
      for (const threshold of requiredThresholds) {
        const value = config.thresholds[threshold];
        if (typeof value !== 'number' || value < 0) {
          errors.push(`配置[${i}]（${config.checkType}）：thresholds.${threshold} 应为非负数字`);
        }
      }

      // 验证阈值递增关系
      if (config.thresholds.normal >= config.thresholds.attention) {
        errors.push(`配置[${i}]（${config.checkType}）：thresholds.normal < thresholds.attention`);
      }
      if (config.thresholds.attention >= config.thresholds.warning) {
        errors.push(`配置[${i}]（${config.checkType}）：thresholds.attention < thresholds.warning`);
      }
      if (config.thresholds.warning >= config.thresholds.alert) {
        errors.push(`配置[${i}]（${config.checkType}）：thresholds.warning < thresholds.alert`);
      }

      validated.push({
        checkType: config.checkType,
        stageDurations: {
          appointment: config.stageDurations.appointment ?? 0,
          checkIn: config.stageDurations.checkIn ?? 0,
          examination: config.stageDurations.examination ?? 0,
          reportWriting: config.stageDurations.reportWriting ?? 0,
          review: config.stageDurations.review ?? 0,
          signOff: config.stageDurations.signOff ?? 0
        },
        thresholds: {
          normal: config.thresholds.normal ?? 30,
          attention: config.thresholds.attention ?? 45,
          warning: config.thresholds.warning ?? 60,
          alert: config.thresholds.alert ?? 90
        },
        statistics: config.statistics
      });
    }

    return validated;
  }

  /**
   * 根据检查类型获取基线配置
   * @param checkType 检查类型
   * @returns 基线配置，如果不存在返回 undefined
   */
  getBaseline(checkType: string): BaselineConfig | undefined {
    return this.baselines.get(checkType);
  }

  /**
   * 获取所有基线配置
   */
  getAllBaselines(): BaselineConfig[] {
    return Array.from(this.baselines.values());
  }

  /**
   * 获取所有已注册的类型
   */
  getRegisteredTypes(): string[] {
    return Array.from(this.baselines.keys());
  }

  /**
   * 添加或更新基线配置
   * @param config 基线配置
   */
  setBaseline(config: BaselineConfig): void {
    this.baselines.set(config.checkType, config);
  }

  /**
   * 移除基线配置
   * @param checkType 检查类型
   * @returns 是否成功移除
   */
  removeBaseline(checkType: string): boolean {
    return this.baselines.delete(checkType);
  }

  /**
   * 获取指定环节的标准时长
   * @param checkType 检查类型
   * @param stage 环节
   * @returns 标准时长（分钟），如果不存在返回 0
   */
  getStageDuration(checkType: string, stage: Stage): number {
    const baseline = this.baselines.get(checkType);
    if (!baseline) {
      return 0;
    }
    return baseline.stageDurations[stage] ?? 0;
  }

  /**
   * 获取指定检查类型的阈值
   * @param checkType 检查类型
   * @returns 阈值配置，如果不存在返回 undefined
   */
  getThresholds(checkType: string): BaselineConfig['thresholds'] | undefined {
    const baseline = this.baselines.get(checkType);
    return baseline?.thresholds;
  }

  /**
   * 计算总标准周转时间（所有环节之和）
   * @param checkType 检查类型
   * @returns 总标准时长（分钟）
   */
  getTotalStandardDuration(checkType: string): number {
    const baseline = this.baselines.get(checkType);
    if (!baseline) {
      return 0;
    }
    const durations = baseline.stageDurations;
    return (
      durations.appointment +
      durations.checkIn +
      durations.examination +
      durations.reportWriting +
      durations.review +
      durations.signOff
    );
  }

  /**
   * 重置为默认基线配置
   */
  resetToDefault(): void {
    this.loadDefaultBaselines();
    this.configFilePath = null;
  }

  /**
   * 保存当前配置到文件
   * @param filePath 输出文件路径
   */
  saveToFile(filePath: string): boolean {
    try {
      const absolutePath = path.isAbsolute(filePath) ? filePath : path.resolve(process.cwd(), filePath);
      const configs = this.getAllBaselines();
      const jsonContent = JSON.stringify(configs, null, 2);
      fs.writeFileSync(absolutePath, jsonContent, 'utf-8');
      this.configFilePath = absolutePath;
      return true;
    } catch (error) {
      console.error('保存基线配置失败:', error);
      return false;
    }
  }

  /**
   * 获取当前配置文件路径
   */
  getConfigFilePath(): string | null {
    return this.configFilePath;
  }

  /**
   * 检查是否有加载外部配置
   */
  hasExternalConfig(): boolean {
    return this.configFilePath !== null;
  }
}

// 便捷函数：创建默认基线管理器
export function createBaselineManager(): BaselineManager {
  return new BaselineManager();
}

// 便捷函数：从文件加载基线
export function loadBaselinesFromFile(filePath: string): BaselineLoadResult {
  const manager = new BaselineManager();
  return manager.loadFromFile(filePath);
}
