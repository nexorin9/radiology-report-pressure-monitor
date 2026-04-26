/**
 * JSON 数据加载器
 * 支持从 JSON 文件加载检查记录数据
 */

import * as fs from 'fs';
import {
  CheckRecord,
  CheckStatus,
  CheckType,
  DataLoadResult
} from '../models';

/**
 * JSON 加载器选项
 */
export interface JsonLoaderOptions {
  /** 文件路径 */
  filePath?: string;
  /** 日期格式 */
  dateFormat?: string;
  /** 编码 */
  encoding?: BufferEncoding;
}

/**
 * JSON 记录原始格式（与 CSV 字段映射对应）
 */
interface RawJsonRecord {
  id?: string;
  checkType?: string;
  patientId?: string;
  appointmentTime?: string | Date;
  checkInTime?: string | Date;
  examinationStartTime?: string | Date;
  examinationEndTime?: string | Date;
  reportWriteStartTime?: string | Date;
  reportSubmitTime?: string | Date;
  reviewStartTime?: string | Date;
  signOffTime?: string | Date;
  status?: string;
  [key: string]: unknown;
}

/**
 * JSON 文件格式
 */
interface JsonDataFile {
  records?: RawJsonRecord[];
  data?: RawJsonRecord[];
  checks?: RawJsonRecord[];
  items?: RawJsonRecord[];
}

/**
 * 解析日期字符串
 */
function parseDate(dateStr: string | Date | undefined, dateFormat?: string): Date | undefined {
  if (!dateStr) {
    return undefined;
  }

  // 如果已经是 Date 对象
  if (dateStr instanceof Date) {
    return isNaN(dateStr.getTime()) ? undefined : dateStr;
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
    return CheckType.XRay;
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
 * 规范化字段名（支持中文和英文变体）
 */
function normalizeFieldName(fieldName: string): string {
  const normalized = fieldName.toLowerCase().trim();

  const fieldMap: Record<string, string> = {
    '检查id': 'id',
    'id': 'id',
    '检查类型': 'checkType',
    'checktype': 'checkType',
    'type': 'checkType',
    '患者id': 'patientId',
    'patientid': 'patientId',
    'patient_id': 'patientId',
    '预约时间': 'appointmentTime',
    'appointmenttime': 'appointmentTime',
    'appointment_time': 'appointmentTime',
    'appointtime': 'appointmentTime',
    '报到时间': 'checkInTime',
    'checkintime': 'checkInTime',
    'check_in_time': 'checkInTime',
    '检查开始时间': 'examinationStartTime',
    'examinationstarttime': 'examinationStartTime',
    'examination_start_time': 'examinationStartTime',
    '检查结束时间': 'examinationEndTime',
    'examinationendtime': 'examinationEndTime',
    'examination_end_time': 'examinationEndTime',
    '撰报告开始时间': 'reportWriteStartTime',
    'reportwritestarttime': 'reportWriteStartTime',
    'report_write_start_time': 'reportWriteStartTime',
    'reportwritestart': 'reportWriteStartTime',
    '报告提交时间': 'reportSubmitTime',
    'reportsubmittime': 'reportSubmitTime',
    'report_submit_time': 'reportSubmitTime',
    'reportsubmit': 'reportSubmitTime',
    '审核开始时间': 'reviewStartTime',
    'reviewstarttime': 'reviewStartTime',
    'review_start_time': 'reviewStartTime',
    'reviewstart': 'reviewStartTime',
    '回签时间': 'signOffTime',
    'signofftime': 'signOffTime',
    'sign_off_time': 'signOffTime',
    'signoff': 'signOffTime',
    '状态': 'status',
    'status': 'status',
  };

  return fieldMap[normalized] || fieldName;
}

/**
 * JSON 加载器类
 */
export class JsonLoader {
  private dateFormat?: string;
  private encoding: BufferEncoding;

  constructor(options?: Partial<JsonLoaderOptions>) {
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
      return this.parseContent(fileContent);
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
   * 解析 JSON 内容
   */
  parseContent(content: string): DataLoadResult<CheckRecord> {
    const errors: string[] = [];
    const records: CheckRecord[] = [];

    try {
      // 解析 JSON
      const jsonData = JSON.parse(content);

      // 获取记录数组
      const rawRecords = this.extractRecords(jsonData);

      if (!Array.isArray(rawRecords)) {
        return {
          success: false,
          data: [],
          errors: ['JSON 数据格式错误：期望 records/data/checks/items 之一为数组'],
          totalCount: 0,
          loadedCount: 0
        };
      }

      // 解析每条记录
      for (let i = 0; i < rawRecords.length; i++) {
        try {
          const record = this.parseRecord(rawRecords[i], i);
          if (record) {
            records.push(record);
          }
        } catch (error) {
          const errorMessage = error instanceof Error ? error.message : String(error);
          errors.push(`记录 ${i + 1}: ${errorMessage}`);
        }
      }

      return {
        success: errors.length === 0,
        data: records,
        errors: errors.length > 0 ? errors : undefined,
        totalCount: rawRecords.length,
        loadedCount: records.length
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      return {
        success: false,
        data: [],
        errors: [`JSON 解析失败: ${errorMessage}`],
        totalCount: 0,
        loadedCount: 0
      };
    }
  }

  /**
   * 从 JSON 对象中提取记录数组
   */
  private extractRecords(jsonData: JsonDataFile | RawJsonRecord[]): RawJsonRecord[] {
    // 如果是数组，直接返回
    if (Array.isArray(jsonData)) {
      return jsonData;
    }

    // 尝试从对象属性中获取
    if (jsonData.records && Array.isArray(jsonData.records)) {
      return jsonData.records;
    }
    if (jsonData.data && Array.isArray(jsonData.data)) {
      return jsonData.data;
    }
    if (jsonData.checks && Array.isArray(jsonData.checks)) {
      return jsonData.checks;
    }
    if (jsonData.items && Array.isArray(jsonData.items)) {
      return jsonData.items;
    }

    // 如果是单个对象
    if (typeof jsonData === 'object' && jsonData !== null) {
      return [jsonData as RawJsonRecord];
    }

    return [];
  }

  /**
   * 解析单条记录
   */
  private parseRecord(raw: RawJsonRecord, index: number): CheckRecord | null {
    // 规范化字段名
    const normalized: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(raw)) {
      normalized[normalizeFieldName(key)] = value;
    }

    const id = normalized.id as string | undefined;

    if (!id) {
      throw new Error('缺少检查ID字段');
    }

    const record: CheckRecord = {
      id,
      checkType: parseCheckType(normalized.checkType as string | undefined),
      status: CheckStatus.Pending,
      ext: {}
    };

    // 可选字段
    if (normalized.patientId) {
      record.patientId = normalized.patientId as string;
    }

    // 时间字段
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
      const value = normalized[field];
      if (value) {
        const date = parseDate(value as string | Date, this.dateFormat);
        if (date) {
          (record as unknown as Record<string, unknown>)[field] = date;
        }
      }
    }

    // 状态
    if (normalized.status) {
      record.status = parseStatus(normalized.status as string);
    }

    // 收集其他字段到 ext
    const knownFields = new Set([
      'id', 'checkType', 'patientId', 'appointmentTime', 'checkInTime',
      'examinationStartTime', 'examinationEndTime', 'reportWriteStartTime',
      'reportSubmitTime', 'reviewStartTime', 'signOffTime', 'status'
    ]);

    for (const [key, value] of Object.entries(normalized)) {
      if (!knownFields.has(key)) {
        record.ext = record.ext || {};
        record.ext[key] = value;
      }
    }

    return record;
  }

  /**
   * 设置日期格式
   */
  setDateFormat(format: string): void {
    this.dateFormat = format;
  }

  /**
   * 获取日期格式
   */
  getDateFormat(): string | undefined {
    return this.dateFormat;
  }
}

/**
 * 便捷函数：从文件加载 JSON
 */
export async function loadJsonData(
  filePath: string,
  options?: { dateFormat?: string; encoding?: BufferEncoding }
): Promise<DataLoadResult<CheckRecord>> {
  const loader = new JsonLoader({
    filePath,
    dateFormat: options?.dateFormat,
    encoding: options?.encoding
  });

  return loader.loadFromFile(filePath);
}

export default JsonLoader;