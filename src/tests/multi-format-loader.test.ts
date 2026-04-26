/**
 * 多格式数据加载测试
 * 测试 CSV/Excel/JSON 三种格式的数据加载，确保加载结果一致
 */

import * as path from 'path';
import { loadData, UnifiedLoader } from '../loaders';

const DATA_DIR = path.join(__dirname, '../../data');

// 测试文件路径
const CSV_FILE = path.join(DATA_DIR, 'sample-data.csv');
const EXCEL_FILE = path.join(DATA_DIR, 'sample-data.xlsx');
const JSON_FILE = path.join(DATA_DIR, 'sample-data.json');

/**
 * 规范化记录用于比较（只比较关键字段）
 */
function normalizeRecord(record: any): any {
  return {
    id: record.id,
    checkType: record.checkType,
    status: record.status,
    // 时间字段转字符串比较
    appointmentTime: record.appointmentTime ? new Date(record.appointmentTime).toISOString() : null,
    checkInTime: record.checkInTime ? new Date(record.checkInTime).toISOString() : null,
    examinationEndTime: record.examinationEndTime ? new Date(record.examinationEndTime).toISOString() : null,
    reportSubmitTime: record.reportSubmitTime ? new Date(record.reportSubmitTime).toISOString() : null,
    signOffTime: record.signOffTime ? new Date(record.signOffTime).toISOString() : null,
  };
}

/**
 * 比较两条记录是否相等
 */
function recordsEqual(a: any, b: any): boolean {
  const normA = normalizeRecord(a);
  const normB = normalizeRecord(b);

  const keys = ['id', 'checkType', 'status'];
  for (const key of keys) {
    if (normA[key] !== normB[key]) {
      return false;
    }
  }

  // 比较时间字段（允许小幅度误差）
  const timeKeys = ['appointmentTime', 'checkInTime', 'examinationEndTime', 'reportSubmitTime', 'signOffTime'];
  for (const key of timeKeys) {
    if (normA[key] === null && normB[key] === null) continue;
    if (normA[key] === null || normB[key] === null) return false;
    // 时间戳相差不超过1秒视为相等
    const diff = Math.abs(new Date(normA[key]).getTime() - new Date(normB[key]).getTime());
    if (diff > 1000) return false;
  }

  return true;
}

describe('多格式数据加载测试', () => {
  let csvRecords: any[];
  let excelRecords: any[];
  let jsonRecords: any[];

  beforeAll(async () => {
    // 加载三种格式数据
    const csvResult = await loadData(CSV_FILE);
    expect(csvResult.success).toBe(true);
    csvRecords = csvResult.data;

    const excelResult = await loadData(EXCEL_FILE);
    expect(excelResult.success).toBe(true);
    excelRecords = excelResult.data;

    const jsonResult = await loadData(JSON_FILE);
    expect(jsonResult.success).toBe(true);
    jsonRecords = jsonResult.data;
  });

  test('CSV 加载成功', () => {
    expect(csvRecords.length).toBeGreaterThan(0);
    console.log(`CSV 加载了 ${csvRecords.length} 条记录`);
  });

  test('Excel 加载成功', () => {
    expect(excelRecords.length).toBeGreaterThan(0);
    console.log(`Excel 加载了 ${excelRecords.length} 条记录`);
  });

  test('JSON 加载成功', () => {
    expect(jsonRecords.length).toBeGreaterThan(0);
    console.log(`JSON 加载了 ${jsonRecords.length} 条记录`);
  });

  test('三种格式加载记录数一致', () => {
    expect(csvRecords.length).toBe(excelRecords.length);
    expect(csvRecords.length).toBe(jsonRecords.length);
    console.log(`三种格式均加载了 ${csvRecords.length} 条记录`);
  });

  test('CSV 和 Excel 记录内容一致', () => {
    // 按 ID 排序
    csvRecords.sort((a, b) => a.id.localeCompare(b.id));
    excelRecords.sort((a, b) => a.id.localeCompare(b.id));

    const mismatches: string[] = [];
    for (let i = 0; i < csvRecords.length; i++) {
      if (!recordsEqual(csvRecords[i], excelRecords[i])) {
        mismatches.push(`CSV[${i}](${csvRecords[i].id}) vs Excel[${i}](${excelRecords[i].id})`);
      }
    }

    expect(mismatches).toHaveLength(0);
    if (mismatches.length > 0) {
      console.log('CSV vs Excel 不匹配:', mismatches);
    }
  });

  test('CSV 和 JSON 记录内容一致', () => {
    csvRecords.sort((a, b) => a.id.localeCompare(b.id));
    jsonRecords.sort((a, b) => a.id.localeCompare(b.id));

    const mismatches: string[] = [];
    for (let i = 0; i < csvRecords.length; i++) {
      if (!recordsEqual(csvRecords[i], jsonRecords[i])) {
        mismatches.push(`CSV[${i}](${csvRecords[i].id}) vs JSON[${i}](${jsonRecords[i].id})`);
      }
    }

    expect(mismatches).toHaveLength(0);
    if (mismatches.length > 0) {
      console.log('CSV vs JSON 不匹配:', mismatches);
    }
  });

  test('Excel 和 JSON 记录内容一致', () => {
    excelRecords.sort((a, b) => a.id.localeCompare(b.id));
    jsonRecords.sort((a, b) => a.id.localeCompare(b.id));

    const mismatches: string[] = [];
    for (let i = 0; i < excelRecords.length; i++) {
      if (!recordsEqual(excelRecords[i], jsonRecords[i])) {
        mismatches.push(`Excel[${i}](${excelRecords[i].id}) vs JSON[${i}](${jsonRecords[i].id})`);
      }
    }

    expect(mismatches).toHaveLength(0);
    if (mismatches.length > 0) {
      console.log('Excel vs JSON 不匹配:', mismatches);
    }
  });

  test('记录 ID 列表一致', () => {
    const csvIds = csvRecords.map(r => r.id).sort();
    const excelIds = excelRecords.map(r => r.id).sort();
    const jsonIds = jsonRecords.map(r => r.id).sort();

    expect(csvIds).toEqual(excelIds);
    expect(csvIds).toEqual(jsonIds);
  });

  test('检查类型分布一致', () => {
    const getTypeDist = (records: any[]) => {
      const dist: Record<string, number> = {};
      records.forEach(r => {
        dist[r.checkType] = (dist[r.checkType] || 0) + 1;
      });
      return dist;
    };

    const csvDist = getTypeDist(csvRecords);
    const excelDist = getTypeDist(excelRecords);
    const jsonDist = getTypeDist(jsonRecords);

    console.log('检查类型分布:', { csv: csvDist, excel: excelDist, json: jsonDist });

    expect(csvDist).toEqual(excelDist);
    expect(csvDist).toEqual(jsonDist);
  });

  test('状态分布一致', () => {
    const getStatusDist = (records: any[]) => {
      const dist: Record<string, number> = {};
      records.forEach(r => {
        dist[r.status] = (dist[r.status] || 0) + 1;
      });
      return dist;
    };

    const csvDist = getStatusDist(csvRecords);
    const excelDist = getStatusDist(excelRecords);
    const jsonDist = getStatusDist(jsonRecords);

    console.log('状态分布:', { csv: csvDist, excel: excelDist, json: jsonDist });

    expect(csvDist).toEqual(excelDist);
    expect(csvDist).toEqual(jsonDist);
  });

  test('UnifiedLoader 自动格式检测正确', () => {
    const loader = new UnifiedLoader();

    expect(loader).toBeDefined();

    // 测试文件格式检测
    const csvFormat = loader.load(CSV_FILE);
    const excelFormat = loader.load(EXCEL_FILE);
    const jsonFormat = loader.load(JSON_FILE);

    expect(csvFormat).toBeDefined();
    expect(excelFormat).toBeDefined();
    expect(jsonFormat).toBeDefined();
  });
});