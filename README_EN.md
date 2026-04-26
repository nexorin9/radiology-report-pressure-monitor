# Radiology Report Turnaround Pressure Warning System

A state machine for tracking the turnaround chain of radiology examinations (X-ray/CT/MRI/Ultrasound, etc.) from exam completion to report countersignature. Calculates a "Pressure Index" (deviation from historical baseline) for each stage, and generates pressure warnings before reports are about to exceed their time limits.

## Features

- **State Machine Engine**: Full-chain status tracking from appointment → examination → report drafting → review → countersignature
- **Pressure Index Calculation**: Based on SPC (Statistical Process Control) control chart principles, calculating deviation from historical baseline
- **Multi-format Data Support**: Import examination data in CSV, Excel, and JSON formats
- **HTML Pressure Dashboard**: ECharts visualizations showing pressure rankings and pressure distribution by examination type
- **CSV Overdue Risk List**: Export over-limit records for tracking and handling
- **CLI Interactive Tool**: Complete command-line operation interface

## Tech Stack

- TypeScript + Node.js
- ECharts (visualization)
- ExcelJS (Excel processing)
- CSV-Parse (CSV processing)

## Installation

```bash
npm install
```

## Usage

### CLI Tool

```bash
# View help
npm run cli -- --help

# Load data and calculate pressure
npm run cli -- --data ./data/sample-data.csv --baseline ./data/default-baseline.json

# Generate HTML report
npm run cli -- --report html --output ./output

# Generate CSV risk list
npm run cli -- --report csv --output ./output
```

### Pressure Index Guide

The pressure index ranges from 0-100, with higher values indicating greater overdue risk:

- 0-40: Normal
- 41-60: Attention
- 61-80: Warning
- 81-100: Alert

## Configuration

Examination type baseline configuration is located in `data/default-baseline.json`. You can customize standard turnaround times for each stage.

### Baseline Configuration Guide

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

## Output Guide

### HTML Pressure Dashboard

Generates a visual report containing:

- **Pressure Ranking Bar Chart**: Shows the current pressure index of each examination record, sorted from highest to lowest pressure
- **Pressure Distribution Pie Chart**: Shows pressure distribution by examination type (Normal/Attention/Warning/Alert)
- **Pressure Gauge**: Comprehensive pressure index visualization gauge
- **Overdue Risk List Table**: Lists all examination records that exceed the threshold, including: Examination ID, Examination Type, Current Stage, Pressure Index, Risk Level

```bash
# Generate HTML report
npm run cli -- --report html --data ./data/sample-data.csv --baseline ./data/default-baseline.json --output ./output
```

### CSV Overdue Risk List

Exports examination records that exceed the threshold as a CSV file for easy import into Excel or integration with other systems:

- Headers: Examination ID, Examination Type, Current Stage, Pressure Index, Risk Level, Overdue Time (minutes), Status
- Customizable output path supported

```bash
# Generate CSV risk list
npm run cli -- --report csv --data ./data/sample-data.csv --baseline ./data/default-baseline.json --output ./output
```

---

## Support the Author

If you find this project helpful, feel free to buy me a coffee! ☕

![Buy Me a Coffee](buymeacoffee.png)

**Buy me a coffee (crypto)**

| Chain | Address |
|-------|---------|
| BTC | `bc1qc0f5tv577z7yt59tw8sqaq3tey98xehy32frzd` |
| ETH / USDT | `0x3b7b6c47491e4778157f0756102f134d05070704` |
| SOL | `6Xuk373zc6x6XWcAAuqvbWW92zabJdCmN3CSwpsVM6sd` |
