# 命令参考

## 主命令

```bash
npm run cli -- [command] [options]
```

或直接使用编译后的 CLI：

```bash
npx radiology-pressure [command] [options]
```

## pressure - 气压计算

计算检查数据的气压指数，显示统计摘要。

```bash
npm run cli -- pressure -i <path> [options]
```

**必选参数**：
- `-i, --input <path>`：输入数据文件路径 (CSV/Excel/JSON)

**可选参数**：
- `-o, --output <dir>`：输出目录路径（默认：`./output`）
- `-b, --baseline <path>`：基线配置文件路径 (JSON)
- `-t, --type <type>`：检查类型 (`X光/CT/MRI/B超`)，默认自动检测
- `--html`：生成 HTML 仪表盘
- `--csv`：导出 CSV 风险清单
- `--threshold <level>`：气压阈值过滤 (`normal/attention/warning/alert`)，默认 `attention`
- `--current-time <iso>`：指定当前时间 (ISO 格式)

**示例**：

```bash
# 基本气压计算
npm run cli -- pressure -i data/sample-data.csv

# 指定基线配置
npm run cli -- pressure -i data/sample-data.csv -b data/default-baseline.json

# 生成 HTML 报告
npm run cli -- pressure -i data/sample-data.csv --html

# 回溯历史数据
npm run cli -- pressure -i data/sample-data.csv --current-time "2026-04-10T14:30:00Z"

# 指定检查类型
npm run cli -- pressure -i data/sample-data.csv -t CT
```

## baseline - 基线管理

管理检查类型基线配置。

```bash
npm run cli -- baseline [options]
```

**可选参数**：
- `-l, --list`：列出所有基线配置
- `-s, --show <type>`：显示指定类型的基线配置
- `-a, --add <type>`：添加新的基线配置（JSON 字符串或文件路径）
- `-u, --update <type>`：更新指定类型的基线配置
- `-r, --remove <type>`：移除指定类型的基线配置
- `-o, --output <path>`：导出基线配置到文件
- `-i, --import <path>`：从文件导入基线配置

**示例**：

```bash
# 列出所有基线配置
npm run cli -- baseline --list

# 查看指定类型配置
npm run cli -- baseline --show CT

# 添加新基线（JSON 字符串）
npm run cli -- baseline --add '{"checkType":"DR","stageDurations":{...},"thresholds":{...}}'

# 添加新基线（文件路径）
npm run cli -- baseline --add data/new-baseline.json

# 更新基线配置
npm run cli -- baseline --update CT -o data/updated-baseline.json

# 移除基线配置
npm run cli -- baseline --remove DR

# 导出配置到文件
npm run cli -- baseline --list -o data/exported-baseline.json

# 从文件导入配置
npm run cli -- baseline --import data/baseline-config.json -o data/merged-baseline.json
```

## report - 报告生成

生成 HTML 气压仪表盘或 CSV 风险清单。

```bash
npm run cli -- report [options]
```

**必选参数**：
- `-i, --input <path>`：输入数据文件路径

**可选参数**：
- `-o, --output <path>`：输出文件路径
- `-b, --baseline <path>`：基线配置文件路径
- `--html`：生成 HTML 气压仪表盘
- `--csv`：导出 CSV 风险清单
- `--threshold <level>`：气压阈值过滤（`normal/attention/warning/alert`），默认 `attention`
- `--current-time <iso>`：指定当前时间
- `--open`：生成后自动打开浏览器预览（仅 HTML）

**示例**：

```bash
# 生成 HTML 仪表盘
npm run cli -- report --html -i data/sample-data.csv --open

# 生成 CSV 风险清单
npm run cli -- report --csv -i data/sample-data.csv -o ./output/risks.csv

# 同时生成两种报告
npm run cli -- report --html --csv -i data/sample-data.csv -b data/default-baseline.json

# 只显示告警级别
npm run cli -- report --csv -i data/sample-data.csv --threshold alert
```

## 无参数运行

直接运行 `npm run cli --` 不带参数会显示交互式菜单，引导用户选择操作。

```bash
npm run cli --
```

## 快捷脚本

除了 `npm run cli --` 外，package.json 还提供了一些快捷脚本：

```bash
npm run build     # 编译 TypeScript
npm run start     # 运行编译后的代码
npm run dev       # 使用 ts-node 开发模式运行
npm run test      # 运行单元测试
npm run cli       # 等同于 npm run cli --
```