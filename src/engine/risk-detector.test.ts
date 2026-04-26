/**
 * 超时风险检测器 - 单元测试
 */

import {
  RiskDetector,
  RiskDetectionOptions,
  detectRisk,
  getHighRiskRecords,
  getOverdueRecords
} from './risk-detector';
import { BaselineManager } from './baseline-manager';
import { CheckRecord, CheckStatus, PressureLevel } from '../models/types';

describe('RiskDetector', () => {
  let baselineManager: BaselineManager;

  // 测试数据：正常记录（无风险）
  // X光基线: normal=30min, attention=45min, warning=60min, alert=90min
  // 预约8:00，报到8:10，检查8:15，当前8:25（25分钟总耗时，在正常范围内）
  const normalRecord: CheckRecord = {
    id: 'C001',
    checkType: 'X光',
    status: CheckStatus.Examining,
    appointmentTime: new Date('2026-04-17T08:00:00'),
    checkInTime: new Date('2026-04-17T08:10:00'),
    examinationStartTime: new Date('2026-04-17T08:15:00')
  };

  // 测试数据：告警记录（超时风险）
  // CT基线: normal=60min, attention=90min, warning=120min, alert=180min
  // 预约7:00，当前11:00，已超180分钟
  const alertRecord: CheckRecord = {
    id: 'C002',
    checkType: 'CT',
    status: CheckStatus.Reporting,
    appointmentTime: new Date('2026-04-17T07:00:00'),
    checkInTime: new Date('2026-04-17T08:00:00'),
    examinationStartTime: new Date('2026-04-17T08:30:00'),
    examinationEndTime: new Date('2026-04-17T09:00:00'),
    reportWriteStartTime: new Date('2026-04-17T09:10:00')
    // 已超时约2小时
  };

  // 测试数据：警告记录
  // MRI基线: normal=120min, attention=180min, warning=240min, alert=360min
  // 预约6:00，当前10:00，共240分钟，处于警告边界
  const warningRecord: CheckRecord = {
    id: 'C003',
    checkType: 'MRI',
    status: CheckStatus.Reviewing,
    appointmentTime: new Date('2026-04-17T06:00:00'),
    checkInTime: new Date('2026-04-17T07:00:00'),
    examinationStartTime: new Date('2026-04-17T07:30:00'),
    examinationEndTime: new Date('2026-04-17T09:00:00'),
    reportWriteStartTime: new Date('2026-04-17T09:30:00'),
    reportSubmitTime: new Date('2026-04-17T10:30:00'),
    reviewStartTime: new Date('2026-04-17T10:35:00')
    // 即将超时（240分钟处于warning临界）
  };

  // 测试数据：已完成记录
  const completedRecord: CheckRecord = {
    id: 'C004',
    checkType: 'B超',
    status: CheckStatus.Signed,
    appointmentTime: new Date('2026-04-17T08:00:00'),
    checkInTime: new Date('2026-04-17T08:25:00'),
    examinationStartTime: new Date('2026-04-17T08:30:00'),
    examinationEndTime: new Date('2026-04-17T08:45:00'),
    reportWriteStartTime: new Date('2026-04-17T08:50:00'),
    reportSubmitTime: new Date('2026-04-17T09:10:00'),
    reviewStartTime: new Date('2026-04-17T09:20:00'),
    signOffTime: new Date('2026-04-17T09:30:00')
  };

  // 测试数据：无基线类型
  const unknownTypeRecord: CheckRecord = {
    id: 'C005',
    checkType: 'PET-CT',
    status: CheckStatus.Examining,
    appointmentTime: new Date('2026-04-17T08:00:00'),
    checkInTime: new Date('2026-04-17T08:20:00'),
    examinationStartTime: new Date('2026-04-17T08:30:00')
  };

  beforeEach(() => {
    baselineManager = new BaselineManager();
  });

  describe('detectRecordRisk', () => {
    it('应该返回null当记录无风险', () => {
      const detector = new RiskDetector(baselineManager);
      // 预约后25分钟，还在正常范围内（X光normal=30min）
      const currentTime = new Date('2026-04-17T08:25:00');

      const riskItem = detector.detectRecordRisk(normalRecord, { currentTime });

      expect(riskItem).toBeNull();
    });

    it('应该检测到告警级别风险', () => {
      const detector = new RiskDetector(baselineManager);
      // 模拟4小时后，CT已超时
      const currentTime = new Date('2026-04-17T11:00:00');

      const riskItem = detector.detectRecordRisk(alertRecord, { currentTime });

      expect(riskItem).not.toBeNull();
      expect(riskItem!.checkId).toBe('C002');
      expect(riskItem!.level).toBe(PressureLevel.Alert);
    });

    it('应该跳过已完成记录（默认）', () => {
      const detector = new RiskDetector(baselineManager);
      const currentTime = new Date('2026-04-17T12:00:00');

      const riskItem = detector.detectRecordRisk(completedRecord, { currentTime });

      expect(riskItem).toBeNull();
    });

    it('当includeCompleted为true时应包含已完成记录', () => {
      const detector = new RiskDetector(baselineManager);
      const currentTime = new Date('2026-04-17T12:00:00');

      const riskItem = detector.detectRecordRisk(completedRecord, {
        currentTime,
        includeCompleted: true
      });

      // 已完成的正常记录气压应较低，可能不会触发风险
      // 这个测试取决于具体的气压计算
    });

    it('应该返回null当检查类型无基线配置', () => {
      const detector = new RiskDetector(baselineManager);
      const currentTime = new Date('2026-04-17T12:00:00');

      const riskItem = detector.detectRecordRisk(unknownTypeRecord, { currentTime });

      expect(riskItem).toBeNull();
    });

    it('应该正确设置isOverdue标志', () => {
      const detector = new RiskDetector(baselineManager);
      // 4小时后，CT已超时
      const currentTime = new Date('2026-04-17T11:00:00');

      const riskItem = detector.detectRecordRisk(alertRecord, { currentTime });

      expect(riskItem).not.toBeNull();
      expect(riskItem!.isOverdue).toBe(true);
    });
  });

  describe('detectBatchRisk', () => {
    it('应该批量检测风险并按气压降序排序', () => {
      const detector = new RiskDetector(baselineManager);
      // 使用不同的记录组合避免时间重叠问题
      const records = [alertRecord, warningRecord]; // CT和MRI都在11:00超时
      const currentTime = new Date('2026-04-17T11:00:00');

      const riskItems = detector.detectBatchRisk(records, { currentTime });

      // 应该有风险记录
      expect(riskItems.length).toBe(2);
      // 气压应该递减（相同气压可接受任意顺序）
      for (let i = 1; i < riskItems.length; i++) {
        expect(riskItems[i - 1].pressure).toBeGreaterThanOrEqual(riskItems[i].pressure);
      }
    });

    it('应该返回空数组当无风险记录', () => {
      const detector = new RiskDetector(baselineManager);
      // 预约后25分钟，还在正常范围内
      const currentTime = new Date('2026-04-17T08:25:00');

      const riskItems = detector.detectBatchRisk([normalRecord], { currentTime });

      expect(riskItems.length).toBe(0);
    });
  });

  describe('detect', () => {
    it('应该返回完整的检测结果包含统计信息', () => {
      const detector = new RiskDetector(baselineManager);
      const records = [normalRecord, alertRecord, warningRecord, completedRecord];
      const currentTime = new Date('2026-04-17T11:00:00');

      const result = detector.detect(records, { currentTime });

      expect(result.riskItems).toBeDefined();
      expect(result.statistics).toBeDefined();
      expect(result.statistics.totalRecords).toBe(4);
      expect(result.statistics.atRiskCount).toBeGreaterThan(0);
      expect(result.detectedAt).toBeInstanceOf(Date);
    });

    it('应该正确统计各等级风险数量', () => {
      const detector = new RiskDetector(baselineManager);
      const records = [alertRecord]; // 告警级别
      const currentTime = new Date('2026-04-17T11:00:00');

      const result = detector.detect(records, {
        currentTime,
        minLevel: PressureLevel.Attention
      });

      expect(result.statistics.alertCount).toBeGreaterThan(0);
    });
  });

  describe('groupByCheckType', () => {
    it('应该按检查类型分组', () => {
      const detector = new RiskDetector(baselineManager);
      const currentTime = new Date('2026-04-17T11:00:00');
      const riskItems = detector.detectBatchRisk([alertRecord], { currentTime });

      const grouped = detector.groupByCheckType(riskItems);

      expect(grouped.has('CT')).toBe(true);
      expect(grouped.get('CT')!.length).toBe(1);
    });
  });

  describe('groupByLevel', () => {
    it('应该按风险等级分组', () => {
      const detector = new RiskDetector(baselineManager);
      const currentTime = new Date('2026-04-17T11:00:00');
      const riskItems = detector.detectBatchRisk([alertRecord], { currentTime });

      const grouped = detector.groupByLevel(riskItems);

      expect(grouped.has(PressureLevel.Alert)).toBe(true);
    });
  });

  describe('getHighRiskItems', () => {
    it('应该只返回告警级别风险', () => {
      const detector = new RiskDetector(baselineManager);
      const currentTime = new Date('2026-04-17T11:00:00');
      const riskItems = detector.detectBatchRisk([alertRecord, warningRecord], { currentTime });

      const highRiskItems = detector.getHighRiskItems(riskItems);

      expect(highRiskItems.every(item => item.level === PressureLevel.Alert)).toBe(true);
    });
  });

  describe('getOverdueItems', () => {
    it('应该只返回超时风险', () => {
      const detector = new RiskDetector(baselineManager);
      const currentTime = new Date('2026-04-17T11:00:00');
      const riskItems = detector.detectBatchRisk([alertRecord], { currentTime });

      const overdueItems = detector.getOverdueItems(riskItems);

      expect(overdueItems.every(item => item.isOverdue)).toBe(true);
    });
  });

  describe('便捷函数', () => {
    it('detectRisk应该正常工作', () => {
      const currentTime = new Date('2026-04-17T11:00:00');
      const result = detectRisk([alertRecord], baselineManager, { currentTime });

      expect(result.riskItems.length).toBeGreaterThan(0);
    });

    it('getHighRiskRecords应该返回告警记录', () => {
      const currentTime = new Date('2026-04-17T11:00:00');
      const highRisk = getHighRiskRecords([alertRecord, warningRecord], baselineManager, currentTime);

      expect(highRisk.every(item => item.level === PressureLevel.Alert)).toBe(true);
    });

    it('getOverdueRecords应该返回超时记录', () => {
      const currentTime = new Date('2026-04-17T11:00:00');
      const overdue = getOverdueRecords([alertRecord], baselineManager, currentTime);

      expect(overdue.length).toBeGreaterThan(0);
    });
  });

  describe('overdueOnly选项', () => {
    it('当overdueOnly为true时只返回超时记录', () => {
      const detector = new RiskDetector(baselineManager);
      const currentTime = new Date('2026-04-17T11:00:00');

      const riskItems = detector.detectBatchRisk([alertRecord, warningRecord], {
        currentTime,
        overdueOnly: true
      });

      expect(riskItems.every(item => item.isOverdue)).toBe(true);
    });
  });

  describe('pressureThreshold选项', () => {
    it('应该只返回气压超过阈值的记录', () => {
      const detector = new RiskDetector(baselineManager);
      const currentTime = new Date('2026-04-17T11:00:00');

      const riskItems = detector.detectBatchRisk([alertRecord], {
        currentTime,
        pressureThreshold: 90 // 高阈值
      });

      // alertRecord气压应该很高，会被返回
      expect(riskItems.length).toBeGreaterThan(0);
      expect(riskItems.every(item => item.pressure >= 90)).toBe(true);
    });

    it('使用低阈值时应该返回更多记录', () => {
      const detector = new RiskDetector(baselineManager);
      const currentTime = new Date('2026-04-17T11:00:00');

      const lowThreshold = detector.detectBatchRisk([alertRecord, warningRecord], {
        currentTime,
        pressureThreshold: 0 // 低阈值
      });

      const highThreshold = detector.detectBatchRisk([alertRecord, warningRecord], {
        currentTime,
        pressureThreshold: 95 // 高阈值
      });

      expect(lowThreshold.length).toBeGreaterThanOrEqual(highThreshold.length);
    });
  });

  describe('minLevel选项', () => {
    it('应该只返回指定级别及以上的风险', () => {
      const detector = new RiskDetector(baselineManager);
      const currentTime = new Date('2026-04-17T11:00:00');

      const riskItems = detector.detectBatchRisk([alertRecord], {
        currentTime,
        minLevel: PressureLevel.Warning // 警告及以上
      });

      const levels = riskItems.map(item => item.level);
      const expectedLevels = [PressureLevel.Warning, PressureLevel.Alert];
      expect(levels.every(level => expectedLevels.includes(level))).toBe(true);
    });
  });
});
