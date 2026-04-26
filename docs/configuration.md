# 配置说明

## 基线配置文件

基线配置定义了每种检查类型在各环节的标准周转时间，是气压指数计算的基准。

### 文件位置

默认基线配置：`data/default-baseline.json`

### 配置结构

```json
{
  "checkType": "X光",
  "stageDurations": {
    "appointment": 30,
    "checkIn": 10,
    "examination": 15,
    "reportWriting": 45,
    "review": 20,
    "signOff": 10
  },
  "thresholds": {
    "normal": 40,
    "attention": 60,
    "warning": 80,
    "alert": 100
  }
}
```

### 字段说明

| 字段 | 类型 | 说明 |
|------|------|------|
| checkType | string | 检查类型名称（如：X光、CT、MRI、B超） |
| stageDurations | object | 各环节标准周转时间（分钟） |
| thresholds | object | 气压阈值配置 |

### 环节定义

| 环节 | 字段名 | 说明 |
|------|--------|------|
| 预约→报到 | appointment | 从预约时间到患者报到的时间 |
| 报到→检查 | checkIn | 从报到到开始检查的时间 |
| 检查时长 | examination | 检查操作本身的时间 |
| 撰报告 | reportWriting | 从检查完成到报告完成的时间 |
| 审核 | review | 从报告完成到审核通过的时间 |
| 回签 | signOff | 从审核到最终回签的时间 |

### 阈值配置

| 阈值 | 默认值 | 说明 |
|------|--------|------|
| normal | 40 | 正常气压上限（0-40 为正常） |
| attention | 60 | 关注气压上限（41-60 为关注） |
| warning | 80 | 警告气压上限（61-80 为警告） |
| alert | 100 | 告警气压上限（81-100 为告警） |

### 默认检查类型配置

系统内置以下检查类型的默认配置：

#### X光

```json
{
  "checkType": "X光",
  "stageDurations": {
    "appointment": 30,
    "checkIn": 10,
    "examination": 15,
    "reportWriting": 45,
    "review": 20,
    "signOff": 10
  },
  "thresholds": {
    "normal": 40,
    "attention": 60,
    "warning": 80,
    "alert": 100
  }
}
```

#### CT

```json
{
  "checkType": "CT",
  "stageDurations": {
    "appointment": 60,
    "checkIn": 15,
    "examination": 30,
    "reportWriting": 90,
    "review": 30,
    "signOff": 15
  },
  "thresholds": {
    "normal": 40,
    "attention": 60,
    "warning": 80,
    "alert": 100
  }
}
```

#### MRI

```json
{
  "checkType": "MRI",
  "stageDurations": {
    "appointment": 120,
    "checkIn": 20,
    "examination": 60,
    "reportWriting": 120,
    "review": 45,
    "signOff": 20
  },
  "thresholds": {
    "normal": 40,
    "attention": 60,
    "warning": 80,
    "alert": 100
  }
}
```

#### B超

```json
{
  "checkType": "B超",
  "stageDurations": {
    "appointment": 30,
    "checkIn": 10,
    "examination": 20,
    "reportWriting": 30,
    "review": 15,
    "signOff": 10
  },
  "thresholds": {
    "normal": 40,
    "attention": 60,
    "warning": 80,
    "alert": 100
  }
}
```

### 自定义配置

#### 添加新检查类型

```bash
npm run cli -- baseline --add data/new-type-baseline.json
```

配置文件内容：

```json
{
  "checkType": "乳腺钼靶",
  "stageDurations": {
    "appointment": 45,
    "checkIn": 15,
    "examination": 25,
    "reportWriting": 60,
    "review": 30,
    "signOff": 15
  },
  "thresholds": {
    "normal": 40,
    "attention": 60,
    "warning": 80,
    "alert": 100
  }
}
```

#### 更新现有配置

```bash
npm run cli -- baseline --update X光 -o data/updated-baseline.json
```

#### 导入批量配置

可以一次导入包含多个检查类型配置的 JSON 文件：

```json
[
  {
    "checkType": "X光",
    "stageDurations": { ... },
    "thresholds": { ... }
  },
  {
    "checkType": "CT",
    "stageDurations": { ... },
    "thresholds": { ... }
  }
]
```

```bash
npm run cli -- baseline --import data/batch-baseline.json -o data/merged.json
```

### 基线计算原理

气压指数计算公式：

```
单环节气压 = (当前已耗时 - 标准时长) / 标准差 * 比例因子

综合气压 = Σ(单环节气压 × 权重) × 距离因子
```

- **权重**：根据环节重要性设定（撰报告权重最高）
- **距离因子**：距离超时剩余时间越少，因子越大

具体算法实现见 `src/engine/pressure-calculator.ts`。