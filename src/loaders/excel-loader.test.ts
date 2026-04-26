/**
 * Excel 加载器单元测试
 */

import { ExcelLoader, loadExcelData } from './excel-loader';
import { CheckStatus, CheckType } from '../models';
import * as fs from 'fs';
import * as path from 'path';
import ExcelJS from 'exceljs';

// 测试数据目录
const TEST_DATA_DIR = path.join(__dirname, '../../test-data');

// 确保测试数据目录存在
beforeAll(() => {
  if (!fs.existsSync(TEST_DATA_DIR)) {
    fs.mkdirSync(TEST_DATA_DIR, { recursive: true });
  }
});

describe('ExcelLoader', () => {
  describe('loadFromFile', () => {
    it('应该正确加载 Excel 文件', async () => {
      // 创建测试 Excel 文件
      const testFile = path.join(TEST_DATA_DIR, 'test.xlsx');
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet('检查数据');

      // 添加表头
      worksheet.addRow(['检查ID', '检查类型', '预约时间', '报到时间', '状态']);

      // 添加数据行
      worksheet.addRow(['CHECK001', 'X光', new Date('2024-01-01 08:00'), new Date('2024-01-01 08:30'), '待检查']);
      worksheet.addRow(['CHECK002', 'CT', new Date('2024-01-01 09:00'), new Date('2024-01-01 09:15'), '检查中']);

      await workbook.xlsx.writeFile(testFile);

      // 加载数据
      const result = await loadExcelData(testFile);

      expect(result.success).toBe(true);
      expect(result.loadedCount).toBe(2);
      expect(result.data[0].id).toBe('CHECK001');
      expect(result.data[0].checkType).toBe(CheckType.XRay);
      expect(result.data[1].id).toBe('CHECK002');
      expect(result.data[1].checkType).toBe(CheckType.CT);

      // 清理
      fs.unlinkSync(testFile);
    });

    it('应该正确处理日期时间字段', async () => {
      const testFile = path.join(TEST_DATA_DIR, 'test-dates.xlsx');
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet('检查数据');

      // 添加表头
      worksheet.addRow([
        '检查ID', '检查类型', '预约时间', '检查开始时间', '检查结束时间',
        '撰报告开始时间', '报告提交时间', '审核开始时间', '回签时间', '状态'
      ]);

      // 添加完整时间数据
      worksheet.addRow([
        'CHECK001', 'MRI',
        new Date('2024-01-01 08:00'),
        new Date('2024-01-01 08:35'),
        new Date('2024-01-01 09:20'),
        new Date('2024-01-01 09:25'),
        new Date('2024-01-01 10:00'),
        new Date('2024-01-01 10:05'),
        new Date('2024-01-01 10:10'),
        '已完成'
      ]);

      await workbook.xlsx.writeFile(testFile);

      const result = await loadExcelData(testFile);

      expect(result.success).toBe(true);
      expect(result.data[0].appointmentTime).toBeInstanceOf(Date);
      expect(result.data[0].signOffTime).toBeInstanceOf(Date);

      // 清理
      fs.unlinkSync(testFile);
    });

    it('应该正确解析状态字段', async () => {
      const testFile = path.join(TEST_DATA_DIR, 'test-status.xlsx');
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet('检查数据');

      worksheet.addRow(['检查ID', '检查类型', '状态']);
      worksheet.addRow(['CHECK001', 'X光', '待检查']);
      worksheet.addRow(['CHECK002', 'CT', '检查中']);
      worksheet.addRow(['CHECK003', 'MRI', '撰报告中']);
      worksheet.addRow(['CHECK004', 'B超', '审核中']);
      worksheet.addRow(['CHECK005', 'X光', '已回签']);

      await workbook.xlsx.writeFile(testFile);

      const result = await loadExcelData(testFile);

      expect(result.success).toBe(true);
      expect(result.data[0].status).toBe(CheckStatus.Pending);
      expect(result.data[1].status).toBe(CheckStatus.Examining);
      expect(result.data[2].status).toBe(CheckStatus.Reporting);
      expect(result.data[3].status).toBe(CheckStatus.Reviewing);
      expect(result.data[4].status).toBe(CheckStatus.Signed);

      // 清理
      fs.unlinkSync(testFile);
    });

    it('应该正确解析检查类型', async () => {
      const testFile = path.join(TEST_DATA_DIR, 'test-types.xlsx');
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet('检查数据');

      worksheet.addRow(['检查ID', '检查类型']);
      worksheet.addRow(['CHECK001', 'X光']);
      worksheet.addRow(['CHECK002', 'CT']);
      worksheet.addRow(['CHECK003', 'MRI']);
      worksheet.addRow(['CHECK004', 'B超']);

      await workbook.xlsx.writeFile(testFile);

      const result = await loadExcelData(testFile);

      expect(result.success).toBe(true);
      expect(result.data[0].checkType).toBe(CheckType.XRay);
      expect(result.data[1].checkType).toBe(CheckType.CT);
      expect(result.data[2].checkType).toBe(CheckType.MRI);
      expect(result.data[3].checkType).toBe(CheckType.Ultrasound);

      // 清理
      fs.unlinkSync(testFile);
    });

    it('应该处理不存在的文件', async () => {
      const result = await loadExcelData('/non/existent/file.xlsx');

      expect(result.success).toBe(false);
      expect(result.errors).toBeDefined();
      expect(result.errors![0]).toContain('文件不存在');
    });

    it('应该拒绝不支持的文件格式', async () => {
      const testFile = path.join(TEST_DATA_DIR, 'test.txt');
      fs.writeFileSync(testFile, 'not an excel file', 'utf8');

      const result = await loadExcelData(testFile);

      expect(result.success).toBe(false);
      expect(result.errors![0]).toContain('不支持的文件格式');

      // 清理
      fs.unlinkSync(testFile);
    });

    it('应该处理字符串格式的日期', async () => {
      const testFile = path.join(TEST_DATA_DIR, 'test-string-dates.xlsx');
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet('检查数据');

      worksheet.addRow(['检查ID', '检查类型', '预约时间', '状态']);
      worksheet.addRow(['CHECK001', 'X光', '2024-01-01 08:00', '待检查']);
      worksheet.addRow(['CHECK002', 'CT', '2024/01/01 09:00', '检查中']);

      await workbook.xlsx.writeFile(testFile);

      const result = await loadExcelData(testFile);

      expect(result.success).toBe(true);
      expect(result.data[0].appointmentTime).toBeInstanceOf(Date);

      // 清理
      fs.unlinkSync(testFile);
    });
  });

  describe('loadFromWorksheet', () => {
    it('应该直接从工作表加载数据', async () => {
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet('检查数据');

      worksheet.addRow(['检查ID', '检查类型', '预约时间', '状态']);
      worksheet.addRow(['CHECK001', 'X光', new Date('2024-01-01 08:00'), '待检查']);
      worksheet.addRow(['CHECK002', 'CT', new Date('2024-01-01 09:00'), '检查中']);

      const loader = new ExcelLoader();
      const result = loader.loadFromWorksheet(worksheet);

      expect(result.success).toBe(true);
      expect(result.loadedCount).toBe(2);
      expect(result.data[0].id).toBe('CHECK001');
    });
  });

  describe('自定义字段映射', () => {
    it('应该支持自定义列名映射', async () => {
      const testFile = path.join(TEST_DATA_DIR, 'test-custom-mapping.xlsx');
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet('检查数据');

      worksheet.addRow(['ID', 'TYPE', 'DATE', 'STATUS']);
      worksheet.addRow(['CHECK001', 'X光', new Date('2024-01-01 08:00'), '待检查']);

      await workbook.xlsx.writeFile(testFile);

      const loader = new ExcelLoader({
        fieldMapping: {
          id: 'ID',
          checkType: 'TYPE',
          appointmentTime: 'DATE',
          status: 'STATUS'
        }
      });

      const result = await loader.loadFromFile(testFile);

      expect(result.success).toBe(true);
      expect(result.data[0].id).toBe('CHECK001');

      // 清理
      fs.unlinkSync(testFile);
    });
  });

  describe('边界情况', () => {
    it('应该跳过没有ID的行', async () => {
      const testFile = path.join(TEST_DATA_DIR, 'test-empty-id.xlsx');
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet('检查数据');

      worksheet.addRow(['检查ID', '检查类型', '状态']);
      worksheet.addRow(['CHECK001', 'X光', '待检查']);
      worksheet.addRow(['', 'CT', '检查中']); // 空ID行
      worksheet.addRow(['CHECK002', 'MRI', '已完成']);

      await workbook.xlsx.writeFile(testFile);

      const result = await loadExcelData(testFile);

      expect(result.success).toBe(true);
      expect(result.loadedCount).toBe(2);
      expect(result.data[0].id).toBe('CHECK001');
      expect(result.data[1].id).toBe('CHECK002');

      // 清理
      fs.unlinkSync(testFile);
    });

    it('应该处理缺少可选字段的情况', async () => {
      const testFile = path.join(TEST_DATA_DIR, 'test-optional.xlsx');
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet('检查数据');

      worksheet.addRow(['检查ID', '检查类型']);
      worksheet.addRow(['CHECK001', 'X光']);

      await workbook.xlsx.writeFile(testFile);

      const result = await loadExcelData(testFile);

      expect(result.success).toBe(true);
      expect(result.data[0].appointmentTime).toBeUndefined();

      // 清理
      fs.unlinkSync(testFile);
    });

    it('应该处理空工作表', async () => {
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet('空表');

      const loader = new ExcelLoader();
      const result = loader.loadFromWorksheet(worksheet);

      expect(result.success).toBe(true);
      expect(result.loadedCount).toBe(0);
    });

    it('应该处理只有表头的工作表', async () => {
      const testFile = path.join(TEST_DATA_DIR, 'test-header-only.xlsx');
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet('检查数据');

      worksheet.addRow(['检查ID', '检查类型', '预约时间']);

      await workbook.xlsx.writeFile(testFile);

      const result = await loadExcelData(testFile);

      expect(result.success).toBe(true);
      expect(result.loadedCount).toBe(0);

      // 清理
      fs.unlinkSync(testFile);
    });

    it('应该处理多种检查类型别名', async () => {
      const testFile = path.join(TEST_DATA_DIR, 'test-aliases.xlsx');
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet('检查数据');

      worksheet.addRow(['检查ID', '检查类型']);
      worksheet.addRow(['CHECK001', 'X-ray']);
      worksheet.addRow(['CHECK002', 'xray']);
      worksheet.addRow(['CHECK003', 'CT']);
      worksheet.addRow(['CHECK004', '核磁']);
      worksheet.addRow(['CHECK005', '彩超']);

      await workbook.xlsx.writeFile(testFile);

      const result = await loadExcelData(testFile);

      expect(result.success).toBe(true);
      expect(result.data[0].checkType).toBe(CheckType.XRay);
      expect(result.data[1].checkType).toBe(CheckType.XRay);
      expect(result.data[2].checkType).toBe(CheckType.CT);
      expect(result.data[3].checkType).toBe(CheckType.MRI);
      expect(result.data[4].checkType).toBe(CheckType.Ultrasound);

      // 清理
      fs.unlinkSync(testFile);
    });
  });

  describe('Excel数字日期支持', () => {
    it('应该正确解析 Excel 日期序列号', async () => {
      const testFile = path.join(TEST_DATA_DIR, 'test-excel-date.xlsx');
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet('检查数据');

      // Excel 日期序列号：45083 = 2023-05-25
      worksheet.addRow(['检查ID', '检查类型', '预约时间', '状态']);
      worksheet.addRow(['CHECK001', 'X光', 45083, '待检查']);

      // 设置日期格式
      worksheet.getCell('C2').numFmt = 'yyyy-mm-dd';

      await workbook.xlsx.writeFile(testFile);

      const result = await loadExcelData(testFile);

      expect(result.success).toBe(true);
      expect(result.data[0].appointmentTime).toBeInstanceOf(Date);

      // 清理
      fs.unlinkSync(testFile);
    });
  });

  describe('setFieldMapping', () => {
    it('应该允许动态设置字段映射', async () => {
      const testFile = path.join(TEST_DATA_DIR, 'test-setter.xlsx');
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet('检查数据');

      worksheet.addRow(['ID', 'TYPE', 'DATE', 'STATUS']);
      worksheet.addRow(['CHECK001', 'X光', new Date('2024-01-01 08:00'), '待检查']);

      await workbook.xlsx.writeFile(testFile);

      const loader = new ExcelLoader();
      loader.setFieldMapping({
        id: 'ID',
        checkType: 'TYPE',
        appointmentTime: 'DATE',
        status: 'STATUS'
      });

      const result = await loader.loadFromFile(testFile);

      expect(result.success).toBe(true);
      expect(result.data[0].id).toBe('CHECK001');
      expect(loader.getFieldMapping().id).toBe('ID');

      // 清理
      fs.unlinkSync(testFile);
    });
  });

  describe('setSheet', () => {
    it('应该允许指定工作表名称', async () => {
      const testFile = path.join(TEST_DATA_DIR, 'test-sheets.xlsx');
      const workbook = new ExcelJS.Workbook();

      workbook.addWorksheet('Sheet1');
      const worksheet2 = workbook.addWorksheet('检查数据');

      worksheet2.addRow(['检查ID', '检查类型', '状态']);
      worksheet2.addRow(['CHECK001', 'X光', '待检查']);

      await workbook.xlsx.writeFile(testFile);

      const loader = new ExcelLoader({ sheetIndex: '检查数据' });
      const result = await loader.loadFromFile(testFile);

      expect(result.success).toBe(true);
      expect(result.loadedCount).toBe(1);

      // 清理
      fs.unlinkSync(testFile);
    });

    it('应该允许指定工作表索引', async () => {
      const testFile = path.join(TEST_DATA_DIR, 'test-sheet-index.xlsx');
      const workbook = new ExcelJS.Workbook();

      workbook.addWorksheet('Sheet1');
      const worksheet2 = workbook.addWorksheet('检查数据');

      worksheet2.addRow(['检查ID', '检查类型', '状态']);
      worksheet2.addRow(['CHECK001', 'X光', '待检查']);

      await workbook.xlsx.writeFile(testFile);

      // '检查数据' is at index 2 (ExcelJS uses 1-based indexing)
      const loader = new ExcelLoader({ sheetIndex: 2 });
      const result = await loader.loadFromFile(testFile);

      expect(result.success).toBe(true);
      expect(result.loadedCount).toBe(1);

      // 清理
      fs.unlinkSync(testFile);
    });
  });
});