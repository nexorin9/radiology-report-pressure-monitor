# 输出说明

## 输出类型

系统支持两种输出格式：**HTML 气压仪表盘**和 **CSV 超时风险清单**。

## HTML 气压仪表盘

### 生成命令

```bash
npm run cli -- report --html -i data/sample-data.csv --open
```

### 输出内容

生成的 HTML 文件包含以下模块：

#### 1. 统计概览卡片

显示当前数据的整体气压分布：

- **总检查数**：当前数据集的记录总数
- **正常数**：气压指数在 0-40 范围的记录数
- **关注数**：气压指数在 41-60 范围的记录数
- **警告数**：气压指数在 61-80 范围的记录数
- **告警数**：气压指数在 81-100 范围的记录数

#### 2. 气压排名柱状图

使用 ECharts 渲染，展示各检查记录的当前气压指数，按气压从高到低排序。

- X 轴：检查记录（显示检查ID）
- Y 轴：气压指数（0-100）
- 颜色：绿色（正常）→ 黄色（关注）→ 橙色（警告）→ 红色（告警）

#### 3. 气压分布饼图

展示各检查类型的气压分布情况。

- 按检查类型分组显示
- 每个检查类型显示四种气压级别的占比

#### 4. 气压仪表盘

综合气压指数的可视化仪表盘：

- 指针指向当前综合气压值
- 绿色区域：正常
- 黄色区域：关注
- 橙色区域：警告
- 红色区域：告警

#### 5. 超时风险清单表格

列出所有超过阈值的检查记录：

| 字段 | 说明 |
|------|------|
| 检查ID | 记录唯一标识 |
| 检查类型 | X光/CT/MRI/B超 |
| 当前环节 | 状态机判断的当前所处环节 |
| 气压指数 | 综合气压值（0-100） |
| 风险等级 | 正常/关注/警告/告警 |
| 超时时间 | 超出标准时长的分钟数 |
| 状态 | 当前报告状态 |

### 气压仪表盘预览

打开 HTML 文件后，页面顶部显示六个统计卡片，中间为 ECharts 可视化图表，底部为风险记录数据表格。

### 浏览器自动打开

使用 `--open` 参数会在生成 HTML 后自动在默认浏览器中打开：

```bash
npm run cli -- report --html -i data/sample-data.csv --open
```

## CSV 超时风险清单

### 生成命令

```bash
npm run cli -- report --csv -i data/sample-data.csv -o ./output/risks.csv
```

### CSV 格式

生成的 CSV 文件采用 UTF-8 编码，表头及字段说明：

#### 表头

```csv
检查ID,检查类型,当前环节,气压指数,风险等级,超时时间(分钟),状态
```

#### 字段说明

| 字段 | 说明 | 示例 |
|------|------|------|
| 检查ID | 检查记录唯一标识 | C001 |
| 检查类型 | 检查类别 | X光 |
| 当前环节 | 当前所处周转环节 | reportWriting |
| 气压指数 | 综合气压值（0-100） | 72.5 |
| 风险等级 | 气压分级 | warning |
| 超时时间(分钟) | 超出标准时长的分钟数 | 25 |
| 状态 | 当前报告状态 | Reporting |

#### 环节名称映射

| 内部名称 | 显示名称 |
|----------|----------|
| appointment | 预约 |
| checkIn | 报到 |
| examination | 检查 |
| reportWriting | 撰报告 |
| review | 审核 |
| signOff | 回签 |

#### 气压级别映射

| 级别 | 说明 |
|------|------|
| normal | 正常 |
| attention | 关注 |
| warning | 警告 |
| alert | 告警 |

### 阈值过滤

使用 `--threshold` 参数可以只导出特定级别以上的风险记录：

```bash
# 只导出告警级别（81-100）
npm run cli -- report --csv -i data/sample-data.csv --threshold alert

# 只导出警告及以上（61-100）
npm run cli -- report --csv -i data/sample-data.csv --threshold warning

# 导出关注及以上（41-100，默认）
npm run cli -- report --csv -i data/sample-data.csv --threshold attention
```

### 输出位置

- **指定路径**：`--output` 参数指定完整路径或目录
  ```bash
  # 指定文件路径
  npm run cli -- report --csv -i data/sample-data.csv -o ./output/risks.csv

  # 指定目录（自动生成文件名）
  npm run cli -- report --csv -i data/sample-data.csv -o ./output/
  # 输出：./output/risk-list-{timestamp}.csv
  ```

- **默认位置**：未指定时输出到 `./output/` 目录，文件名格式为 `risk-list-{timestamp}.csv`

## 输出文件管理

### 清理旧输出

系统不会自动清理旧输出文件，建议定期清理 `./output/` 目录：

```bash
rm -rf output/*
```

### 文件名时间戳

HTML 和 CSV 文件名包含生成时的 Unix 时间戳（毫秒），确保每次生成的文件名唯一：

- `pressure-dashboard-1713351234567.html`
- `risk-list-1713351234567.csv`

### 气压指数解读

| 范围 | 级别 | 含义 | 建议 |
|------|------|------|------|
| 0-40 | 正常 | 周转正常，无超时风险 | 无需干预 |
| 41-60 | 关注 | 略有延迟，需适当关注 | 保持观察 |
| 61-80 | 警告 | 存在延迟，需要处理 | 建议跟进 |
| 81-100 | 告警 | 严重超时，紧急处理 | 立即跟进 |