/**
 * CSV 加载器单元测试
 */

import { CsvLoader, loadCsvData } from './csv-loader';
import { CheckStatus, CheckType } from '../models';
import * as fs from 'fs';
import * as path from 'path';

// 测试数据目录
const TEST_DATA_DIR = path.join(__dirname, '../../test-data');

// 确保测试数据目录存在
beforeAll(() => {
  if (!fs.existsSync(TEST_DATA_DIR)) {
    fs.mkdirSync(TEST_DATA_DIR, { recursive: true });
  }
});

describe('CsvLoader', () => {
  describe('parseContent', () => {
    it('应该正确解析包含表头的 CSV 内容', () => {
      const csv = `检查ID,检查类型,预约时间,报到时间,状态
CHECK001,X光,2024-01-01 08:00,2024-01-01 08:30,待检查
CHECK002,CT,2024-01-01 09:00,2024-01-01 09:15,检查中`;

      const loader = new CsvLoader({ hasHeader: true });
      const result = loader.parseContent(csv);

      expect(result.success).toBe(true);
      expect(result.loadedCount).toBe(2);
      expect(result.data[0].id).toBe('CHECK001');
      expect(result.data[0].checkType).toBe(CheckType.XRay);
      expect(result.data[1].id).toBe('CHECK002');
      expect(result.data[1].checkType).toBe(CheckType.CT);
    });

    it('应该正确解析不包含表头的 CSV 内容', () => {
      const csv = `CHECK001,X光,2024-01-01 08:00,2024-01-01 08:30,待检查
CHECK002,CT,2024-01-01 09:00,2024-01-01 09:15,检查中`;

      const loader = new CsvLoader({
        hasHeader: false,
        fieldMapping: {
          id: '0',
          checkType: '1',
          appointmentTime: '2',
          checkInTime: '3',
          status: '4'
        }
      });
      const result = loader.parseContent(csv);

      expect(result.success).toBe(true);
      expect(result.loadedCount).toBe(2);
    });

    it('应该正确解析时间字段', () => {
      const csv = `检查ID,检查类型,预约时间,检查开始时间,检查结束时间,撰报告开始时间,报告提交时间,审核开始时间,回签时间,状态
CHECK001,X光,2024-01-01 08:00,2024-01-01 08:35,2024-01-01 08:50,2024-01-01 08:55,2024-01-01 09:30,2024-01-01 09:35,2024-01-01 09:40,已完成`;

      const loader = new CsvLoader({ hasHeader: true });
      const result = loader.parseContent(csv);

      expect(result.success).toBe(true);
      expect(result.data[0].appointmentTime).toBeInstanceOf(Date);
      expect(result.data[0].signOffTime).toBeInstanceOf(Date);
    });

    it('应该正确解析状态字段', () => {
      const csv = `检查ID,检查类型,状态
CHECK001,X光,待检查
CHECK002,CT,检查中
CHECK003,MRI,撰报告中
CHECK004,B超,审核中
CHECK005,X光,已回签`;

      const loader = new CsvLoader({ hasHeader: true });
      const result = loader.parseContent(csv);

      expect(result.success).toBe(true);
      expect(result.data[0].status).toBe(CheckStatus.Pending);
      expect(result.data[1].status).toBe(CheckStatus.Examining);
      expect(result.data[2].status).toBe(CheckStatus.Reporting);
      expect(result.data[3].status).toBe(CheckStatus.Reviewing);
      expect(result.data[4].status).toBe(CheckStatus.Signed);
    });

    it('应该正确解析检查类型', () => {
      const csv = `检查ID,检查类型
CHECK001,X光
CHECK002,CT
CHECK003,MRI
CHECK004,B超`;

      const loader = new CsvLoader({ hasHeader: true });
      const result = loader.parseContent(csv);

      expect(result.success).toBe(true);
      expect(result.data[0].checkType).toBe(CheckType.XRay);
      expect(result.data[1].checkType).toBe(CheckType.CT);
      expect(result.data[2].checkType).toBe(CheckType.MRI);
      expect(result.data[3].checkType).toBe(CheckType.Ultrasound);
    });

    it('应该处理引号包围的字段', () => {
      const csv = `检查ID,检查类型,备注
CHECK001,X光,"这是一个很长, 包含逗号的备注"
CHECK002,CT,正常`;

      const loader = new CsvLoader({ hasHeader: true });
      const result = loader.parseContent(csv);

      expect(result.success).toBe(true);
      expect(result.data[0].id).toBe('CHECK001');
    });

    it('应该处理空行', () => {
      const csv = `检查ID,检查类型
CHECK001,X光

CHECK002,CT`;

      const loader = new CsvLoader({ hasHeader: true });
      const result = loader.parseContent(csv);

      expect(result.success).toBe(true);
      expect(result.loadedCount).toBe(2);
    });

    it('应该在缺少必要字段时返回错误', () => {
      const csv = `检查类型,预约时间
X光,2024-01-01`;

      const loader = new CsvLoader({ hasHeader: true });
      const result = loader.parseContent(csv);

      expect(result.errors).toBeDefined();
      expect(result.errors!.length).toBeGreaterThan(0);
    });

    it('应该处理日期格式变体', () => {
      const csv = `检查ID,检查类型,预约时间
CHECK001,X光,2024/01/01 08:00
CHECK002,CT,2024-01-01`;

      const loader = new CsvLoader({ hasHeader: true });
      const result = loader.parseContent(csv);

      expect(result.success).toBe(true);
      expect(result.data[0].appointmentTime).toBeInstanceOf(Date);
    });
  });

  describe('loadFromFile', () => {
    it('应该从文件加载数据', async () => {
      const testFile = path.join(TEST_DATA_DIR, 'test.csv');
      const csv = `检查ID,检查类型,预约时间,状态
CHECK001,X光,2024-01-01 08:00,待检查`;

      fs.writeFileSync(testFile, csv, 'utf8');

      const result = await loadCsvData(testFile);

      expect(result.success).toBe(true);
      expect(result.loadedCount).toBe(1);
      expect(result.data[0].id).toBe('CHECK001');

      // 清理
      fs.unlinkSync(testFile);
    });

    it('应该处理不存在的文件', async () => {
      const result = await loadCsvData('/non/existent/file.csv');

      expect(result.success).toBe(false);
      expect(result.errors).toBeDefined();
    });
  });

  describe('自定义字段映射', () => {
    it('应该支持自定义列名映射', () => {
      const csv = `ID,TYPE,DATE,STATUS
CHECK001,X光,2024-01-01,待检查`;

      const loader = new CsvLoader({
        hasHeader: true,
        fieldMapping: {
          id: 'ID',
          checkType: 'TYPE',
          appointmentTime: 'DATE',
          status: 'STATUS'
        }
      });

      const result = loader.parseContent(csv);

      expect(result.success).toBe(true);
      expect(result.data[0].id).toBe('CHECK001');
    });
  });

  describe('边界情况', () => {
    it('应该处理缺少可选字段的情况', () => {
      const csv = `检查ID,检查类型
CHECK001,X光`;

      const loader = new CsvLoader({ hasHeader: true });
      const result = loader.parseContent(csv);

      expect(result.success).toBe(true);
      expect(result.data[0].appointmentTime).toBeUndefined();
    });

    it('应该处理空 CSV', () => {
      const csv = ``;

      const loader = new CsvLoader({ hasHeader: true });
      const result = loader.parseContent(csv);

      expect(result.success).toBe(false);
      expect(result.loadedCount).toBe(0);
      expect(result.errors).toBeDefined();
    });

    it('应该处理只有表头的 CSV', () => {
      const csv = `检查ID,检查类型,预约时间`;

      const loader = new CsvLoader({ hasHeader: true });
      const result = loader.parseContent(csv);

      expect(result.success).toBe(true);
      expect(result.loadedCount).toBe(0);
    });
  });
});
