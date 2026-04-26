/**
 * 基线管理器单元测试
 */

import { BaselineManager, DEFAULT_BASELINES, createBaselineManager } from './baseline-manager';
import { CheckType, Stage } from '../models/types';

describe('BaselineManager', () => {
  describe('构造函数和默认配置', () => {
    it('应创建基线管理器实例', () => {
      const manager = new BaselineManager();
      expect(manager).toBeDefined();
    });

    it('应包含4种默认检查类型基线', () => {
      const manager = new BaselineManager();
      const types = manager.getRegisteredTypes();
      expect(types).toContain(CheckType.XRay);
      expect(types).toContain(CheckType.CT);
      expect(types).toContain(CheckType.MRI);
      expect(types).toContain(CheckType.Ultrasound);
      expect(types.length).toBe(4);
    });

    it('createBaselineManager 应创建新实例', () => {
      const manager = createBaselineManager();
      expect(manager).toBeInstanceOf(BaselineManager);
    });
  });

  describe('getBaseline', () => {
    const manager = new BaselineManager();

    it('应返回 X光 基线配置', () => {
      const baseline = manager.getBaseline(CheckType.XRay);
      expect(baseline).toBeDefined();
      expect(baseline?.checkType).toBe(CheckType.XRay);
    });

    it('应返回 CT 基线配置', () => {
      const baseline = manager.getBaseline(CheckType.CT);
      expect(baseline).toBeDefined();
      expect(baseline?.checkType).toBe(CheckType.CT);
    });

    it('应返回 MRI 基线配置', () => {
      const baseline = manager.getBaseline(CheckType.MRI);
      expect(baseline).toBeDefined();
      expect(baseline?.checkType).toBe(CheckType.MRI);
    });

    it('应返回 B超 基线配置', () => {
      const baseline = manager.getBaseline(CheckType.Ultrasound);
      expect(baseline).toBeDefined();
      expect(baseline?.checkType).toBe(CheckType.Ultrasound);
    });

    it('不存在的类型应返回 undefined', () => {
      const baseline = manager.getBaseline('不存在的检查类型');
      expect(baseline).toBeUndefined();
    });
  });

  describe('getAllBaselines', () => {
    it('应返回所有基线配置', () => {
      const manager = new BaselineManager();
      const baselines = manager.getAllBaselines();
      expect(baselines.length).toBe(4);
    });
  });

  describe('setBaseline 和 removeBaseline', () => {
    it('应添加新基线配置', () => {
      const manager = new BaselineManager();
      const newBaseline = {
        checkType: 'PETCT',
        stageDurations: {
          appointment: 180,
          checkIn: 30,
          examination: 30,
          reportWriting: 60,
          review: 20,
          signOff: 10
        },
        thresholds: {
          normal: 180,
          attention: 240,
          warning: 300,
          alert: 360
        }
      };

      manager.setBaseline(newBaseline);
      const retrieved = manager.getBaseline('PETCT');
      expect(retrieved).toBeDefined();
      expect(retrieved?.checkType).toBe('PETCT');
      expect(manager.getRegisteredTypes().length).toBe(5);
    });

    it('应更新现有基线配置', () => {
      const manager = new BaselineManager();
      const updatedBaseline = {
        checkType: CheckType.XRay,
        stageDurations: {
          appointment: 45,
          checkIn: 20,
          examination: 15,
          reportWriting: 30,
          review: 15,
          signOff: 10
        },
        thresholds: {
          normal: 45,
          attention: 60,
          warning: 90,
          alert: 120
        }
      };

      manager.setBaseline(updatedBaseline);
      const retrieved = manager.getBaseline(CheckType.XRay);
      expect(retrieved?.stageDurations.appointment).toBe(45);
      expect(retrieved?.thresholds.normal).toBe(45);
    });

    it('removeBaseline 应移除基线', () => {
      const manager = new BaselineManager();
      manager.setBaseline({
        checkType: 'TempType',
        stageDurations: {
          appointment: 30,
          checkIn: 15,
          examination: 10,
          reportWriting: 20,
          review: 10,
          signOff: 5
        },
        thresholds: {
          normal: 30,
          attention: 45,
          warning: 60,
          alert: 90
        }
      });

      expect(manager.getBaseline('TempType')).toBeDefined();
      const removed = manager.removeBaseline('TempType');
      expect(removed).toBe(true);
      expect(manager.getBaseline('TempType')).toBeUndefined();
    });

    it('移除不存在的基线应返回 false', () => {
      const manager = new BaselineManager();
      const removed = manager.removeBaseline('不存在的类型');
      expect(removed).toBe(false);
    });
  });

  describe('getStageDuration', () => {
    const manager = new BaselineManager();

    it('应返回各环节标准时长', () => {
      expect(manager.getStageDuration(CheckType.XRay, Stage.Appointment)).toBe(30);
      expect(manager.getStageDuration(CheckType.XRay, Stage.Examination)).toBe(10);
      expect(manager.getStageDuration(CheckType.XRay, Stage.ReportWriting)).toBe(20);
      expect(manager.getStageDuration(CheckType.XRay, Stage.Review)).toBe(10);
      expect(manager.getStageDuration(CheckType.XRay, Stage.SignOff)).toBe(5);
    });

    it('不存在的类型应返回 0', () => {
      expect(manager.getStageDuration('不存在', Stage.Appointment)).toBe(0);
    });
  });

  describe('getThresholds', () => {
    const manager = new BaselineManager();

    it('应返回阈值配置', () => {
      const thresholds = manager.getThresholds(CheckType.XRay);
      expect(thresholds).toBeDefined();
      expect(thresholds?.normal).toBe(30);
      expect(thresholds?.attention).toBe(45);
      expect(thresholds?.warning).toBe(60);
      expect(thresholds?.alert).toBe(90);
    });

    it('不存在的类型应返回 undefined', () => {
      const thresholds = manager.getThresholds('不存在');
      expect(thresholds).toBeUndefined();
    });
  });

  describe('getTotalStandardDuration', () => {
    const manager = new BaselineManager();

    it('应计算 X光 总标准时长', () => {
      // 30 + 15 + 10 + 20 + 10 + 5 = 90
      expect(manager.getTotalStandardDuration(CheckType.XRay)).toBe(90);
    });

    it('应计算 CT 总标准时长', () => {
      // 60 + 20 + 15 + 30 + 15 + 10 = 150
      expect(manager.getTotalStandardDuration(CheckType.CT)).toBe(150);
    });

    it('应计算 MRI 总标准时长', () => {
      // 120 + 30 + 30 + 45 + 20 + 10 = 255
      expect(manager.getTotalStandardDuration(CheckType.MRI)).toBe(255);
    });

    it('应计算 B超 总标准时长', () => {
      // 30 + 10 + 15 + 15 + 10 + 5 = 85
      expect(manager.getTotalStandardDuration(CheckType.Ultrasound)).toBe(85);
    });

    it('不存在的类型应返回 0', () => {
      expect(manager.getTotalStandardDuration('不存在')).toBe(0);
    });
  });

  describe('resetToDefault', () => {
    it('应重置为默认配置', () => {
      const manager = new BaselineManager();

      // 添加自定义配置
      manager.setBaseline({
        checkType: 'Custom',
        stageDurations: {
          appointment: 999,
          checkIn: 999,
          examination: 999,
          reportWriting: 999,
          review: 999,
          signOff: 999
        },
        thresholds: {
          normal: 999,
          attention: 999,
          warning: 999,
          alert: 999
        }
      });

      expect(manager.getRegisteredTypes().length).toBe(5);

      // 重置
      manager.resetToDefault();

      expect(manager.getRegisteredTypes().length).toBe(4);
      expect(manager.getBaseline('Custom')).toBeUndefined();
      expect(manager.getBaseline(CheckType.XRay)).toBeDefined();
    });
  });

  describe('loadFromFile', () => {
    it('不存在的文件应返回错误', () => {
      const manager = new BaselineManager();
      const result = manager.loadFromFile('/path/to/nonexistent/file.json');
      expect(result.success).toBe(false);
      expect(result.errors).toBeDefined();
      expect(result.errors!.length).toBeGreaterThan(0);
    });

    it('无效的 JSON 应返回错误', () => {
      const manager = new BaselineManager();
      const result = manager.loadFromFile('not-a-json-file.txt');
      expect(result.success).toBe(false);
    });
  });

  describe('默认基线配置值验证', () => {
    it('X光 配置值应正确', () => {
      const baseline = DEFAULT_BASELINES.find(b => b.checkType === CheckType.XRay);
      expect(baseline).toBeDefined();
      expect(baseline!.stageDurations.appointment).toBe(30);
      expect(baseline!.stageDurations.examination).toBe(10);
      expect(baseline!.thresholds.normal).toBe(30);
      expect(baseline!.thresholds.alert).toBe(90);
    });

    it('CT 配置值应正确', () => {
      const baseline = DEFAULT_BASELINES.find(b => b.checkType === CheckType.CT);
      expect(baseline).toBeDefined();
      expect(baseline!.stageDurations.appointment).toBe(60);
      expect(baseline!.stageDurations.examination).toBe(15);
      expect(baseline!.thresholds.normal).toBe(60);
      expect(baseline!.thresholds.alert).toBe(180);
    });

    it('MRI 配置值应正确', () => {
      const baseline = DEFAULT_BASELINES.find(b => b.checkType === CheckType.MRI);
      expect(baseline).toBeDefined();
      expect(baseline!.stageDurations.appointment).toBe(120);
      expect(baseline!.stageDurations.examination).toBe(30);
      expect(baseline!.thresholds.normal).toBe(120);
      expect(baseline!.thresholds.alert).toBe(360);
    });

    it('B超 配置值应正确', () => {
      const baseline = DEFAULT_BASELINES.find(b => b.checkType === CheckType.Ultrasound);
      expect(baseline).toBeDefined();
      expect(baseline!.stageDurations.appointment).toBe(30);
      expect(baseline!.stageDurations.examination).toBe(15);
      expect(baseline!.thresholds.normal).toBe(30);
      expect(baseline!.thresholds.alert).toBe(90);
    });

    it('阈值递增关系应正确', () => {
      for (const baseline of DEFAULT_BASELINES) {
        expect(baseline.thresholds.normal).toBeLessThan(baseline.thresholds.attention);
        expect(baseline.thresholds.attention).toBeLessThan(baseline.thresholds.warning);
        expect(baseline.thresholds.warning).toBeLessThan(baseline.thresholds.alert);
      }
    });
  });
});
