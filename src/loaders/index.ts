/**
 * 多格式数据加载器入口
 * 根据文件扩展名自动选择加载器，支持 CSV/Excel/JSON 格式
 */

import * as path from 'path';
import { CheckRecord, DataLoadResult } from '../models';
import { CsvLoader, CsvLoaderOptions } from './csv-loader';
import { ExcelLoader, ExcelLoaderOptions } from './excel-loader';
import { JsonLoader, JsonLoaderOptions } from './json-loader';

/**
 * 加载器选项（通用）
 */
export interface LoaderOptions {
  /** 文件路径 */
  filePath: string;
  /** 字段映射配置（CSV/Excel 专用） */
  fieldMapping?: Record<string, string>;
  /** 是否包含表头（CSV 专用，默认 true） */
  hasHeader?: boolean;
  /** 日期格式 */
  dateFormat?: string;
  /** 编码 */
  encoding?: BufferEncoding;
  /** 工作表名称或索引（Excel 专用） */
  sheetIndex?: number | string;
  /** 是否跳过空行（Excel 专用） */
  skipEmptyRows?: boolean;
}

/**
 * 支持的文件格式
 */
export type SupportedFormat = 'csv' | 'excel' | 'json';

/**
 * 获取文件格式
 * @param filePath 文件路径
 * @returns 文件格式
 */
export function getFileFormat(filePath: string): SupportedFormat | null {
  const ext = path.extname(filePath).toLowerCase();

  switch (ext) {
    case '.csv':
      return 'csv';
    case '.xlsx':
    case '.xls':
      return 'excel';
    case '.json':
      return 'json';
    default:
      return null;
  }
}

/**
 * 统一数据加载器
 */
export class UnifiedLoader {
  private csvLoader: CsvLoader;
  private excelLoader: ExcelLoader;
  private jsonLoader: JsonLoader;

  constructor() {
    this.csvLoader = new CsvLoader();
    this.excelLoader = new ExcelLoader();
    this.jsonLoader = new JsonLoader();
  }

  /**
   * 加载检查记录数据（自动识别格式）
   * @param filePath 文件路径
   * @param options 加载选项
   * @returns 加载结果
   */
  async load(filePath: string, options?: Partial<LoaderOptions>): Promise<DataLoadResult<CheckRecord>> {
    const format = getFileFormat(filePath);

    if (!format) {
      return {
        success: false,
        data: [],
        errors: [`不支持的文件格式: ${path.extname(filePath)}，支持的格式：.csv, .xlsx, .xls, .json`],
        totalCount: 0,
        loadedCount: 0
      };
    }

    // 根据格式加载数据
    switch (format) {
      case 'csv':
        return this.loadCsv(filePath, options);
      case 'excel':
        return this.loadExcel(filePath, options);
      case 'json':
        return this.loadJson(filePath, options);
    }
  }

  /**
   * 加载 CSV 文件
   */
  private async loadCsv(filePath: string, options?: Partial<LoaderOptions>): Promise<DataLoadResult<CheckRecord>> {
    try {
      const csvOptions: CsvLoaderOptions = {
        filePath,
        fieldMapping: options?.fieldMapping as any,
        hasHeader: options?.hasHeader,
        dateFormat: options?.dateFormat,
        encoding: options?.encoding
      };

      this.csvLoader.setFieldMapping(csvOptions.fieldMapping as any);
      return await this.csvLoader.loadFromFile(filePath);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      return {
        success: false,
        data: [],
        errors: [`CSV 加载失败: ${errorMessage}`],
        totalCount: 0,
        loadedCount: 0
      };
    }
  }

  /**
   * 加载 Excel 文件
   */
  private async loadExcel(filePath: string, options?: Partial<LoaderOptions>): Promise<DataLoadResult<CheckRecord>> {
    try {
      const excelOptions: ExcelLoaderOptions = {
        filePath,
        fieldMapping: options?.fieldMapping as any,
        sheetIndex: options?.sheetIndex,
        dateFormat: options?.dateFormat,
        skipEmptyRows: options?.skipEmptyRows
      };

      this.excelLoader.setFieldMapping(excelOptions.fieldMapping as any);
      if (excelOptions.sheetIndex !== undefined) {
        this.excelLoader.setSheet(excelOptions.sheetIndex);
      }
      return await this.excelLoader.loadFromFile(filePath);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      return {
        success: false,
        data: [],
        errors: [`Excel 加载失败: ${errorMessage}`],
        totalCount: 0,
        loadedCount: 0
      };
    }
  }

  /**
   * 加载 JSON 文件
   */
  private async loadJson(filePath: string, options?: Partial<LoaderOptions>): Promise<DataLoadResult<CheckRecord>> {
    try {
      const jsonOptions: JsonLoaderOptions = {
        filePath,
        dateFormat: options?.dateFormat,
        encoding: options?.encoding
      };

      this.jsonLoader.setDateFormat(jsonOptions.dateFormat || 'YYYY-MM-DD HH:mm:ss');
      return await this.jsonLoader.loadFromFile(filePath);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      return {
        success: false,
        data: [],
        errors: [`JSON 加载失败: ${errorMessage}`],
        totalCount: 0,
        loadedCount: 0
      };
    }
  }
}

/**
 * 便捷函数：加载数据文件（自动识别格式）
 * @param filePath 文件路径
 * @param options 加载选项
 * @returns 加载结果
 */
export async function loadData(
  filePath: string,
  options?: Partial<LoaderOptions>
): Promise<DataLoadResult<CheckRecord>> {
  const loader = new UnifiedLoader();
  return loader.load(filePath, options);
}

/**
 * 检测文件格式
 * @param filePath 文件路径
 * @returns 格式描述字符串
 */
export function detectFormat(filePath: string): string {
  const format = getFileFormat(filePath);

  switch (format) {
    case 'csv':
      return 'CSV (逗号分隔值)';
    case 'excel':
      const ext = path.extname(filePath).toLowerCase();
      return `Excel (${ext === '.xlsx' ? 'XLSX' : 'XLS'})`;
    case 'json':
      return 'JSON (JavaScript 对象表示法)';
    default:
      return '未知格式';
  }
}

/**
 * 获取支持的文件扩展名列表
 */
export function getSupportedExtensions(): string[] {
  return ['.csv', '.xlsx', '.xls', '.json'];
}

// 导出各加载器
export { CsvLoader } from './csv-loader';
export { ExcelLoader } from './excel-loader';
export { JsonLoader } from './json-loader';

export default UnifiedLoader;
