/**
 * HTML 气压仪表盘生成器 - 单元测试
 */

import {
  PressureResult,
  RiskItem,
  PressureLevel,
  Stage,
  CheckStatus
} from '../models/types';
import { RiskDetectionResult } from '../engine/risk-detector';
import { HtmlReporter, generatePressureDashboard } from './html-reporter';
import * as fs from 'fs';
import * as path from 'path';

describe('HtmlReporter', () => {
  // 模拟气压计算结果数据
  const mockPressureResults: PressureResult[] = [
    {
      checkId: 'CHECK001',
      checkType: 'CT',
      status: CheckStatus.Reporting,
      overallPressure: 85.5,
      overallLevel: PressureLevel.Warning,
      stagePressures: [],
      totalElapsedMinutes: 120,
      isAtRisk: true,
      riskStages: [Stage.ReportWriting],
      nearestThreshold: -10,
      calculatedAt: new Date()
    },
    {
      checkId: 'CHECK002',
      checkType: 'X光',
      status: CheckStatus.Reviewing,
      overallPressure: 45.0,
      overallLevel: PressureLevel.Normal,
      stagePressures: [],
      totalElapsedMinutes: 30,
      isAtRisk: false,
      riskStages: [],
      nearestThreshold: 20,
      calculatedAt: new Date()
    },
    {
      checkId: 'CHECK003',
      checkType: 'MRI',
      status: CheckStatus.Examining,
      overallPressure: 95.0,
      overallLevel: PressureLevel.Alert,
      stagePressures: [],
      totalElapsedMinutes: 180,
      isAtRisk: true,
      riskStages: [Stage.Examination],
      nearestThreshold: -30,
      calculatedAt: new Date()
    },
    {
      checkId: 'CHECK004',
      checkType: 'B超',
      status: CheckStatus.Signed,
      overallPressure: 20.0,
      overallLevel: PressureLevel.Normal,
      stagePressures: [],
      totalElapsedMinutes: 25,
      isAtRisk: false,
      riskStages: [],
      nearestThreshold: 35,
      calculatedAt: new Date()
    }
  ];

  const mockRiskItems: RiskItem[] = [
    {
      checkId: 'CHECK003',
      checkType: 'MRI',
      status: CheckStatus.Examining,
      currentStage: Stage.Examination,
      elapsedMinutes: 180,
      pressure: 95.0,
      level: PressureLevel.Alert,
      nearestThresholdMinutes: -30,
      threshold: 150,
      isOverdue: true
    },
    {
      checkId: 'CHECK001',
      checkType: 'CT',
      status: CheckStatus.Reporting,
      currentStage: Stage.ReportWriting,
      elapsedMinutes: 120,
      pressure: 85.5,
      level: PressureLevel.Warning,
      nearestThresholdMinutes: -10,
      threshold: 110,
      isOverdue: true
    }
  ];

  const mockRiskResult: RiskDetectionResult = {
    riskItems: mockRiskItems,
    statistics: {
      totalRecords: 4,
      atRiskCount: 2,
      attentionCount: 0,
      warningCount: 1,
      alertCount: 1,
      overdueCount: 2
    },
    options: {},
    detectedAt: new Date()
  };

  describe('constructor', () => {
    it('should use default options when not provided', () => {
      const reporter = new HtmlReporter();
      expect(reporter).toBeDefined();
    });

    it('should merge custom options with defaults', () => {
      const reporter = new HtmlReporter({
        title: 'Custom Title',
        useCdn: false
      });
      expect(reporter).toBeDefined();
    });
  });

  describe('generate', () => {
    it('should generate HTML string', () => {
      const reporter = new HtmlReporter();
      const html = reporter.generate(mockPressureResults, mockRiskResult);
      expect(html).toBeDefined();
      expect(typeof html).toBe('string');
      expect(html.length).toBeGreaterThan(0);
    });

    it('should contain proper HTML structure', () => {
      const reporter = new HtmlReporter();
      const html = reporter.generate(mockPressureResults, mockRiskResult);

      expect(html).toContain('<!DOCTYPE html>');
      expect(html).toContain('<html lang="zh-CN">');
      expect(html).toContain('<head>');
      expect(html).toContain('</body>');
      expect(html).toContain('</html>');
    });

    it('should contain ECharts CDN when useCdn is true', () => {
      const reporter = new HtmlReporter({ useCdn: true });
      const html = reporter.generate(mockPressureResults, mockRiskResult);

      expect(html).toContain('echarts');
      expect(html).toContain('cdn.jsdelivr.net');
    });

    it('should not contain ECharts CDN when useCdn is false', () => {
      const reporter = new HtmlReporter({ useCdn: false });
      const html = reporter.generate(mockPressureResults, mockRiskResult);

      expect(html).not.toContain('cdn.jsdelivr.net');
    });

    it('should contain custom title', () => {
      const customTitle = '自定义仪表盘';
      const reporter = new HtmlReporter({ title: customTitle });
      const html = reporter.generate(mockPressureResults, mockRiskResult);

      expect(html).toContain(customTitle);
    });

    it('should contain statistics data', () => {
      const reporter = new HtmlReporter();
      const html = reporter.generate(mockPressureResults, mockRiskResult);

      expect(html).toContain('检查记录总数');
      expect(html).toContain('4');
      expect(html).toContain('风险记录数');
      expect(html).toContain('2');
    });

    it('should contain risk items table', () => {
      const reporter = new HtmlReporter();
      const html = reporter.generate(mockPressureResults, mockRiskResult);

      expect(html).toContain('超时风险清单');
      expect(html).toContain('CHECK003');
      expect(html).toContain('CHECK001');
    });

    it('should contain pressure ranking table', () => {
      const reporter = new HtmlReporter();
      const html = reporter.generate(mockPressureResults, mockRiskResult);

      expect(html).toContain('气压指数排名');
      expect(html).toContain('全部检查气压排名');
    });

    it('should contain chart containers', () => {
      const reporter = new HtmlReporter();
      const html = reporter.generate(mockPressureResults, mockRiskResult);

      expect(html).toContain('pressure-ranking-chart');
      expect(html).toContain('check-type-chart');
      expect(html).toContain('level-distribution-chart');
      expect(html).toContain('pressure-gauge-chart');
    });

    it('should handle empty pressure results', () => {
      const reporter = new HtmlReporter();
      const html = reporter.generate([]);

      expect(html).toContain('暂无数据');
    });

    it('should handle undefined risk result', () => {
      const reporter = new HtmlReporter();
      const html = reporter.generate(mockPressureResults);

      expect(html).toContain('暂无超时记录');
    });

    it('should write to file when outputPath is provided', () => {
      const reporter = new HtmlReporter();
      const outputPath = path.join(__dirname, 'test-output.html');

      const html = reporter.generate(mockPressureResults, mockRiskResult, outputPath);

      expect(fs.existsSync(outputPath)).toBe(true);
      const fileContent = fs.readFileSync(outputPath, 'utf-8');
      expect(fileContent).toBe(html);

      // Clean up
      fs.unlinkSync(outputPath);
    });
  });

  describe('generatePressureDashboard (convenience function)', () => {
    it('should generate HTML with default options', () => {
      const html = generatePressureDashboard(mockPressureResults, mockRiskResult);

      expect(html).toBeDefined();
      expect(typeof html).toBe('string');
    });

    it('should accept outputPath parameter', () => {
      const outputPath = path.join(__dirname, 'test-dashboard.html');

      generatePressureDashboard(mockPressureResults, mockRiskResult, outputPath);

      expect(fs.existsSync(outputPath)).toBe(true);

      // Clean up
      fs.unlinkSync(outputPath);
    });

    it('should accept options parameter', () => {
      const html = generatePressureDashboard(
        mockPressureResults,
        mockRiskResult,
        undefined,
        { title: 'Test Dashboard' }
      );

      expect(html).toContain('Test Dashboard');
    });
  });
});
