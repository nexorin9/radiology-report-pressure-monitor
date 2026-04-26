/**
 * CSV 数据加载器
 * 支持从 CSV 文件加载检查记录数据
 */

import * as fs from 'fs';
import * as path from 'path';
import { parse } from 'csv-parse';
import {
  CheckRecord,
  CheckStatus,
  CheckType,
  FieldMapping,
  DEFAULT_FIELD_MAPPING,
  DataLoadResult
} from '../models';

/**
 * CSV 加载器选项
 */
export interface CsvLoaderOptions {
  /** 文件路径 */
  filePath: string;
  /** 字段映射配置 */
  fieldMapping?: FieldMapping;
  /** 是否包含表头 */
  hasHeader?: boolean;
  /** 日期格式 */
  dateFormat?: string;
  /** 编码 */
  encoding?: BufferEncoding;
}

/**
 * 解析日期字符串
 */
function parseDate(dateStr: string | undefined, dateFormat?: string): Date | undefined {
  if (!dateStr || dateStr.trim() === '') {
    return undefined;
  }

  // 尝试多种日期格式
  const formats = dateFormat ? [dateFormat] : [
    'YYYY-MM-DD HH:mm:ss',
    'YYYY/MM/DD HH:mm:ss',
    'YYYY-MM-DDTHH:mm:ss',
    'YYYY-MM-DD',
    'DD/MM/YYYY HH:mm:ss',
    'MM/DD/YYYY HH:mm:ss',
    'yyyy-MM-dd HH:mm:ss',
    'yyyy/MM/dd HH:mm:ss',
    'yyyy-MM-dd',
  ];

  for (const fmt of formats) {
    try {
      // 简单日期解析
      const normalized = dateStr.trim().replace(/\//g, '-');
      const date = new Date(normalized);
      if (!isNaN(date.getTime())) {
        return date;
      }
    } catch {
      continue;
    }
  }

  // 最后尝试直接解析
  const date = new Date(dateStr);
  if (!isNaN(date.getTime())) {
    return date;
  }

  return undefined;
}

/**
 * 解析状态字符串
 */
function parseStatus(statusStr: string | undefined): CheckStatus {
  if (!statusStr || statusStr.trim() === '') {
    return CheckStatus.Pending;
  }

  const normalized = statusStr.trim().toLowerCase();

  const statusMap: Record<string, CheckStatus> = {
    'pending': CheckStatus.Pending,
    '待检查': CheckStatus.Pending,
    '待检': CheckStatus.Pending,
    'examining': CheckStatus.Examining,
    '检查中': CheckStatus.Examining,
    'reporting': CheckStatus.Reporting,
    '撰报告中': CheckStatus.Reporting,
    '写报告': CheckStatus.Reporting,
    'reviewing': CheckStatus.Reviewing,
    '审核中': CheckStatus.Reviewing,
    'signed': CheckStatus.Signed,
    '已回签': CheckStatus.Signed,
    '回签': CheckStatus.Signed,
    '已完成': CheckStatus.Signed,
    'cancelled': CheckStatus.Cancelled,
    '已取消': CheckStatus.Cancelled,
    '取消': CheckStatus.Cancelled,
  };

  return statusMap[normalized] || CheckStatus.Pending;
}

/**
 * 解析检查类型字符串
 */
function parseCheckType(typeStr: string | undefined): CheckType | string {
  if (!typeStr || typeStr.trim() === '') {
    return CheckType.XRay; // 默认X光
  }

  const normalized = typeStr.trim().toLowerCase();

  const typeMap: Record<string, CheckType> = {
    'x光': CheckType.XRay,
    'x-ray': CheckType.XRay,
    'xray': CheckType.XRay,
    'xr': CheckType.XRay,
    'cr': CheckType.XRay,
    'dr': CheckType.XRay,
    'ct': CheckType.CT,
    'mri': CheckType.MRI,
    '核磁': CheckType.MRI,
    '核磁共振': CheckType.MRI,
    'b超': CheckType.Ultrasound,
    '超声': CheckType.Ultrasound,
    'ultrasound': CheckType.Ultrasound,
    '彩超': CheckType.Ultrasound,
  };

  return typeMap[normalized] || typeStr;
}

/**
 * CSV 加载器类
 */
export class CsvLoader {
  private fieldMapping: FieldMapping;
  private hasHeader: boolean;
  private dateFormat?: string;
  private encoding: BufferEncoding;

  constructor(options?: Partial<CsvLoaderOptions>) {
    this.fieldMapping = options?.fieldMapping || DEFAULT_FIELD_MAPPING;
    this.hasHeader = options?.hasHeader !== false;
    this.dateFormat = options?.dateFormat;
    this.encoding = options?.encoding || 'utf8';
  }

  /**
   * 从文件加载检查记录
   */
  async loadFromFile(filePath: string): Promise<DataLoadResult<CheckRecord>> {
    const errors: string[] = [];
    const records: CheckRecord[] = [];

    try {
      // 检查文件是否存在
      if (!fs.existsSync(filePath)) {
        return {
          success: false,
          data: [],
          errors: [`文件不存在: ${filePath}`],
          totalCount: 0,
          loadedCount: 0
        };
      }

      // 读取文件内容
      const fileContent = await fs.promises.readFile(filePath, this.encoding);
      return this.parseContent(fileContent, path.basename(filePath));
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      return {
        success: false,
        data: [],
        errors: [`加载文件失败: ${errorMessage}`],
        totalCount: 0,
        loadedCount: 0
      };
    }
  }

  /**
   * 解析 CSV 内容
   */
  parseContent(content: string, sourceName?: string): DataLoadResult<CheckRecord> {
    const errors: string[] = [];
    const records: CheckRecord[] = [];
    let rowNumber = 0;

    // 由于 csv-parse 是流式的，我们用同步方式处理
    const contentLines = content.split('\n').filter(line => line.trim());

    // 处理空 CSV 的情况
    if (contentLines.length === 0) {
      return {
        success: false,
        data: [],
        errors: ['CSV内容为空'],
        totalCount: 0,
        loadedCount: 0
      };
    }

    const headers = this.hasHeader ? contentLines[0].split(',').map(h => h.trim()) : null;

    for (let i = (this.hasHeader ? 1 : 0); i < contentLines.length; i++) {
      rowNumber++;
      const line = contentLines[i].trim();
      if (!line) continue;

      try {
        const record = this.parseRow(line, headers, rowNumber);
        if (record) {
          records.push(record);
        }
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        errors.push(`行 ${rowNumber}: ${errorMessage}`);
      }
    }

    return {
      success: errors.length === 0,
      data: records,
      errors: errors.length > 0 ? errors : undefined,
      totalCount: records.length + errors.length,
      loadedCount: records.length
    };
  }

  /**
   * 解析单行数据
   */
  private parseRow(line: string, headers: string[] | null, rowNumber: number): CheckRecord | null {
    // 简单 CSV 解析（处理引号包围的字段）
    const values = this.parseCSVLine(line);

    if (values.length === 0) {
      return null;
    }

    // 获取字段映射
    let mapping: Record<string, number>;
    if (headers && this.hasHeader) {
      mapping = this.mapHeadersToFields(headers);
    } else {
      // 没有表头时，将 fieldMapping 的值（列索引）转换为 field -> index
      mapping = this.convertFieldMappingToIndex(this.fieldMapping);
    }

    // 构建记录
    const record: Partial<CheckRecord> = {
      id: this.getValue(values, mapping, 'id', rowNumber),
      checkType: this.getValue(values, mapping, 'checkType', rowNumber),
      status: CheckStatus.Pending,
      ext: {}
    };

    if (!record.id) {
      throw new Error('缺少检查ID字段');
    }

    // 解析检查类型
    record.checkType = parseCheckType(record.checkType as string);

    // 解析状态
    const statusStr = this.getValue(values, mapping, 'status', rowNumber);
    record.status = parseStatus(statusStr);

    // 解析时间字段
    const timeFields: (keyof CheckRecord)[] = [
      'appointmentTime',
      'checkInTime',
      'examinationStartTime',
      'examinationEndTime',
      'reportWriteStartTime',
      'reportSubmitTime',
      'reviewStartTime',
      'signOffTime'
    ];

    for (const field of timeFields) {
      const value = this.getValue(values, mapping, field, rowNumber);
      if (value) {
        const date = parseDate(value, this.dateFormat);
        if (date) {
          (record as Record<string, unknown>)[field] = date;
        }
      }
    }

    return record as CheckRecord;
  }

  /**
   * 简单 CSV 行解析
   */
  private parseCSVLine(line: string): string[] {
    const values: string[] = [];
    let current = '';
    let inQuotes = false;

    for (let i = 0; i < line.length; i++) {
      const char = line[i];

      if (char === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (char === ',' && !inQuotes) {
        values.push(current.trim());
        current = '';
      } else {
        current += char;
      }
    }

    values.push(current.trim());
    return values;
  }

  /**
   * 将表头映射到字段（header名称 -> 列索引）
   */
  private mapHeadersToFields(headers: string[]): Record<string, number> {
    const mapping: Record<string, number> = {};

    for (let i = 0; i < headers.length; i++) {
      const header = headers[i].trim();
      const normalized = header.toLowerCase();

      // 首先检查自定义 fieldMapping 中是否有匹配的字段名
      const customFieldEntry = Object.entries(this.fieldMapping).find(([_, value]) => {
        return typeof value === 'string' && value.toLowerCase() === normalized;
      });

      if (customFieldEntry) {
        mapping[customFieldEntry[0]] = i;
        continue;
      }

      // 其次查找 DEFAULT_FIELD_MAPPING 中是否有匹配的字段名
      const fieldName = Object.keys(DEFAULT_FIELD_MAPPING).find(key => {
        const defaultVal = DEFAULT_FIELD_MAPPING[key as keyof FieldMapping];
        return typeof defaultVal === 'string' &&
          defaultVal.toLowerCase() === normalized;
      });

      if (fieldName) {
        mapping[fieldName] = i;
      }
    }

    return mapping;
  }

  /**
   * 将 FieldMapping 转换为 field -> 列索引
   * 假设 fieldMapping 的值是列索引（字符串形式的数字）
   */
  private convertFieldMappingToIndex(fieldMapping: FieldMapping): Record<string, number> {
    const mapping: Record<string, number> = {};

    for (const [field, value] of Object.entries(fieldMapping)) {
      if (value !== undefined) {
        const index = parseInt(value, 10);
        if (!isNaN(index) && index >= 0) {
          mapping[field] = index;
        }
      }
    }

    return mapping;
  }

  /**
   * 根据字段映射获取值
   */
  private getValue(values: string[], mapping: Record<string, number>, field: string, rowNumber: number): string | undefined {
    const columnIndex = mapping[field];
    if (columnIndex === undefined) {
      return undefined;
    }

    if (columnIndex >= 0 && columnIndex < values.length) {
      return values[columnIndex];
    }

    return undefined;
  }

  /**
   * 设置字段映射
   */
  setFieldMapping(mapping: FieldMapping | undefined): void {
    this.fieldMapping = mapping || DEFAULT_FIELD_MAPPING;
  }

  /**
   * 获取当前字段映射
   */
  getFieldMapping(): FieldMapping {
    return this.fieldMapping;
  }
}

/**
 * 便捷函数：从文件加载 CSV
 */
export async function loadCsvData(
  filePath: string,
  fieldMapping?: FieldMapping,
  options?: { hasHeader?: boolean; dateFormat?: string; encoding?: BufferEncoding }
): Promise<DataLoadResult<CheckRecord>> {
  const loader = new CsvLoader({
    filePath,
    fieldMapping,
    hasHeader: options?.hasHeader,
    dateFormat: options?.dateFormat,
    encoding: options?.encoding
  });

  return loader.loadFromFile(filePath);
}

export default CsvLoader;
