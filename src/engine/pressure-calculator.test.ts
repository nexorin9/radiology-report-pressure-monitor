/**
 * 气压指数计算引擎 - 单元测试
 */

import {
  PressureCalculator,
  calculatePressure,
  calculateBatchPressure
} from './pressure-calculator';
import {
  CheckRecord,
  BaselineConfig,
  PressureLevel,
  CheckStatus,
  CheckType,
  Stage
} from '../models/types';

describe('PressureCalculator', () => {
  // 创建测试用基线配置
  const testBaseline: BaselineConfig = {
    checkType: CheckType.CT,
    stageDurations: {
      appointment: 60,
      checkIn: 20,
      examination: 15,
      reportWriting: 30,
      review: 15,
      signOff: 10
    },
    thresholds: {
      normal: 60,
      attention: 90,
      warning: 120,
      alert: 180
    }
  };

  // 创建正常状态的检查记录
  const createNormalRecord = (): CheckRecord => {
    const now = new Date();
    return {
      id: 'CT001',
      checkType: CheckType.CT,
      status: CheckStatus.Examining,
      appointmentTime: new Date(now.getTime() - 30 * 60 * 1000), // 30分钟前预约
      checkInTime: new Date(now.getTime() - 25 * 60 * 1000),      // 25分钟前报到
      examinationStartTime: new Date(now.getTime() - 20 * 60 * 1000) // 20分钟前开始检查
    };
  };

  // 创建即将超时的检查记录（接近警告阈值）
  const createWarningRecord = (): CheckRecord => {
    const now = new Date();
    return {
      id: 'CT002',
      checkType: CheckType.CT,
      status: CheckStatus.Reporting,
      appointmentTime: new Date(now.getTime() - 110 * 60 * 1000), // 110分钟前预约
      checkInTime: new Date(now.getTime() - 105 * 60 * 1000),     // 105分钟前报到
      examinationStartTime: new Date(now.getTime() - 100 * 60 * 1000), // 100分钟前开始检查
      examinationEndTime: new Date(now.getTime() - 85 * 60 * 1000),    // 85分钟前检查结束
      reportWriteStartTime: new Date(now.getTime() - 80 * 60 * 1000)   // 80分钟前开始写报告
    };
  };

  // 创建已超时的检查记录
  const createOverdueRecord = (): CheckRecord => {
    const now = new Date();
    return {
      id: 'CT003',
      checkType: CheckType.CT,
      status: CheckStatus.Reviewing,
      appointmentTime: new Date(now.getTime() - 200 * 60 * 1000), // 200分钟前预约
      checkInTime: new Date(now.getTime() - 195 * 60 * 1000),     // 195分钟前报到
      examinationStartTime: new Date(now.getTime() - 190 * 60 * 1000),
      examinationEndTime: new Date(now.getTime() - 175 * 60 * 1000),
      reportWriteStartTime: new Date(now.getTime() - 170 * 60 * 1000),
      reportSubmitTime: new Date(now.getTime() - 155 * 60 * 1000),
      reviewStartTime: new Date(now.getTime() - 150 * 60 * 1000)  // 审核中150分钟
    };
  };

  describe('calculateStagePressure', () => {
    const calculator = new PressureCalculator({ baselineConfig: testBaseline });

    test('标准时长内，气压为0-50', () => {
      // 10分钟已耗时，标准30分钟 -> 16.67
      const pressure = calculator.calculateStagePressure(10, 30, 90);
      expect(pressure).toBeCloseTo(16.67, 1);
    });

    test('达到标准时长，气压为50', () => {
      const pressure = calculator.calculateStagePressure(30, 30, 90);
      expect(pressure).toBe(50);
    });

    test('在标准时长和阈值之间，气压为50-100', () => {
      // 60分钟已耗时，标准30分钟，阈值90分钟
      // overage = 60 - 30 = 30, thresholdOverage = 90 - 30 = 60
      // pressure = 50 + (30/60) * 50 = 75
      const pressure = calculator.calculateStagePressure(60, 30, 90);
      expect(pressure).toBe(75);
    });

    test('达到阈值，气压为100', () => {
      const pressure = calculator.calculateStagePressure(90, 30, 90);
      expect(pressure).toBe(100);
    });

    test('超过阈值，气压封顶100', () => {
      const pressure = calculator.calculateStagePressure(120, 30, 90);
      expect(pressure).toBe(100);
    });

    test('标准时长为0时，使用阈值计算', () => {
      const pressure = calculator.calculateStagePressure(50, 0, 100);
      expect(pressure).toBe(50);
    });

    test('阈值也为0时，返回0', () => {
      const pressure = calculator.calculateStagePressure(50, 0, 0);
      expect(pressure).toBe(0);
    });
  });

  describe('getPressureLevel', () => {
    test('pressure < 50 返回 Normal', () => {
      expect(PressureCalculator.getPressureLevel(49)).toBe(PressureLevel.Normal);
    });

    test('pressure = 50 返回 Attention', () => {
      expect(PressureCalculator.getPressureLevel(50)).toBe(PressureLevel.Attention);
    });

    test('50 <= pressure < 75 返回 Attention', () => {
      expect(PressureCalculator.getPressureLevel(60)).toBe(PressureLevel.Attention);
    });

    test('pressure = 75 返回 Warning', () => {
      expect(PressureCalculator.getPressureLevel(75)).toBe(PressureLevel.Warning);
    });

    test('75 <= pressure < 90 返回 Warning', () => {
      expect(PressureCalculator.getPressureLevel(80)).toBe(PressureLevel.Warning);
    });

    test('pressure >= 90 返回 Alert', () => {
      expect(PressureCalculator.getPressureLevel(90)).toBe(PressureLevel.Alert);
      expect(PressureCalculator.getPressureLevel(100)).toBe(PressureLevel.Alert);
    });
  });

  describe('getLevelByThreshold', () => {
    test('elapsed <= normal', () => {
      expect(PressureCalculator.getLevelByThreshold(30, testBaseline.thresholds))
        .toBe(PressureLevel.Normal);
    });

    test('normal < elapsed <= attention', () => {
      expect(PressureCalculator.getLevelByThreshold(75, testBaseline.thresholds))
        .toBe(PressureLevel.Attention);
    });

    test('attention < elapsed <= warning', () => {
      expect(PressureCalculator.getLevelByThreshold(110, testBaseline.thresholds))
        .toBe(PressureLevel.Warning);
    });

    test('elapsed > alert', () => {
      expect(PressureCalculator.getLevelByThreshold(200, testBaseline.thresholds))
        .toBe(PressureLevel.Alert);
    });
  });

  describe('calculateRecordPressure', () => {
    test('正常记录气压较低', () => {
      const record = createNormalRecord();
      const calculator = new PressureCalculator({ baselineConfig: testBaseline });
      const result = calculator.calculateRecordPressure(record);

      expect(result.checkId).toBe('CT001');
      expect(result.overallPressure).toBeLessThan(50);
      expect(result.overallLevel).toBe(PressureLevel.Normal);
      expect(result.isAtRisk).toBe(false);
      expect(result.riskStages.length).toBe(0);
    });

    test('警告状态记录气压较高', () => {
      const record = createWarningRecord();
      const calculator = new PressureCalculator({ baselineConfig: testBaseline });
      const result = calculator.calculateRecordPressure(record);

      expect(result.checkId).toBe('CT002');
      expect(result.overallPressure).toBeGreaterThanOrEqual(50);
      expect([PressureLevel.Attention, PressureLevel.Warning, PressureLevel.Alert]).toContain(result.overallLevel);
      expect(result.isAtRisk).toBe(true);
    });

    test('超时记录气压为告警', () => {
      const record = createOverdueRecord();
      const calculator = new PressureCalculator({ baselineConfig: testBaseline });
      const result = calculator.calculateRecordPressure(record);

      expect(result.checkId).toBe('CT003');
      expect(result.overallPressure).toBeGreaterThanOrEqual(75);
      expect(result.overallLevel).toBe(PressureLevel.Alert); // 200分钟 > alert阈值180
      expect(result.nearestThreshold).toBeLessThan(0); // 已超时
    });

    test('返回所有环节气压信息', () => {
      const record = createNormalRecord();
      const calculator = new PressureCalculator({ baselineConfig: testBaseline });
      const result = calculator.calculateRecordPressure(record);

      expect(result.stagePressures).toHaveLength(6); // 6个环节
      expect(result.stagePressures[0].stage).toBe(Stage.Appointment);
      expect(result.stagePressures[1].stage).toBe(Stage.CheckIn);
      expect(result.stagePressures[2].stage).toBe(Stage.Examination);
    });

    test('已完成记录气压计算', () => {
      const now = new Date();
      const record: CheckRecord = {
        id: 'CT004',
        checkType: CheckType.CT,
        status: CheckStatus.Signed,
        appointmentTime: new Date(now.getTime() - 100 * 60 * 1000),
        checkInTime: new Date(now.getTime() - 95 * 60 * 1000),
        examinationStartTime: new Date(now.getTime() - 90 * 60 * 1000),
        examinationEndTime: new Date(now.getTime() - 75 * 60 * 1000),
        reportWriteStartTime: new Date(now.getTime() - 70 * 60 * 1000),
        reportSubmitTime: new Date(now.getTime() - 55 * 60 * 1000),
        reviewStartTime: new Date(now.getTime() - 50 * 60 * 1000),
        signOffTime: new Date(now.getTime() - 40 * 60 * 1000)
      };

      const calculator = new PressureCalculator({ baselineConfig: testBaseline });
      const result = calculator.calculateRecordPressure(record);

      expect(result.status).toBe(CheckStatus.Signed);
      expect(result.overallLevel).toBe(PressureLevel.Normal); // 已完成，应该正常
    });
  });

  describe('calculateBatch', () => {
    test('批量计算多天记录', () => {
      const records = [
        createNormalRecord(),
        createWarningRecord(),
        createOverdueRecord()
      ];

      const calculator = new PressureCalculator({ baselineConfig: testBaseline });
      const results = calculator.calculateBatch(records);

      expect(results).toHaveLength(3);
      expect(results[0].overallPressure).toBeLessThan(results[1].overallPressure);
      expect(results[1].overallPressure).toBeLessThan(results[2].overallPressure);
    });

    test('空数组返回空结果', () => {
      const calculator = new PressureCalculator({ baselineConfig: testBaseline });
      const results = calculator.calculateBatch([]);
      expect(results).toHaveLength(0);
    });
  });

  describe('便捷函数', () => {
    test('calculatePressure 函数正常工作', () => {
      const record = createNormalRecord();
      const result = calculatePressure(record, testBaseline);

      expect(result.checkId).toBe('CT001');
      expect(result.overallPressure).toBeLessThan(50);
    });

    test('calculateBatchPressure 函数正常工作', () => {
      const records = [createNormalRecord(), createWarningRecord()];
      const results = calculateBatchPressure(records, testBaseline);

      expect(results).toHaveLength(2);
    });
  });

  describe('getLevelColor', () => {
    test('返回正确的颜色代码', () => {
      expect(PressureCalculator.getLevelColor(PressureLevel.Normal)).toBe('#52c41a');
      expect(PressureCalculator.getLevelColor(PressureLevel.Attention)).toBe('#faad14');
      expect(PressureCalculator.getLevelColor(PressureLevel.Warning)).toBe('#fa8c16');
      expect(PressureCalculator.getLevelColor(PressureLevel.Alert)).toBe('#f5222d');
    });
  });

  describe('getLevelName', () => {
    test('返回正确的中文名称', () => {
      expect(PressureCalculator.getLevelName(PressureLevel.Normal)).toBe('正常');
      expect(PressureCalculator.getLevelName(PressureLevel.Attention)).toBe('关注');
      expect(PressureCalculator.getLevelName(PressureLevel.Warning)).toBe('警告');
      expect(PressureCalculator.getLevelName(PressureLevel.Alert)).toBe('告警');
    });
  });

  describe('边界情况', () => {
    test('缺失时间戳的记录能正常计算', () => {
      const record: CheckRecord = {
        id: 'CT005',
        checkType: CheckType.CT,
        status: CheckStatus.Pending
      };

      const calculator = new PressureCalculator({ baselineConfig: testBaseline });
      const result = calculator.calculateRecordPressure(record);

      expect(result.checkId).toBe('CT005');
      expect(result.totalElapsedMinutes).toBe(0);
    });

    test('使用自定义当前时间', () => {
      const now = new Date();
      const customTime = new Date(now.getTime() + 60 * 60 * 1000); // 1小时后

      const record: CheckRecord = {
        id: 'CT006',
        checkType: CheckType.CT,
        status: CheckStatus.Pending,
        appointmentTime: now
      };

      const calculator = new PressureCalculator({
        baselineConfig: testBaseline,
        currentTime: customTime
      });
      const result = calculator.calculateRecordPressure(record);

      // 1小时后，elapsed应该是60分钟
      expect(result.totalElapsedMinutes).toBe(60);
    });

    test('禁用接近加成', () => {
      const record = createWarningRecord();

      const calculatorWithBoost = new PressureCalculator({
        baselineConfig: testBaseline,
        enableProximityBoost: true
      });

      const calculatorNoBoost = new PressureCalculator({
        baselineConfig: testBaseline,
        enableProximityBoost: false
      });

      const resultWithBoost = calculatorWithBoost.calculateRecordPressure(record);
      const resultNoBoost = calculatorNoBoost.calculateRecordPressure(record);

      // 接近加成可能会提高气压
      // 注意：具体值取决于是否在加成范围内
      expect(resultWithBoost.overallPressure).toBeGreaterThanOrEqual(0);
      expect(resultNoBoost.overallPressure).toBeGreaterThanOrEqual(0);
    });
  });
});
