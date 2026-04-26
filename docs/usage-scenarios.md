# 使用场景

影像报告周转气压预警系统主要用于医院影像科室对检查报告周转效率进行监控和预警。

## 典型使用场景

### 场景一：日常监控

信息科或影像科室每日固定时间运行气压预警系统，生成 HTML 仪表盘查看当前各检查类型的气压分布情况，及时发现气压过高（即将超时）的检查记录。

**适用角色**：信息科工程师、影像科室主任、护士长

**使用命令**：
```bash
npm run cli -- report --html -i data/sample-data.csv -b data/default-baseline.json --open
```

### 场景二：超时风险追踪

当某检查记录气压达到"警告"或"告警"级别时，导出 CSV 风险清单，分配给相关医师处理，并将处理结果记录在案。

**适用角色**：医疗质量管理员、科室质控员

**使用命令**：
```bash
npm run cli -- report --csv -i data/sample-data.csv -b data/default-baseline.json -o ./output/risk-list.csv --threshold warning
```

### 场景三：自定义基线配置

根据本院实际数据统计各检查类型的标准周转时间，调整基线配置使气压预警更贴合本院实际业务流程。

**适用角色**：信息科工程师、流程优化专员

**使用命令**：
```bash
# 查看当前基线配置
npm run cli -- baseline --list

# 添加新检查类型基线
npm run cli -- baseline --add DR --output data/custom-baseline.json

# 导入批量基线配置
npm run cli -- baseline --import data/baseline-config.json -o data/custom-baseline.json
```

### 场景四：历史数据回溯分析

使用 `--current-time` 参数指定历史时间点，回溯分析特定时段的检查周转情况，评估是否存在系统性延迟。

**适用角色**：医务科、绩效管理办公室

**使用命令**：
```bash
npm run cli -- pressure -i data/sample-data.csv --current-time "2026-04-10T14:30:00Z"
```

### 场景五：批量数据处理

使用示例数据生成脚本批量生成测试数据，验证系统在大数据量下的性能表现，或用于培训演示。

**适用角色**：信息科工程师

**使用命令**：
```bash
# 生成 100 条测试数据
npx ts-node scripts/generate-sample-data.ts --count 100 --type CT --level mixed --format csv --output data/batch-test.csv

# 生成包含各气压级别的混合数据
npx ts-node scripts/generate-sample-data.ts --count 200 --level mixed --format json --output data/mixed-test.json
```

## 数据格式说明

系统支持三种数据格式导入：

### CSV 格式

```csv
检查ID,检查类型,预约时间,报到时间,检查时间,报告完成时间,审核时间,回签时间,状态
C001,X光,2026-04-17 08:00:00,2026-04-17 08:15:00,2026-04-17 08:30:00,2026-04-17 09:00:00,,,Reporting
```

### Excel 格式

支持 .xlsx 文件，列名与 CSV 相同。

### JSON 格式

```json
{
  "records": [
    {
      "checkId": "C001",
      "checkType": "X光",
      "appointmentTime": "2026-04-17T08:00:00",
      "checkInTime": "2026-04-17T08:15:00",
      "examinationTime": "2026-04-17T08:30:00",
      "reportCompleteTime": "2026-04-17T09:00:00",
      "status": "Reporting"
    }
  ]
}
```

## 气压指数应用建议

| 气压范围 | 风险等级 | 建议措施 |
|---------|---------|---------|
| 0-40 | 正常 | 无需干预 |
| 41-60 | 关注 | 适当关注，可安排优先处理 |
| 61-80 | 警告 | 需要处理，及时跟进 |
| 81-100 | 告警 | 紧急处理，立即跟进 |

**注意**：阈值可根据医院实际情况在基线配置中调整。