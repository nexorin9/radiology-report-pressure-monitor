# 影像报告周转气压预警系统

对影像检查（X光/CT/MRI/B超等）从检查完成到报告回签的周转链路建立状态机，对每个环节的当前耗时计算「气压指数」（相对于历史基线的偏离程度），在报告即将超时前生成气压预警。

## 功能特性

- **状态机引擎**：支持预约→检查→撰报告→审核→回签全链路状态追踪
- **气压指数计算**：基于 SPC 控制图原理，计算相对于历史基线的偏离程度
- **多格式数据支持**：CSV、Excel、JSON 格式的检查数据导入
- **HTML 气压仪表盘**：ECharts 可视化图表，展示检查列表气压排名、各类型气压分布
- **CSV 超时风险清单**：导出超标记录便于追踪处理
- **CLI 交互工具**：完整的命令行操作界面

## 技术栈

- TypeScript + Node.js
- ECharts（可视化）
- ExcelJS（Excel 处理）
- CSV-Parse（CSV 处理）

## 安装

```bash
npm install
```

## 使用

### CLI 工具

```bash
# 查看帮助
npm run cli -- --help

# 加载数据并计算气压
npm run cli -- --data ./data/sample-data.csv --baseline ./data/default-baseline.json

# 生成 HTML 报告
npm run cli -- --report html --output ./output

# 生成 CSV 风险清单
npm run cli -- --report csv --output ./output
```

### 气压指数说明

气压指数范围 0-100，数值越高表示超时风险越大：

- 0-40：正常
- 41-60：关注
- 61-80：警告
- 81-100：告警

## 配置

检查类型基线配置位于 `data/default-baseline.json`，可自定义各环节标准周转时间。

### 基线配置说明

```json
{
  "X光": {
    "环节": {
      "预约到检查": { "均值": 30, "标准差": 10 },
      "检查到报告完成": { "均值": 45, "标准差": 15 },
      "报告审核": { "均值": 20, "标准差": 8 }
    },
    "超时阈值": 60
  }
}
```

## 输出说明

### HTML 气压仪表盘

生成包含以下内容的可视化报告：

- **气压排名柱状图**：展示各检查记录的当前气压指数，按气压从高到低排序
- **气压分布饼图**：展示各检查类型的气压分布情况（正常/关注/警告/告警）
- **气压仪表盘**：综合气压指数的可视化仪表
- **超时风险清单表格**：列出所有超过阈值的检查记录，包含检查ID、检查类型、当前环节、气压指数、风险等级

```bash
# 生成 HTML 报告
npm run cli -- --report html --data ./data/sample-data.csv --baseline ./data/default-baseline.json --output ./output
```

### CSV 超时风险清单

导出超过阈值的检查记录为 CSV 文件，便于导入Excel或与其他系统对接：

- 表头：检查ID, 检查类型, 当前环节, 气压指数, 风险等级, 超时时间(分钟), 状态
- 支持自定义输出路径

```bash
# 生成 CSV 风险清单
npm run cli -- --report csv --data ./data/sample-data.csv --baseline ./data/default-baseline.json --output ./output
```

---

## 支持作者

如果您觉得这个项目对您有帮助，欢迎打赏支持！
Wechat:gdgdmp
![Buy Me a Coffee](buymeacoffee.png)

**Buy me a coffee (crypto)**

| 币种 | 地址 |
|------|------|
| BTC | `bc1qc0f5tv577z7yt59tw8sqaq3tey98xehy32frzd` |
| ETH / USDT | `0x3b7b6c47491e4778157f0756102f134d05070704` |
| SOL | `6Xuk373zc6x6XWcAAuqvbWW92zabJdCmN3CSwpsVM6sd` |
