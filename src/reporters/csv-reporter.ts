/**
 * CSV 风险清单导出器
 * 将超时风险记录导出为 CSV 格式
 */

import {
  RiskItem,
  PressureLevel,
  Stage
} from '../models/types';
import { RiskDetectionResult } from '../engine/risk-detector';
import * as fs from 'fs';
import * as path from 'path';

/**
 * CSV 导出选项
 */
export interface CsvReporterOptions {
  /** 输出编码 */
  encoding?: BufferEncoding;
  /** 是否包含表头 */
  includeHeader?: boolean;
  /** 自定义字段映射 */
  fieldMapping?: Record<string, string>;
  /** 日期格式 */
  dateFormat?: string;
}

/**
 * 默认 CSV 导出选项
 */
const DEFAULT_OPTIONS: CsvReporterOptions = {
  encoding: 'utf-8',
  includeHeader: true,
  dateFormat: 'yyyy-MM-dd HH:mm:ss'
};

/**
 * 气压级别中文名称
 */
const LEVEL_NAMES: Record<PressureLevel, string> = {
  [PressureLevel.Normal]: '正常',
  [PressureLevel.Attention]: '关注',
  [PressureLevel.Warning]: '警告',
  [PressureLevel.Alert]: '告警'
};

/**
 * 环节中文名称
 */
const STAGE_NAMES: Record<Stage, string> = {
  [Stage.Appointment]: '预约',
  [Stage.CheckIn]: '报到',
  [Stage.Examination]: '检查',
  [Stage.ReportWriting]: '撰报告',
  [Stage.Review]: '审核',
  [Stage.SignOff]: '回签'
};

/**
 * CSV 表头
 */
const CSV_HEADERS = [
  '检查ID',
  '检查类型',
  '当前状态',
  '当前环节',
  '已耗时(分钟)',
  '气压指数',
  '气压级别',
  '距阈值(分钟)',
  '阈值(分钟)',
  '是否超时',
  '检测时间'
];

/**
 * CSV 风险清单导出器
 */
export class CsvReporter {
  private options: CsvReporterOptions;

  constructor(options: CsvReporterOptions = {}) {
    this.options = { ...DEFAULT_OPTIONS, ...options };
  }

  /**
   * 生成 CSV 内容
   */
  generate(riskItems: RiskItem[], detectedAt?: Date): string {
    const lines: string[] = [];
    const detectedTime = detectedAt || new Date();

    // 添加表头
    if (this.options.includeHeader !== false) {
      lines.push(CSV_HEADERS.join(','));
    }

    // 添加数据行
    for (const item of riskItems) {
      const row = this.serializeRiskItem(item, detectedTime);
      lines.push(row);
    }

    return lines.join('\n');
  }

  /**
   * 从 RiskDetectionResult 生成 CSV
   */
  generateFromResult(riskResult: RiskDetectionResult): string {
    return this.generate(riskResult.riskItems, riskResult.detectedAt);
  }

  /**
   * 将 CSV 写入文件
   */
  writeFile(csvContent: string, outputPath: string): void {
    const dir = path.dirname(outputPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(outputPath, csvContent, this.options.encoding || 'utf-8');
  }

  /**
   * 导出风险清单到文件
   */
  export(riskItems: RiskItem[], outputPath: string, detectedAt?: Date): void {
    const csvContent = this.generate(riskItems, detectedAt);
    this.writeFile(csvContent, outputPath);
  }

  /**
   * 从 RiskDetectionResult 导出到文件
   */
  exportFromResult(riskResult: RiskDetectionResult, outputPath: string): void {
    const csvContent = this.generateFromResult(riskResult);
    this.writeFile(csvContent, outputPath);
  }

  /**
   * 序列化单个风险条目为 CSV 行
   */
  private serializeRiskItem(item: RiskItem, detectedAt: Date): string {
    const fields = [
      this.escapeCsvField(item.checkId),
      this.escapeCsvField(item.checkType),
      this.escapeCsvField(item.status),
      this.escapeCsvField(STAGE_NAMES[item.currentStage] || item.currentStage),
      item.elapsedMinutes.toString(),
      item.pressure.toFixed(1),
      this.escapeCsvField(LEVEL_NAMES[item.level] || item.level),
      item.nearestThresholdMinutes !== undefined ? item.nearestThresholdMinutes.toString() : '',
      item.threshold !== undefined ? item.threshold.toString() : '',
      item.isOverdue ? '是' : '否',
      this.formatDate(detectedAt)
    ];

    return fields.join(',');
  }

  /**
   * 转义 CSV 字段
   * 如果字段包含逗号、引号或换行符，则用双引号包裹
   */
  private escapeCsvField(field: string): string {
    if (field === null || field === undefined) {
      return '';
    }

    const str = String(field);

    // 如果字段包含逗号、引号或换行符，需要用双引号包裹
    if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
      // 双引号转义：双引号替换为两个双引号
      return '"' + str.replace(/"/g, '""') + '"';
    }

    return str;
  }

  /**
   * 格式化日期
   */
  private formatDate(date: Date): string {
    const format = this.options.dateFormat || 'yyyy-MM-dd HH:mm:ss';
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    const seconds = String(date.getSeconds()).padStart(2, '0');

    return format
      .replace('yyyy', year.toString())
      .replace('MM', month)
      .replace('dd', day)
      .replace('HH', hours)
      .replace('mm', minutes)
      .replace('ss', seconds);
  }
}

/**
 * 便捷函数：生成 CSV 风险清单
 */
export function generateRiskCsv(
  riskItems: RiskItem[],
  detectedAt?: Date,
  outputPath?: string,
  options?: CsvReporterOptions
): string {
  const reporter = new CsvReporter(options);
  const csv = reporter.generate(riskItems, detectedAt);

  if (outputPath) {
    reporter.writeFile(csv, outputPath);
  }

  return csv;
}

/**
 * 便捷函数：从 RiskDetectionResult 生成 CSV
 */
export function generateRiskCsvFromResult(
  riskResult: RiskDetectionResult,
  outputPath?: string,
  options?: CsvReporterOptions
): string {
  const reporter = new CsvReporter(options);
  const csv = reporter.generateFromResult(riskResult);

  if (outputPath) {
    reporter.writeFile(csv, outputPath);
  }

  return csv;
}