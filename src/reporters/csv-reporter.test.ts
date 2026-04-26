/**
 * CSV 风险清单导出器 - 单元测试
 */

import {
  RiskItem,
  PressureLevel,
  Stage,
  CheckStatus
} from '../models/types';
import { RiskDetectionResult } from '../engine/risk-detector';
import { CsvReporter, generateRiskCsv, generateRiskCsvFromResult } from './csv-reporter';
import * as fs from 'fs';
import * as path from 'path';

describe('CsvReporter', () => {
  // 模拟风险数据
  const mockRiskItems: RiskItem[] = [
    {
      checkId: 'CHECK001',
      checkType: 'CT',
      status: CheckStatus.Reporting,
      currentStage: Stage.ReportWriting,
      elapsedMinutes: 120,
      pressure: 85.5,
      level: PressureLevel.Warning,
      nearestThresholdMinutes: -10,
      threshold: 90,
      isOverdue: true
    },
    {
      checkId: 'CHECK002',
      checkType: 'X光',
      status: CheckStatus.Reviewing,
      currentStage: Stage.Review,
      elapsedMinutes: 45,
      pressure: 55.0,
      level: PressureLevel.Attention,
      nearestThresholdMinutes: 5,
      threshold: 60,
      isOverdue: false
    },
    {
      checkId: 'CHECK003',
      checkType: 'MRI',
      status: CheckStatus.Examining,
      currentStage: Stage.Examination,
      elapsedMinutes: 180,
      pressure: 95.0,
      level: PressureLevel.Alert,
      nearestThresholdMinutes: -30,
      threshold: 120,
      isOverdue: true
    }
  ];

  const mockDetectedAt = new Date('2026-04-17T10:30:00');

  describe('构造函数', () => {
    it('应该使用默认选项', () => {
      const reporter = new CsvReporter();
      expect(reporter).toBeInstanceOf(CsvReporter);
    });

    it('应该接受自定义选项', () => {
      const reporter = new CsvReporter({
        encoding: 'utf-8',
        includeHeader: false,
        dateFormat: 'yyyy/MM/dd'
      });
      expect(reporter).toBeInstanceOf(CsvReporter);
    });
  });

  describe('generate', () => {
    it('应该生成包含表头的 CSV', () => {
      const reporter = new CsvReporter();
      const csv = reporter.generate(mockRiskItems, mockDetectedAt);

      expect(csv).toContain('检查ID');
      expect(csv).toContain('检查类型');
      expect(csv).toContain('当前状态');
      expect(csv).toContain('当前环节');
      expect(csv).toContain('已耗时(分钟)');
      expect(csv).toContain('气压指数');
      expect(csv).toContain('气压级别');
      expect(csv).toContain('距阈值(分钟)');
      expect(csv).toContain('阈值(分钟)');
      expect(csv).toContain('是否超时');
      expect(csv).toContain('检测时间');
    });

    it('应该生成正确的数据行', () => {
      const reporter = new CsvReporter();
      const csv = reporter.generate(mockRiskItems, mockDetectedAt);
      const lines = csv.split('\n');

      // 第一行是表头
      expect(lines[0]).toContain('检查ID');

      // 第二行是 CHECK001 数据
      expect(lines[1]).toContain('CHECK001');
      expect(lines[1]).toContain('CT');
      expect(lines[1]).toContain('Reporting');
      expect(lines[1]).toContain('撰报告');
      expect(lines[1]).toContain('120');
      expect(lines[1]).toContain('85.5');
      expect(lines[1]).toContain('警告');
      expect(lines[1]).toContain('-10');
      expect(lines[1]).toContain('是');

      // 第三行是 CHECK002 数据
      expect(lines[2]).toContain('CHECK002');
      expect(lines[2]).toContain('X光');
      expect(lines[2]).toContain('关注');
      expect(lines[2]).toContain('否');

      // 第四行是 CHECK003 数据
      expect(lines[3]).toContain('CHECK003');
      expect(lines[3]).toContain('MRI');
      expect(lines[3]).toContain('告警');
      expect(lines[3]).toContain('是');
    });

    it('应该正确处理气压指数精度', () => {
      const reporter = new CsvReporter();
      const csv = reporter.generate(mockRiskItems, mockDetectedAt);
      const lines = csv.split('\n');

      // 气压指数应该保留一位小数
      expect(lines[1]).toContain('85.5');
      expect(lines[2]).toContain('55.0');
      expect(lines[3]).toContain('95.0');
    });

    it('应该正确格式化检测时间', () => {
      const reporter = new CsvReporter();
      const csv = reporter.generate(mockRiskItems, mockDetectedAt);
      const lines = csv.split('\n');

      // 检测时间应该在每行末尾
      expect(lines[1]).toContain('2026-04-17 10:30:00');
    });

    it('当 includeHeader 为 false 时不应该包含表头', () => {
      const reporter = new CsvReporter({ includeHeader: false });
      const csv = reporter.generate(mockRiskItems, mockDetectedAt);
      const lines = csv.split('\n');

      // 第一行应该是数据而不是表头
      expect(lines[0]).not.toContain('检查ID');
      expect(lines[0]).toContain('CHECK001');
    });
  });

  describe('generateFromResult', () => {
    it('应该从 RiskDetectionResult 生成 CSV', () => {
      const riskResult: RiskDetectionResult = {
        riskItems: mockRiskItems,
        statistics: {
          totalRecords: 10,
          atRiskCount: 3,
          attentionCount: 1,
          warningCount: 1,
          alertCount: 1,
          overdueCount: 2
        },
        options: {},
        detectedAt: mockDetectedAt
      };

      const reporter = new CsvReporter();
      const csv = reporter.generateFromResult(riskResult);

      expect(csv).toContain('CHECK001');
      expect(csv).toContain('CHECK002');
      expect(csv).toContain('CHECK003');
    });
  });

  describe('writeFile', () => {
    const testOutputPath = path.join(__dirname, 'test-output.csv');

    afterEach(() => {
      // 清理测试文件
      if (fs.existsSync(testOutputPath)) {
        fs.unlinkSync(testOutputPath);
      }
    });

    it('应该将 CSV 内容写入文件', () => {
      const reporter = new CsvReporter();
      const csv = reporter.generate(mockRiskItems, mockDetectedAt);
      reporter.writeFile(csv, testOutputPath);

      expect(fs.existsSync(testOutputPath)).toBe(true);

      const fileContent = fs.readFileSync(testOutputPath, 'utf-8');
      expect(fileContent).toBe(csv);
    });

    it('应该自动创建不存在的目录', () => {
      const reporter = new CsvReporter();
      const csv = reporter.generate(mockRiskItems, mockDetectedAt);
      const nestedPath = path.join(__dirname, 'nested', 'dir', 'test.csv');

      reporter.writeFile(csv, nestedPath);

      expect(fs.existsSync(nestedPath)).toBe(true);

      // 清理
      fs.unlinkSync(nestedPath);
      fs.rmdirSync(path.join(__dirname, 'nested', 'dir'));
      fs.rmdirSync(path.join(__dirname, 'nested'));
    });
  });

  describe('export', () => {
    const testOutputPath = path.join(__dirname, 'export-test.csv');

    afterEach(() => {
      if (fs.existsSync(testOutputPath)) {
        fs.unlinkSync(testOutputPath);
      }
    });

    it('应该导出风险清单到文件', () => {
      const reporter = new CsvReporter();
      reporter.export(mockRiskItems, testOutputPath, mockDetectedAt);

      expect(fs.existsSync(testOutputPath)).toBe(true);

      const fileContent = fs.readFileSync(testOutputPath, 'utf-8');
      expect(fileContent).toContain('CHECK001');
      expect(fileContent).toContain('CT');
    });
  });

  describe('exportFromResult', () => {
    const testOutputPath = path.join(__dirname, 'export-result-test.csv');

    afterEach(() => {
      if (fs.existsSync(testOutputPath)) {
        fs.unlinkSync(testOutputPath);
      }
    });

    it('应该从 RiskDetectionResult 导出到文件', () => {
      const riskResult: RiskDetectionResult = {
        riskItems: mockRiskItems,
        statistics: {
          totalRecords: 10,
          atRiskCount: 3,
          attentionCount: 1,
          warningCount: 1,
          alertCount: 1,
          overdueCount: 2
        },
        options: {},
        detectedAt: mockDetectedAt
      };

      const reporter = new CsvReporter();
      reporter.exportFromResult(riskResult, testOutputPath);

      expect(fs.existsSync(testOutputPath)).toBe(true);

      const fileContent = fs.readFileSync(testOutputPath, 'utf-8');
      expect(fileContent).toContain('CHECK001');
      expect(fileContent).toContain('CHECK002');
    });
  });

  describe('CSV 字段转义', () => {
    it('应该正确转义包含逗号的字段', () => {
      const itemsWithComma: RiskItem[] = [
        {
          checkId: 'CHECK,001',
          checkType: 'CT',
          status: CheckStatus.Reporting,
          currentStage: Stage.ReportWriting,
          elapsedMinutes: 120,
          pressure: 85.5,
          level: PressureLevel.Warning,
          nearestThresholdMinutes: -10,
          threshold: 90,
          isOverdue: true
        }
      ];

      const reporter = new CsvReporter();
      const csv = reporter.generate(itemsWithComma, mockDetectedAt);
      const lines = csv.split('\n');

      // 包含逗号的字段应该被引号包裹
      expect(lines[1]).toContain('"CHECK,001"');
    });

    it('应该正确转义包含引号的字段', () => {
      const itemsWithQuote: RiskItem[] = [
        {
          checkId: 'CHECK"001',
          checkType: 'CT',
          status: CheckStatus.Reporting,
          currentStage: Stage.ReportWriting,
          elapsedMinutes: 120,
          pressure: 85.5,
          level: PressureLevel.Warning,
          nearestThresholdMinutes: -10,
          threshold: 90,
          isOverdue: true
        }
      ];

      const reporter = new CsvReporter();
      const csv = reporter.generate(itemsWithQuote, mockDetectedAt);
      const lines = csv.split('\n');

      // 引号应该被转义为双引号
      expect(lines[1]).toContain('"CHECK""001"');
    });

    it('应该正确处理空数据', () => {
      const reporter = new CsvReporter();
      const csv = reporter.generate([], mockDetectedAt);
      const lines = csv.split('\n');

      // 应该只有表头
      expect(lines.length).toBe(1);
      expect(lines[0]).toContain('检查ID');
    });

    it('应该正确处理 undefined 的可选字段', () => {
      const itemsWithUndefined: RiskItem[] = [
        {
          checkId: 'CHECK001',
          checkType: 'CT',
          status: CheckStatus.Reporting,
          currentStage: Stage.ReportWriting,
          elapsedMinutes: 120,
          pressure: 85.5,
          level: PressureLevel.Warning,
          nearestThresholdMinutes: undefined,
          threshold: undefined,
          isOverdue: false
        }
      ];

      const reporter = new CsvReporter();
      const csv = reporter.generate(itemsWithUndefined, mockDetectedAt);
      const lines = csv.split('\n');

      // undefined 的字段应该为空
      expect(lines[1]).not.toContain('undefined');
    });
  });

  describe('环节和级别名称映射', () => {
    it('应该正确映射环节中文名称', () => {
      const allStages: RiskItem[] = [
        {
          checkId: 'CHECK001',
          checkType: 'CT',
          status: CheckStatus.Pending,
          currentStage: Stage.Appointment,
          elapsedMinutes: 10,
          pressure: 10,
          level: PressureLevel.Normal,
          isOverdue: false
        },
        {
          checkId: 'CHECK002',
          checkType: 'X光',
          status: CheckStatus.Pending,
          currentStage: Stage.CheckIn,
          elapsedMinutes: 10,
          pressure: 10,
          level: PressureLevel.Normal,
          isOverdue: false
        },
        {
          checkId: 'CHECK003',
          checkType: 'MRI',
          status: CheckStatus.Pending,
          currentStage: Stage.SignOff,
          elapsedMinutes: 10,
          pressure: 10,
          level: PressureLevel.Normal,
          isOverdue: false
        }
      ];

      const reporter = new CsvReporter();
      const csv = reporter.generate(allStages, mockDetectedAt);

      expect(csv).toContain('预约');
      expect(csv).toContain('报到');
      expect(csv).toContain('回签');
    });

    it('应该正确映射级别中文名称', () => {
      const allLevels: RiskItem[] = [
        {
          checkId: 'CHECK001',
          checkType: 'CT',
          status: CheckStatus.Reporting,
          currentStage: Stage.ReportWriting,
          elapsedMinutes: 10,
          pressure: 10,
          level: PressureLevel.Normal,
          isOverdue: false
        },
        {
          checkId: 'CHECK002',
          checkType: 'X光',
          status: CheckStatus.Reporting,
          currentStage: Stage.ReportWriting,
          elapsedMinutes: 50,
          pressure: 50,
          level: PressureLevel.Attention,
          isOverdue: false
        },
        {
          checkId: 'CHECK003',
          checkType: 'MRI',
          status: CheckStatus.Reporting,
          currentStage: Stage.ReportWriting,
          elapsedMinutes: 80,
          pressure: 80,
          level: PressureLevel.Warning,
          isOverdue: false
        },
        {
          checkId: 'CHECK004',
          checkType: 'B超',
          status: CheckStatus.Reporting,
          currentStage: Stage.ReportWriting,
          elapsedMinutes: 100,
          pressure: 100,
          level: PressureLevel.Alert,
          isOverdue: true
        }
      ];

      const reporter = new CsvReporter();
      const csv = reporter.generate(allLevels, mockDetectedAt);

      expect(csv).toContain('正常');
      expect(csv).toContain('关注');
      expect(csv).toContain('警告');
      expect(csv).toContain('告警');
    });
  });
});

describe('便捷函数', () => {
  const mockRiskItems: RiskItem[] = [
    {
      checkId: 'CHECK001',
      checkType: 'CT',
      status: CheckStatus.Reporting,
      currentStage: Stage.ReportWriting,
      elapsedMinutes: 120,
      pressure: 85.5,
      level: PressureLevel.Warning,
      nearestThresholdMinutes: -10,
      threshold: 90,
      isOverdue: true
    }
  ];

  const mockDetectedAt = new Date('2026-04-17T10:30:00');
  const testOutputPath = path.join(__dirname, 'convenience-test.csv');

  afterEach(() => {
    if (fs.existsSync(testOutputPath)) {
      fs.unlinkSync(testOutputPath);
    }
  });

  describe('generateRiskCsv', () => {
    it('应该生成 CSV 字符串', () => {
      const csv = generateRiskCsv(mockRiskItems, mockDetectedAt);

      expect(csv).toContain('CHECK001');
      expect(csv).toContain('CT');
      expect(csv).toContain('85.5');
    });

    it('应该同时写入文件当指定 outputPath 时', () => {
      const csv = generateRiskCsv(mockRiskItems, mockDetectedAt, testOutputPath);

      expect(fs.existsSync(testOutputPath)).toBe(true);

      const fileContent = fs.readFileSync(testOutputPath, 'utf-8');
      expect(fileContent).toBe(csv);
    });
  });

  describe('generateRiskCsvFromResult', () => {
    it('应该从 RiskDetectionResult 生成 CSV', () => {
      const riskResult: RiskDetectionResult = {
        riskItems: mockRiskItems,
        statistics: {
          totalRecords: 10,
          atRiskCount: 1,
          attentionCount: 0,
          warningCount: 1,
          alertCount: 0,
          overdueCount: 1
        },
        options: {},
        detectedAt: mockDetectedAt
      };

      const csv = generateRiskCsvFromResult(riskResult);

      expect(csv).toContain('CHECK001');
      expect(csv).toContain('CT');
    });

    it('应该同时写入文件当指定 outputPath 时', () => {
      const riskResult: RiskDetectionResult = {
        riskItems: mockRiskItems,
        statistics: {
          totalRecords: 10,
          atRiskCount: 1,
          attentionCount: 0,
          warningCount: 1,
          alertCount: 0,
          overdueCount: 1
        },
        options: {},
        detectedAt: mockDetectedAt
      };

      const csv = generateRiskCsvFromResult(riskResult, testOutputPath);

      expect(fs.existsSync(testOutputPath)).toBe(true);

      const fileContent = fs.readFileSync(testOutputPath, 'utf-8');
      expect(fileContent).toBe(csv);
    });
  });
});