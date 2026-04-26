/**
 * Excel 数据加载器
 * 支持从 Excel 文件（.xlsx/.xls）加载检查记录数据
 */

import * as fs from 'fs';
import ExcelJS from 'exceljs';
import {
  CheckRecord,
  CheckStatus,
  CheckType,
  FieldMapping,
  DEFAULT_FIELD_MAPPING,
  DataLoadResult
} from '../models';

/**
 * Excel 加载器选项
 */
export interface ExcelLoaderOptions {
  /** 文件路径 */
  filePath: string;
  /** 字段映射配置 */
  fieldMapping?: FieldMapping;
  /** 工作表名称或索引（默认0） */
  sheetIndex?: number | string;
  /** 日期格式 */
  dateFormat?: string;
  /** 是否跳过空行 */
  skipEmptyRows?: boolean;
}

/**
 * 解析日期字符串
 */
function parseDate(dateStr: string | number | Date | undefined, dateFormat?: string): Date | undefined {
  if (dateStr === undefined || dateStr === null || dateStr === '') {
    return undefined;
  }

  // 如果已经是 Date 类型
  if (dateStr instanceof Date) {
    return isNaN(dateStr.getTime()) ? undefined : dateStr;
  }

  // 处理 Excel 日期数字（序列号）
  if (typeof dateStr === 'number') {
    // Excel 日期序列号从 1900-01-01 开始，但有一个bug（1900年被误认为是闰年）
    // 所以如果数字 > 60，需要减1
    const excelEpoch = new Date(1899, 11, 30); // 1900-01-01 的前一天
    const date = new Date(excelEpoch.getTime() + dateStr * 24 * 60 * 60 * 1000);
    return isNaN(date.getTime()) ? undefined : date;
  }

  // 字符串解析
  const strVal = String(dateStr).trim();
  if (strVal === '') {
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
      const normalized = strVal.replace(/\//g, '-');
      const date = new Date(normalized);
      if (!isNaN(date.getTime())) {
        return date;
      }
    } catch {
      continue;
    }
  }

  // 最后尝试直接解析
  const date = new Date(strVal);
  if (!isNaN(date.getTime())) {
    return date;
  }

  return undefined;
}

/**
 * 解析状态字符串
 */
function parseStatus(statusStr: string | undefined): CheckStatus {
  if (!statusStr || String(statusStr).trim() === '') {
    return CheckStatus.Pending;
  }

  const normalized = String(statusStr).trim().toLowerCase();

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
  if (!typeStr || String(typeStr).trim() === '') {
    return CheckType.XRay;
  }

  const normalized = String(typeStr).trim().toLowerCase();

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

  return typeMap[normalized] || String(typeStr);
}

/**
 * Excel 加载器类
 */
export class ExcelLoader {
  private fieldMapping: FieldMapping;
  private sheetIndex: number | string;
  private dateFormat?: string;
  private skipEmptyRows: boolean;

  constructor(options?: Partial<ExcelLoaderOptions>) {
    this.fieldMapping = options?.fieldMapping || DEFAULT_FIELD_MAPPING;
    this.sheetIndex = options?.sheetIndex ?? 1; // ExcelJS 使用 1-based 索引
    this.dateFormat = options?.dateFormat;
    this.skipEmptyRows = options?.skipEmptyRows ?? true;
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

      // 检查文件扩展名
      const ext = filePath.toLowerCase().split('.').pop();
      if (ext !== 'xlsx' && ext !== 'xls') {
        return {
          success: false,
          data: [],
          errors: [`不支持的文件格式: .${ext}，仅支持 .xlsx 和 .xls`],
          totalCount: 0,
          loadedCount: 0
        };
      }

      // 创建工作簿并读取文件
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.readFile(filePath);

      // 获取工作表
      const worksheet = workbook.getWorksheet(this.sheetIndex);

      if (!worksheet) {
        return {
          success: false,
          data: [],
          errors: [`找不到指定的工作表: ${this.sheetIndex}`],
          totalCount: 0,
          loadedCount: 0
        };
      }

      // 解析表头
      const headerRow = worksheet.getRow(1);
      const headers = this.extractHeaders(headerRow);
      const mapping = this.mapHeadersToFields(headers);

      // 遍历数据行
      worksheet.eachRow((row, rowNumber) => {
        if (rowNumber === 1) {
          return; // 跳过表头
        }

        try {
          const record = this.parseRow(row, mapping, rowNumber);
          if (record) {
            if (this.skipEmptyRows && !record.id) {
              return; // 跳过空行
            }
            records.push(record);
          }
        } catch (error) {
          const errorMessage = error instanceof Error ? error.message : String(error);
          errors.push(`行 ${rowNumber}: ${errorMessage}`);
        }
      });

      return {
        success: errors.length === 0,
        data: records,
        errors: errors.length > 0 ? errors : undefined,
        totalCount: records.length + errors.length,
        loadedCount: records.length
      };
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
   * 从工作表加载检查记录（直接传入worksheet对象）
   */
  loadFromWorksheet(worksheet: ExcelJS.Worksheet): DataLoadResult<CheckRecord> {
    const errors: string[] = [];
    const records: CheckRecord[] = [];

    try {
      // 解析表头
      const headerRow = worksheet.getRow(1);
      const headers = this.extractHeaders(headerRow);
      const mapping = this.mapHeadersToFields(headers);

      // 遍历数据行
      worksheet.eachRow((row, rowNumber) => {
        if (rowNumber === 1) {
          return; // 跳过表头
        }

        try {
          const record = this.parseRow(row, mapping, rowNumber);
          if (record) {
            if (this.skipEmptyRows && !record.id) {
              return; // 跳过空行
            }
            records.push(record);
          }
        } catch (error) {
          const errorMessage = error instanceof Error ? error.message : String(error);
          errors.push(`行 ${rowNumber}: ${errorMessage}`);
        }
      });

      return {
        success: errors.length === 0,
        data: records,
        errors: errors.length > 0 ? errors : undefined,
        totalCount: records.length + errors.length,
        loadedCount: records.length
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      return {
        success: false,
        data: [],
        errors: [`解析工作表失败: ${errorMessage}`],
        totalCount: 0,
        loadedCount: 0
      };
    }
  }

  /**
   * 从表头行提取字段名数组
   */
  private extractHeaders(headerRow: ExcelJS.Row): string[] {
    const headers: string[] = [];
    headerRow.eachCell((cell, colNumber) => {
      const value = cell.value;
      if (value !== undefined && value !== null) {
        headers[colNumber - 1] = String(value).trim();
      } else {
        headers[colNumber - 1] = '';
      }
    });
    return headers;
  }

  /**
   * 将表头映射到字段（header名称 -> 列索引）
   */
  private mapHeadersToFields(headers: string[]): Record<string, number> {
    const mapping: Record<string, number> = {};

    for (let i = 0; i < headers.length; i++) {
      const header = headers[i].trim();
      if (!header) continue;

      const normalized = header.toLowerCase();

      // 查找对应的字段名 - 使用 fieldMapping（支持自定义映射）
      const fieldName = Object.keys(this.fieldMapping).find(key => {
        const mappedVal = this.fieldMapping[key as keyof FieldMapping];
        return typeof mappedVal === 'string' &&
          mappedVal.toLowerCase() === normalized;
      });

      if (fieldName) {
        mapping[fieldName] = i;
      }
    }

    return mapping;
  }

  /**
   * 解析单行数据
   */
  private parseRow(row: ExcelJS.Row, mapping: Record<string, number>, rowNumber: number): CheckRecord | null {
    const getValue = (field: string): string | undefined => {
      const colIndex = mapping[field];
      if (colIndex === undefined) {
        return undefined;
      }

      const cell = row.getCell(colIndex + 1); // ExcelJS 列索引从1开始
      if (!cell || cell.value === undefined || cell.value === null) {
        return undefined;
      }

      // 处理不同类型的单元格值
      const value = cell.value;
      if (typeof value === 'string') {
        return value.trim();
      } else if (typeof value === 'number') {
        // 检查是否是日期类型
        if (cell.type === ExcelJS.ValueType.Date || (cell.numFmt && String(cell.numFmt).toLowerCase().includes('yyyy'))) {
          return value as unknown as string; // 返回数字，后续按日期解析
        }
        return String(value);
      } else if (value instanceof Date) {
        return value as unknown as string; // 返回Date，后续按日期解析
      } else {
        return String(value);
      }
    };

    // 构建记录
    const id = getValue('id');
    if (!id) {
      return null; // 跳过没有ID的行
    }

    const checkTypeStr = getValue('checkType');
    const statusStr = getValue('status');

    const record: CheckRecord = {
      id,
      checkType: parseCheckType(checkTypeStr),
      status: parseStatus(statusStr),
      ext: {}
    };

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
      const value = getValue(field);
      if (value !== undefined) {
        const date = parseDate(value, this.dateFormat);
        if (date) {
          (record as unknown as Record<string, unknown>)[field] = date;
        }
      }
    }

    // 解析可选字段
    const patientId = getValue('patientId') || getValue('patientId');
    if (patientId) {
      record.patientId = patientId;
    }

    return record;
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

  /**
   * 设置工作表
   */
  setSheet(sheetIndex: number | string): void {
    this.sheetIndex = sheetIndex;
  }
}

/**
 * 便捷函数：从文件加载 Excel 数据
 */
export async function loadExcelData(
  filePath: string,
  fieldMapping?: FieldMapping,
  options?: { sheetIndex?: number | string; dateFormat?: string; skipEmptyRows?: boolean }
): Promise<DataLoadResult<CheckRecord>> {
  const loader = new ExcelLoader({
    filePath,
    fieldMapping,
    sheetIndex: options?.sheetIndex,
    dateFormat: options?.dateFormat,
    skipEmptyRows: options?.skipEmptyRows
  });

  return loader.loadFromFile(filePath);
}

export default ExcelLoader;