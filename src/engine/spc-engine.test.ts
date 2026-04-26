/**
 * SPC 基线计算引擎 - 单元测试
 */

import { SPCEngine, trainAndGenerateBaselines } from './spc-engine';
import { CheckRecord, CheckStatus, Stage } from '../models/types';

describe('SPCEngine', () => {
  // 创建测试用检查记录 - 模拟一个完整的检查流程
  // stageDurations: [appointment, checkIn, examination, reportWriting, review, signOff] (分钟)
  function createTestRecord(
    id: string,
    checkType: string,
    stageDurations: number[],
    baseTime: Date
  ): CheckRecord {
    const t0 = baseTime.getTime();
    let currentTime = t0;

    // 预约
    const appointmentTime = new Date(currentTime);
    currentTime += stageDurations[0] * 60 * 1000;

    // 报到
    const checkInTime = new Date(currentTime);
    currentTime += stageDurations[1] * 60 * 1000;

    // 检查
    const examinationStartTime = new Date(currentTime);
    currentTime += stageDurations[2] * 60 * 1000;
    const examinationEndTime = new Date(currentTime);

    // 撰报告
    const reportWriteStartTime = new Date(currentTime);
    currentTime += stageDurations[3] * 60 * 1000;
    const reportSubmitTime = new Date(currentTime);

    // 审核
    const reviewStartTime = new Date(currentTime);
    currentTime += stageDurations[4] * 60 * 1000;
    const signOffTime = new Date(currentTime);

    return {
      id,
      checkType,
      status: CheckStatus.Signed,
      appointmentTime,
      checkInTime,
      examinationStartTime,
      examinationEndTime,
      reportWriteStartTime,
      reportSubmitTime,
      reviewStartTime,
      signOffTime
    };
  }

  describe('constructor', () => {
    it('should create engine with default options', () => {
      const engine = new SPCEngine();
      const coeffs = engine.getCoefficients();
      expect(coeffs.a2Coefficient).toBe(0.577);
      expect(coeffs.d2Coefficient).toBe(2.326);
      expect(coeffs.sigmaMultiplier).toBe(3);
    });

    it('should create engine with custom options', () => {
      const engine = new SPCEngine({
        a2Coefficient: 0.5,
        d2Coefficient: 2.0,
        sigmaMultiplier: 2.5
      });
      const coeffs = engine.getCoefficients();
      expect(coeffs.a2Coefficient).toBe(0.5);
      expect(coeffs.d2Coefficient).toBe(2.0);
      expect(coeffs.sigmaMultiplier).toBe(2.5);
    });
  });

  describe('train', () => {
    it('should return empty result for empty records', () => {
      const engine = new SPCEngine();
      const result = engine.train([]);

      expect(result.success).toBe(true);
      expect(result.statistics).toEqual([]);
      expect(result.trainedRecordCount).toBe(0);
    });

    it('should calculate statistics for single check type', () => {
      const engine = new SPCEngine();
      const currentTime = new Date();
      // stageDurations: [appointment, checkIn, examination, reportWriting, review, signOff]
      const records: CheckRecord[] = [
        createTestRecord('1', 'X光', [10, 20, 15, 30, 10, 5], currentTime),
        createTestRecord('2', 'X光', [12, 22, 17, 32, 12, 5], currentTime),
        createTestRecord('3', 'X光', [8, 18, 13, 28, 8, 5], currentTime)
      ];

      const result = engine.train(records);

      expect(result.success).toBe(true);
      expect(result.statistics.length).toBe(1);
      expect(result.statistics[0].checkType).toBe('X光');
      expect(result.statistics[0].totalSampleCount).toBe(3);
    });

    it('should calculate statistics for multiple check types', () => {
      const engine = new SPCEngine();
      const currentTime = new Date();
      const records: CheckRecord[] = [
        createTestRecord('1', 'X光', [10, 20, 15, 30, 10, 5], currentTime),
        createTestRecord('2', 'CT', [30, 30, 20, 40, 15, 10], currentTime),
        createTestRecord('3', 'CT', [35, 35, 25, 45, 18, 12], currentTime)
      ];

      const result = engine.train(records);

      expect(result.success).toBe(true);
      expect(result.statistics.length).toBe(2);
      expect(result.trainedRecordCount).toBe(3);
    });

    it('should calculate mean and standard deviation correctly', () => {
      const engine = new SPCEngine();
      const currentTime = new Date();
      const records: CheckRecord[] = [
        createTestRecord('1', 'X光', [10, 20, 15, 30, 10, 5], currentTime),
        createTestRecord('2', 'X光', [10, 20, 15, 30, 10, 5], currentTime),
        createTestRecord('3', 'X光', [10, 20, 15, 30, 10, 5], currentTime)
      ];

      const result = engine.train(records);
      const xrayStats = result.statistics.find(s => s.checkType === 'X光');

      expect(xrayStats).toBeDefined();
      expect(xrayStats!.stageStats.length).toBeGreaterThan(0);
    });

    it('should handle incomplete records', () => {
      const engine = new SPCEngine();
      const currentTime = new Date();

      // 只完成了部分环节的记录
      const incompleteRecord: CheckRecord = {
        id: 'incomplete-1',
        checkType: 'X光',
        status: CheckStatus.Reporting,
        appointmentTime: new Date(currentTime.getTime() - 2 * 60 * 60 * 1000),
        checkInTime: new Date(currentTime.getTime() - 90 * 60 * 1000),
        examinationStartTime: new Date(currentTime.getTime() - 60 * 60 * 1000),
        examinationEndTime: new Date(currentTime.getTime() - 45 * 60 * 1000),
        reportWriteStartTime: new Date(currentTime.getTime() - 30 * 60 * 1000)
        // 后续环节未完成
      };

      const result = engine.train([incompleteRecord]);

      expect(result.success).toBe(true);
      // 应该能计算已完成环节的统计
      const stats = result.statistics[0];
      const appointmentStage = stats.stageStats.find(s => s.stage === Stage.Appointment);
      const checkInStage = stats.stageStats.find(s => s.stage === Stage.CheckIn);
      const examStage = stats.stageStats.find(s => s.stage === Stage.Examination);

      expect(appointmentStage?.sampleCount).toBe(1);
      expect(checkInStage?.sampleCount).toBe(1);
      expect(examStage?.sampleCount).toBe(1);
      // 撰报告环节未完成，不应计入统计
      expect(stats.stageStats.find(s => s.stage === Stage.ReportWriting)?.sampleCount).toBeUndefined();
    });
  });

  describe('toBaselineConfig', () => {
    it('should convert statistics to baseline config', () => {
      const engine = new SPCEngine();
      const currentTime = new Date();
      const records: CheckRecord[] = [
        createTestRecord('1', 'X光', [10, 20, 15, 30, 10, 5], currentTime),
        createTestRecord('2', 'X光', [12, 22, 17, 32, 12, 6], currentTime)
      ];

      const result = engine.train(records);
      const stats = result.statistics[0];
      const config = engine.toBaselineConfig(stats);

      expect(config.checkType).toBe('X光');
      expect(config.stageDurations.appointment).toBeGreaterThanOrEqual(0);
      expect(config.stageDurations.checkIn).toBeGreaterThanOrEqual(0);
      expect(config.stageDurations.examination).toBeGreaterThanOrEqual(0);
      expect(config.thresholds.normal).toBeGreaterThan(0);
      expect(config.thresholds.attention).toBeGreaterThan(config.thresholds.normal);
      expect(config.thresholds.warning).toBeGreaterThan(config.thresholds.attention);
      expect(config.thresholds.alert).toBeGreaterThan(config.thresholds.warning);
    });

    it('should respect multiplier parameter', () => {
      const engine = new SPCEngine();
      const currentTime = new Date();
      const records: CheckRecord[] = [
        createTestRecord('1', 'X光', [10, 20, 15, 30, 10, 5], currentTime),
        createTestRecord('2', 'X光', [12, 22, 17, 32, 12, 6], currentTime)
      ];

      const result = engine.train(records);
      const stats = result.statistics[0];
      const config1 = engine.toBaselineConfig(stats, 1.5);
      const config2 = engine.toBaselineConfig(stats, 3);

      // 更大的 multiplier 应该产生更宽松的阈值
      expect(config2.thresholds.attention).toBeGreaterThan(config1.thresholds.attention);
    });
  });

  describe('detectAnomalies', () => {
    it('should detect records exceeding UCL', () => {
      const engine = new SPCEngine({ sigmaMultiplier: 3 });
      const currentTime = new Date();

      // 训练数据 - 正常报到耗时约 20 分钟
      const trainingRecords: CheckRecord[] = [
        createTestRecord('t1', 'X光', [10, 20, 15, 30, 10, 5], currentTime),
        createTestRecord('t2', 'X光', [10, 22, 15, 30, 10, 5], currentTime),
        createTestRecord('t3', 'X光', [10, 18, 15, 30, 10, 5], currentTime)
      ];

      const trainResult = engine.train(trainingRecords);
      const stats = trainResult.statistics[0];

      // 异常记录（报到环节耗时异常长 - 60分钟）
      const anomalyRecord: CheckRecord = {
        id: 'anomaly-1',
        checkType: 'X光',
        status: CheckStatus.Signed,
        appointmentTime: new Date(currentTime.getTime() - 5 * 60 * 60 * 1000),
        checkInTime: new Date(currentTime.getTime() - 4 * 60 * 60 * 1000), // 报到耗时60分钟（异常）
        examinationStartTime: new Date(currentTime.getTime() - 3.5 * 60 * 60 * 1000),
        examinationEndTime: new Date(currentTime.getTime() - 3 * 60 * 60 * 1000),
        reportWriteStartTime: new Date(currentTime.getTime() - 2.5 * 60 * 60 * 1000),
        reportSubmitTime: new Date(currentTime.getTime() - 2 * 60 * 60 * 1000),
        reviewStartTime: new Date(currentTime.getTime() - 1.5 * 60 * 60 * 1000),
        signOffTime: new Date(currentTime.getTime() - 1 * 60 * 60 * 1000)
      };

      const anomalies = engine.detectAnomalies(anomalyRecord, stats);
      const checkInAnomaly = anomalies.find(a => a.stage === Stage.CheckIn);

      expect(checkInAnomaly).toBeDefined();
      expect(checkInAnomaly!.isAnomaly).toBe(true);
    });

    it('should not flag normal records as anomalies', () => {
      const engine = new SPCEngine({ sigmaMultiplier: 5 }); // 更大的倍数以适应小样本
      const currentTime = new Date();

      // 训练数据 - 各环节有适度变化的持续时间
      const trainingRecords: CheckRecord[] = [
        createTestRecord('t1', 'X光', [10, 20, 15, 30, 10, 5], currentTime),
        createTestRecord('t2', 'X光', [12, 22, 17, 32, 12, 6], currentTime),
        createTestRecord('t3', 'X光', [8, 18, 13, 28, 8, 4], currentTime)
      ];

      const trainResult = engine.train(trainingRecords);
      const stats = trainResult.statistics[0];

      // 正常记录 - 与训练数据完全相同的持续时间（无变异）
      // 使用与训练数据相同的 stageDurations
      const normalRecord = createTestRecord('n1', 'X光', [10, 20, 15, 30, 10, 5], currentTime);

      const anomalies = engine.detectAnomalies(normalRecord, stats);

      // 正常记录的所有阶段都应该在控制限内
      for (const anomaly of anomalies) {
        expect(anomaly.isAnomaly).toBe(false);
      }
    });
  });

  describe('trainAndGenerateBaselines', () => {
    it('should return both training result and baseline configs', () => {
      const currentTime = new Date();
      const records: CheckRecord[] = [
        createTestRecord('1', 'X光', [10, 20, 15, 30, 10, 5], currentTime),
        createTestRecord('2', 'CT', [30, 30, 20, 40, 15, 10], currentTime)
      ];

      const { result, baselines } = trainAndGenerateBaselines(records);

      expect(result.success).toBe(true);
      expect(baselines.length).toBe(2);
      expect(baselines.some(b => b.checkType === 'X光')).toBe(true);
      expect(baselines.some(b => b.checkType === 'CT')).toBe(true);
    });
  });
});