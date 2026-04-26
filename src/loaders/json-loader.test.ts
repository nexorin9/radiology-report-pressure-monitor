/**
 * JSON 数据加载器单元测试
 */

import { JsonLoader, loadJsonData } from './json-loader';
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

describe('JsonLoader', () => {
  describe('parseContent', () => {
    it('应该正确解析 records 数组格式', () => {
      const json = `{
        "records": [
          {
            "id": "CHECK001",
            "checkType": "X光",
            "appointmentTime": "2024-01-01 08:00",
            "checkInTime": "2024-01-01 08:30",
            "status": "待检查"
          },
          {
            "id": "CHECK002",
            "checkType": "CT",
            "appointmentTime": "2024-01-01 09:00",
            "checkInTime": "2024-01-01 09:15",
            "status": "检查中"
          }
        ]
      }`;

      const loader = new JsonLoader();
      const result = loader.parseContent(json);

      expect(result.success).toBe(true);
      expect(result.loadedCount).toBe(2);
      expect(result.data[0].id).toBe('CHECK001');
      expect(result.data[0].checkType).toBe(CheckType.XRay);
      expect(result.data[1].id).toBe('CHECK002');
      expect(result.data[1].checkType).toBe(CheckType.CT);
    });

    it('应该正确解析 data 数组格式', () => {
      const json = `{
        "data": [
          {
            "id": "CHECK001",
            "checkType": "X光",
            "status": "待检查"
          }
        ]
      }`;

      const loader = new JsonLoader();
      const result = loader.parseContent(json);

      expect(result.success).toBe(true);
      expect(result.loadedCount).toBe(1);
      expect(result.data[0].id).toBe('CHECK001');
    });

    it('应该正确解析 checks 数组格式', () => {
      const json = `{
        "checks": [
          {
            "id": "CHECK001",
            "checkType": "MRI",
            "status": "撰报告中"
          }
        ]
      }`;

      const loader = new JsonLoader();
      const result = loader.parseContent(json);

      expect(result.success).toBe(true);
      expect(result.loadedCount).toBe(1);
    });

    it('应该正确解析 items 数组格式', () => {
      const json = `{
        "items": [
          {
            "id": "CHECK001",
            "checkType": "B超",
            "status": "审核中"
          }
        ]
      }`;

      const loader = new JsonLoader();
      const result = loader.parseContent(json);

      expect(result.success).toBe(true);
      expect(result.loadedCount).toBe(1);
    });

    it('应该正确解析纯数组格式', () => {
      const json = `[
        {
          "id": "CHECK001",
          "checkType": "X光",
          "status": "待检查"
        },
        {
          "id": "CHECK002",
          "checkType": "CT",
          "status": "检查中"
        }
      ]`;

      const loader = new JsonLoader();
      const result = loader.parseContent(json);

      expect(result.success).toBe(true);
      expect(result.loadedCount).toBe(2);
    });

    it('应该正确解析时间字段', () => {
      const json = `{
        "records": [
          {
            "id": "CHECK001",
            "checkType": "X光",
            "appointmentTime": "2024-01-01 08:00",
            "checkInTime": "2024-01-01 08:30",
            "examinationStartTime": "2024-01-01 08:35",
            "examinationEndTime": "2024-01-01 08:50",
            "reportWriteStartTime": "2024-01-01 08:55",
            "reportSubmitTime": "2024-01-01 09:30",
            "reviewStartTime": "2024-01-01 09:35",
            "signOffTime": "2024-01-01 09:40",
            "status": "已完成"
          }
        ]
      }`;

      const loader = new JsonLoader();
      const result = loader.parseContent(json);

      expect(result.success).toBe(true);
      expect(result.data[0].appointmentTime).toBeInstanceOf(Date);
      expect(result.data[0].signOffTime).toBeInstanceOf(Date);
    });

    it('应该正确解析状态字段', () => {
      const json = `{
        "records": [
          {"id": "CHECK001", "checkType": "X光", "status": "待检查"},
          {"id": "CHECK002", "checkType": "CT", "status": "检查中"},
          {"id": "CHECK003", "checkType": "MRI", "status": "撰报告中"},
          {"id": "CHECK004", "checkType": "B超", "status": "审核中"},
          {"id": "CHECK005", "checkType": "X光", "status": "已回签"}
        ]
      }`;

      const loader = new JsonLoader();
      const result = loader.parseContent(json);

      expect(result.success).toBe(true);
      expect(result.data[0].status).toBe(CheckStatus.Pending);
      expect(result.data[1].status).toBe(CheckStatus.Examining);
      expect(result.data[2].status).toBe(CheckStatus.Reporting);
      expect(result.data[3].status).toBe(CheckStatus.Reviewing);
      expect(result.data[4].status).toBe(CheckStatus.Signed);
    });

    it('应该正确解析检查类型', () => {
      const json = `{
        "records": [
          {"id": "CHECK001", "checkType": "X光"},
          {"id": "CHECK002", "checkType": "CT"},
          {"id": "CHECK003", "checkType": "MRI"},
          {"id": "CHECK004", "checkType": "B超"}
        ]
      }`;

      const loader = new JsonLoader();
      const result = loader.parseContent(json);

      expect(result.success).toBe(true);
      expect(result.data[0].checkType).toBe(CheckType.XRay);
      expect(result.data[1].checkType).toBe(CheckType.CT);
      expect(result.data[2].checkType).toBe(CheckType.MRI);
      expect(result.data[3].checkType).toBe(CheckType.Ultrasound);
    });

    it('应该支持中文字段名', () => {
      const json = `{
        "records": [
          {
            "检查ID": "CHECK001",
            "检查类型": "X光",
            "预约时间": "2024-01-01 08:00",
            "状态": "待检查"
          }
        ]
      }`;

      const loader = new JsonLoader();
      const result = loader.parseContent(json);

      expect(result.success).toBe(true);
      expect(result.data[0].id).toBe('CHECK001');
      expect(result.data[0].checkType).toBe(CheckType.XRay);
    });

    it('应该支持英文字段名变体', () => {
      const json = `{
        "records": [
          {
            "id": "CHECK001",
            "checktype": "X光",
            "appointmenttime": "2024-01-01 08:00",
            "status": "待检查"
          }
        ]
      }`;

      const loader = new JsonLoader();
      const result = loader.parseContent(json);

      expect(result.success).toBe(true);
      expect(result.data[0].id).toBe('CHECK001');
    });

    it('应该收集未知字段到 ext', () => {
      const json = `{
        "records": [
          {
            "id": "CHECK001",
            "checkType": "X光",
            "patientName": "张三",
            "department": "放射科",
            "status": "待检查"
          }
        ]
      }`;

      const loader = new JsonLoader();
      const result = loader.parseContent(json);

      expect(result.success).toBe(true);
      expect(result.data[0].ext).toBeDefined();
      expect(result.data[0].ext!.patientName).toBe('张三');
      expect(result.data[0].ext!.department).toBe('放射科');
    });

    it('应该在缺少 id 字段时返回错误', () => {
      const json = `{
        "records": [
          {
            "checkType": "X光",
            "status": "待检查"
          }
        ]
      }`;

      const loader = new JsonLoader();
      const result = loader.parseContent(json);

      expect(result.errors).toBeDefined();
      expect(result.errors!.length).toBeGreaterThan(0);
    });

    it('应该处理无效 JSON', () => {
      const json = `{ invalid json }`;

      const loader = new JsonLoader();
      const result = loader.parseContent(json);

      expect(result.success).toBe(false);
      expect(result.errors).toBeDefined();
    });

    it('应该处理日期格式变体', () => {
      const json = `{
        "records": [
          {"id": "CHECK001", "checkType": "X光", "appointmentTime": "2024/01/01 08:00"},
          {"id": "CHECK002", "checkType": "CT", "appointmentTime": "2024-01-01"}
        ]
      }`;

      const loader = new JsonLoader();
      const result = loader.parseContent(json);

      expect(result.success).toBe(true);
      expect(result.data[0].appointmentTime).toBeInstanceOf(Date);
    });

    it('应该处理空数组', () => {
      const json = `{"records": []}`;

      const loader = new JsonLoader();
      const result = loader.parseContent(json);

      expect(result.success).toBe(true);
      expect(result.loadedCount).toBe(0);
    });

    it('应该处理缺少可选字段的情况', () => {
      const json = `{
        "records": [
          {
            "id": "CHECK001",
            "checkType": "X光"
          }
        ]
      }`;

      const loader = new JsonLoader();
      const result = loader.parseContent(json);

      expect(result.success).toBe(true);
      expect(result.data[0].appointmentTime).toBeUndefined();
      expect(result.data[0].status).toBe(CheckStatus.Pending);
    });

    it('应该解析 Date 对象', () => {
      const json = `{
        "records": [
          {
            "id": "CHECK001",
            "checkType": "X光",
            "appointmentTime": {"type": "Date", "value": "2024-01-01T08:00:00"},
            "status": "待检查"
          }
        ]
      }`;

      const loader = new JsonLoader();
      const result = loader.parseContent(json);

      // Date 对象会被转换为字符串处理
      expect(result.success).toBe(true);
    });
  });

  describe('loadFromFile', () => {
    it('应该从文件加载数据', async () => {
      const testFile = path.join(TEST_DATA_DIR, 'test.json');
      const json = `{
        "records": [
          {
            "id": "CHECK001",
            "checkType": "X光",
            "appointmentTime": "2024-01-01 08:00",
            "status": "待检查"
          }
        ]
      }`;

      fs.writeFileSync(testFile, json, 'utf8');

      const result = await loadJsonData(testFile);

      expect(result.success).toBe(true);
      expect(result.loadedCount).toBe(1);
      expect(result.data[0].id).toBe('CHECK001');

      // 清理
      fs.unlinkSync(testFile);
    });

    it('应该处理不存在的文件', async () => {
      const result = await loadJsonData('/non/existent/file.json');

      expect(result.success).toBe(false);
      expect(result.errors).toBeDefined();
    });
  });

  describe('边界情况', () => {
    it('应该处理单对象而非数组', () => {
      const json = `{
        "id": "CHECK001",
        "checkType": "X光",
        "status": "待检查"
      }`;

      const loader = new JsonLoader();
      const result = loader.parseContent(json);

      expect(result.success).toBe(true);
      expect(result.loadedCount).toBe(1);
      expect(result.data[0].id).toBe('CHECK001');
    });

    it('应该处理空 JSON 对象', () => {
      const json = `{}`;

      const loader = new JsonLoader();
      const result = loader.parseContent(json);

      // 空 JSON 对象会被当作单条记录解析，但缺少必填字段会报错
      expect(result.success).toBe(false);
      expect(result.errors).toBeDefined();
      expect(result.loadedCount).toBe(0);
    });
  });
});