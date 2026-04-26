/**
 * HTML 气压仪表盘生成器
 * 输出包含 ECharts 图表的 HTML 文件
 */

import {
  PressureResult,
  RiskItem,
  PressureLevel,
  Stage
} from '../models/types';
import { RiskDetectionResult } from '../engine/risk-detector';
import { PressureCalculator } from '../engine/pressure-calculator';
import * as fs from 'fs';
import * as path from 'path';

export interface HtmlReporterOptions {
  /** 标题 */
  title?: string;
  /** 生成时间 */
  generatedAt?: Date;
  /** 是否包含 ECharts CDN 链接 */
  useCdn?: boolean;
}

/**
 * 仪表盘统计数据接口
 */
export interface DashboardStatistics {
  total: number;
  byCheckType: Array<{ type: string; total: number; avgPressure: number }>;
  byLevel: Record<PressureLevel, number>;
  topPressureRecords: PressureResult[];
  riskStats: {
    totalRecords: number;
    atRiskCount: number;
    attentionCount: number;
    warningCount: number;
    alertCount: number;
    overdueCount: number;
  };
  overdueItems: RiskItem[];
}

const DEFAULT_OPTIONS: HtmlReporterOptions = {
  title: '影像报告周转气压仪表盘',
  generatedAt: new Date(),
  useCdn: true
};

/**
 * 气压分级对应的颜色
 */
const LEVEL_COLORS: Record<PressureLevel, string> = {
  [PressureLevel.Normal]: '#52c41a',
  [PressureLevel.Attention]: '#faad14',
  [PressureLevel.Warning]: '#fa8c16',
  [PressureLevel.Alert]: '#f5222d'
};

/**
 * 气压分级中文名称
 */
const LEVEL_NAMES: Record<PressureLevel, string> = {
  [PressureLevel.Normal]: '正常',
  [PressureLevel.Attention]: '关注',
  [PressureLevel.Warning]: '警告',
  [PressureLevel.Alert]: '告警'
};

/**
 * 环节中文名称
 */
const STAGE_NAMES: Record<Stage, string> = {
  [Stage.Appointment]: '预约',
  [Stage.CheckIn]: '报到',
  [Stage.Examination]: '检查',
  [Stage.ReportWriting]: '撰报告',
  [Stage.Review]: '审核',
  [Stage.SignOff]: '回签'
};

/**
 * HTML 气压仪表盘生成器
 */
export class HtmlReporter {
  private options: HtmlReporterOptions;

  constructor(options: HtmlReporterOptions = {}) {
    this.options = { ...DEFAULT_OPTIONS, ...options };
  }

  /**
   * 生成 HTML 气压仪表盘
   */
  generate(
    pressureResults: PressureResult[],
    riskResult?: RiskDetectionResult,
    outputPath?: string
  ): string {
    // 计算统计数据
    const statistics = this.calculateStatistics(pressureResults, riskResult);

    // 生成 HTML
    const html = this.buildHtml(pressureResults, riskResult, statistics);

    // 如果指定了输出路径，写入文件
    if (outputPath) {
      const dir = path.dirname(outputPath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(outputPath, html, 'utf-8');
    }

    return html;
  }

  /**
   * 计算统计数据
   */
  private calculateStatistics(
    pressureResults: PressureResult[],
    riskResult?: RiskDetectionResult
  ): DashboardStatistics {
    const total = pressureResults.length;

    // 按检查类型统计
    const byCheckType = new Map<string, { total: number; avgPressure: number }>();
    for (const r of pressureResults) {
      const existing = byCheckType.get(r.checkType);
      if (existing) {
        existing.total++;
        existing.avgPressure = (existing.avgPressure * (existing.total - 1) + r.overallPressure) / existing.total;
      } else {
        byCheckType.set(r.checkType, { total: 1, avgPressure: r.overallPressure });
      }
    }

    // 按级别统计
    const byLevel: Record<PressureLevel, number> = {
      [PressureLevel.Normal]: 0,
      [PressureLevel.Attention]: 0,
      [PressureLevel.Warning]: 0,
      [PressureLevel.Alert]: 0
    };
    for (const r of pressureResults) {
      byLevel[r.overallLevel]++;
    }

    // 按环节气压最高的统计
    const topPressureRecords = [...pressureResults]
      .sort((a, b) => b.overallPressure - a.overallPressure)
      .slice(0, 10);

    // 风险统计
    const riskStats = riskResult?.statistics || {
      totalRecords: total,
      atRiskCount: 0,
      attentionCount: 0,
      warningCount: 0,
      alertCount: 0,
      overdueCount: 0
    };

    return {
      total,
      byCheckType: Array.from(byCheckType.entries()).map(([type, data]) => ({
        type,
        ...data
      })),
      byLevel,
      topPressureRecords,
      riskStats,
      overdueItems: riskResult?.riskItems.filter((item: RiskItem) => item.isOverdue) || []
    };
  }

  /**
   * 构建 HTML 内容
   */
  private buildHtml(
    pressureResults: PressureResult[],
    riskResult: RiskDetectionResult | undefined,
    statistics: DashboardStatistics
  ): string {
    const echartsCdn = this.options.useCdn
      ? 'https://cdn.jsdelivr.net/npm/echarts@5.4.3/dist/echarts.min.js'
      : '';

    const generatedAt = this.options.generatedAt?.toLocaleString('zh-CN') || new Date().toLocaleString('zh-CN');

    return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${this.options.title}</title>
  ${echartsCdn ? `<script src="${echartsCdn}"></script>` : ''}
  <style>
    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
    }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
      background: #f0f2f5;
      color: #333;
      padding: 20px;
    }
    .container {
      max-width: 1400px;
      margin: 0 auto;
    }
    .header {
      background: linear-gradient(135deg, #1890ff 0%, #096dd9 100%);
      color: white;
      padding: 24px 32px;
      border-radius: 8px;
      margin-bottom: 24px;
      box-shadow: 0 4px 12px rgba(24, 144, 255, 0.3);
    }
    .header h1 {
      font-size: 24px;
      font-weight: 600;
      margin-bottom: 8px;
    }
    .header .subtitle {
      font-size: 14px;
      opacity: 0.9;
    }
    .stats-row {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 16px;
      margin-bottom: 24px;
    }
    .stat-card {
      background: white;
      border-radius: 8px;
      padding: 20px;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06);
    }
    .stat-card .label {
      font-size: 14px;
      color: #666;
      margin-bottom: 8px;
    }
    .stat-card .value {
      font-size: 28px;
      font-weight: 600;
      color: #1890ff;
    }
    .stat-card .value.alert {
      color: #f5222d;
    }
    .stat-card .value.warning {
      color: #fa8c16;
    }
    .stat-card .value.attention {
      color: #faad14;
    }
    .stat-card .value.normal {
      color: #52c41a;
    }
    .charts-row {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(400px, 1fr));
      gap: 24px;
      margin-bottom: 24px;
    }
    .chart-card {
      background: white;
      border-radius: 8px;
      padding: 20px;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06);
    }
    .chart-card h3 {
      font-size: 16px;
      font-weight: 600;
      margin-bottom: 16px;
      color: #333;
    }
    .chart-container {
      height: 300px;
    }
    .table-card {
      background: white;
      border-radius: 8px;
      padding: 20px;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06);
      margin-bottom: 24px;
    }
    .table-card h3 {
      font-size: 16px;
      font-weight: 600;
      margin-bottom: 16px;
      color: #333;
    }
    table {
      width: 100%;
      border-collapse: collapse;
    }
    th, td {
      padding: 12px;
      text-align: left;
      border-bottom: 1px solid #f0f0f0;
    }
    th {
      background: #fafafa;
      font-weight: 600;
      color: #333;
      font-size: 14px;
    }
    td {
      font-size: 14px;
    }
    tr:hover {
      background: #fafafa;
    }
    .level-badge {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 4px;
      font-size: 12px;
      font-weight: 500;
    }
    .level-badge.normal {
      background: #f6ffed;
      color: #52c41a;
      border: 1px solid #b7eb8f;
    }
    .level-badge.attention {
      background: #fffbe6;
      color: #faad14;
      border: 1px solid #ffe58f;
    }
    .level-badge.warning {
      background: #fff7e6;
      color: #fa8c16;
      border: 1px solid #ffd591;
    }
    .level-badge.alert {
      background: #fff2f0;
      color: #f5222d;
      border: 1px solid #ffccc7;
    }
    .pressure-bar {
      width: 100px;
      height: 8px;
      background: #f0f0f0;
      border-radius: 4px;
      overflow: hidden;
      display: inline-block;
      vertical-align: middle;
      margin-right: 8px;
    }
    .pressure-bar-fill {
      height: 100%;
      border-radius: 4px;
      transition: width 0.3s ease;
    }
    .legend {
      display: flex;
      gap: 16px;
      flex-wrap: wrap;
      margin-top: 12px;
    }
    .legend-item {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 12px;
      color: #666;
    }
    .legend-dot {
      width: 10px;
      height: 10px;
      border-radius: 50%;
    }
    .no-data {
      text-align: center;
      color: #999;
      padding: 40px;
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>${this.options.title}</h1>
      <div class="subtitle">生成时间: ${generatedAt}</div>
    </div>

    <div class="stats-row">
      <div class="stat-card">
        <div class="label">检查记录总数</div>
        <div class="value">${statistics.total}</div>
      </div>
      <div class="stat-card">
        <div class="label">风险记录数</div>
        <div class="value ${statistics.riskStats.atRiskCount > 0 ? 'alert' : ''}">${statistics.riskStats.atRiskCount}</div>
      </div>
      <div class="stat-card">
        <div class="label">超时未完成</div>
        <div class="value ${statistics.riskStats.overdueCount > 0 ? 'alert' : ''}">${statistics.riskStats.overdueCount}</div>
      </div>
      <div class="stat-card">
        <div class="label">告警级别</div>
        <div class="value ${statistics.riskStats.alertCount > 0 ? 'alert' : ''}">${statistics.riskStats.alertCount}</div>
      </div>
      <div class="stat-card">
        <div class="label">警告级别</div>
        <div class="value ${statistics.riskStats.warningCount > 0 ? 'warning' : ''}">${statistics.riskStats.warningCount}</div>
      </div>
      <div class="stat-card">
        <div class="label">关注级别</div>
        <div class="value ${statistics.riskStats.attentionCount > 0 ? 'attention' : ''}">${statistics.riskStats.attentionCount}</div>
      </div>
    </div>

    <div class="charts-row">
      <div class="chart-card">
        <h3>气压指数排名 TOP 10</h3>
        <div id="pressure-ranking-chart" class="chart-container"></div>
      </div>
      <div class="chart-card">
        <h3>各检查类型气压分布</h3>
        <div id="check-type-chart" class="chart-container"></div>
      </div>
    </div>

    <div class="charts-row">
      <div class="chart-card">
        <h3>气压级别分布</h3>
        <div id="level-distribution-chart" class="chart-container"></div>
      </div>
      <div class="chart-card">
        <h3>气压仪表盘</h3>
        <div id="pressure-gauge-chart" class="chart-container"></div>
      </div>
    </div>

    <div class="table-card">
      <h3>超时风险清单 ${riskResult?.riskItems.length ? `(${riskResult.riskItems.length} 条)` : ''}</h3>
      ${statistics.overdueItems.length > 0 ? `
      <table>
        <thead>
          <tr>
            <th>检查ID</th>
            <th>检查类型</th>
            <th>当前环节</th>
            <th>已耗时(分钟)</th>
            <th>气压指数</th>
            <th>风险级别</th>
            <th>超时情况</th>
          </tr>
        </thead>
        <tbody>
          ${statistics.overdueItems.slice(0, 50).map(item => `
          <tr>
            <td>${item.checkId}</td>
            <td>${item.checkType}</td>
            <td>${STAGE_NAMES[item.currentStage] || item.currentStage}</td>
            <td>${item.elapsedMinutes}</td>
            <td>
              <div class="pressure-bar">
                <div class="pressure-bar-fill" style="width: ${item.pressure}%; background: ${LEVEL_COLORS[item.level]}"></div>
              </div>
              ${item.pressure.toFixed(1)}
            </td>
            <td><span class="level-badge ${item.level}">${LEVEL_NAMES[item.level]}</span></td>
            <td style="color: #f5222d">已超时 ${Math.abs(item.nearestThresholdMinutes || 0)} 分钟</td>
          </tr>
          `).join('')}
        </tbody>
      </table>
      ` : '<div class="no-data">暂无超时记录</div>'}
    </div>

    <div class="table-card">
      <h3>全部检查气压排名 ${pressureResults.length ? `(${pressureResults.length} 条)` : ''}</h3>
      ${pressureResults.length > 0 ? `
      <table>
        <thead>
          <tr>
            <th>排名</th>
            <th>检查ID</th>
            <th>检查类型</th>
            <th>状态</th>
            <th>已耗时(分钟)</th>
            <th>气压指数</th>
            <th>风险级别</th>
            <th>距阈值</th>
          </tr>
        </thead>
        <tbody>
          ${statistics.topPressureRecords.map((r, idx) => `
          <tr>
            <td>${idx + 1}</td>
            <td>${r.checkId}</td>
            <td>${r.checkType}</td>
            <td>${r.status}</td>
            <td>${Math.round(r.totalElapsedMinutes)}</td>
            <td>
              <div class="pressure-bar">
                <div class="pressure-bar-fill" style="width: ${r.overallPressure}%; background: ${LEVEL_COLORS[r.overallLevel]}"></div>
              </div>
              ${r.overallPressure.toFixed(1)}
            </td>
            <td><span class="level-badge ${r.overallLevel}">${LEVEL_NAMES[r.overallLevel]}</span></td>
            <td>${r.nearestThreshold !== undefined ? (r.nearestThreshold >= 0 ? `剩余 ${r.nearestThreshold} 分钟` : `超时 ${Math.abs(r.nearestThreshold)} 分钟`) : '-'}</td>
          </tr>
          `).join('')}
        </tbody>
      </table>
      ` : '<div class="no-data">暂无数据</div>'}
    </div>
  </div>

  <script>
    // 气压数据
    const pressureData = ${JSON.stringify(statistics.topPressureRecords.map(r => ({
      checkId: r.checkId,
      checkType: r.checkType,
      pressure: r.overallPressure,
      level: r.overallLevel
    })))};

    const levelDistribution = ${JSON.stringify([
      { name: '正常', value: statistics.byLevel[PressureLevel.Normal], color: LEVEL_COLORS[PressureLevel.Normal] },
      { name: '关注', value: statistics.byLevel[PressureLevel.Attention], color: LEVEL_COLORS[PressureLevel.Attention] },
      { name: '警告', value: statistics.byLevel[PressureLevel.Warning], color: LEVEL_COLORS[PressureLevel.Warning] },
      { name: '告警', value: statistics.byLevel[PressureLevel.Alert], color: LEVEL_COLORS[PressureLevel.Alert] }
    ])};

    const checkTypeData = ${JSON.stringify(statistics.byCheckType.map(ct => ({
      name: ct.type,
      value: Math.round(ct.avgPressure * 10) / 10
    })))};

    // 计算平均气压
    const avgPressure = pressureData.length > 0
      ? pressureData.reduce((sum, p) => sum + p.pressure, 0) / pressureData.length
      : 0;

    // 渲染图表
    if (typeof echarts !== 'undefined') {
      // 气压排名图表
      const rankingChart = echarts.init(document.getElementById('pressure-ranking-chart'));
      rankingChart.setOption({
        tooltip: {
          trigger: 'axis',
          axisPointer: { type: 'shadow' },
          formatter: function(params) {
            const data = params[0];
            return data.name + '<br/>气压指数: ' + data.value.toFixed(1);
          }
        },
        grid: { left: '3%', right: '4%', bottom: '3%', containLabel: true },
        xAxis: {
          type: 'category',
          data: pressureData.map(p => p.checkId),
          axisLabel: { rotate: 30, fontSize: 10 }
        },
        yAxis: {
          type: 'value',
          min: 0,
          max: 100,
          name: '气压指数'
        },
        series: [{
          type: 'bar',
          data: pressureData.map(p => ({
            value: p.pressure,
            itemStyle: {
              color: p.pressure >= 90 ? '#f5222d' :
                     p.pressure >= 75 ? '#fa8c16' :
                     p.pressure >= 50 ? '#faad14' : '#52c41a'
            }
          })),
          label: { show: true, position: 'top', formatter: '{c}' }
        }]
      });

      // 检查类型气压分布图表
      const checkTypeChart = echarts.init(document.getElementById('check-type-chart'));
      checkTypeChart.setOption({
        tooltip: {
          trigger: 'axis',
          axisPointer: { type: 'shadow' }
        },
        grid: { left: '3%', right: '4%', bottom: '3%', containLabel: true },
        xAxis: {
          type: 'category',
          data: checkTypeData.map(ct => ct.name)
        },
        yAxis: {
          type: 'value',
          min: 0,
          max: 100,
          name: '平均气压'
        },
        series: [{
          type: 'bar',
          data: checkTypeData.map(ct => ({
            value: ct.value,
            itemStyle: {
              color: ct.value >= 90 ? '#f5222d' :
                     ct.value >= 75 ? '#fa8c16' :
                     ct.value >= 50 ? '#faad14' : '#52c41a'
            }
          })),
          label: { show: true, position: 'top', formatter: '{c}' }
        }]
      });

      // 级别分布饼图
      const levelChart = echarts.init(document.getElementById('level-distribution-chart'));
      levelChart.setOption({
        tooltip: {
          trigger: 'item',
          formatter: '{b}: {c} ({d}%)'
        },
        legend: {
          orient: 'vertical',
          left: 'left'
        },
        series: [{
          type: 'pie',
          radius: ['40%', '70%'],
          avoidLabelOverlap: false,
          itemStyle: {
            borderRadius: 4,
            borderColor: '#fff',
            borderWidth: 2
          },
          label: {
            show: true,
            formatter: '{b}: {c}'
          },
          data: levelDistribution.filter(l => l.value > 0).map(l => ({
            name: l.name,
            value: l.value,
            itemStyle: { color: l.color }
          }))
        }]
      });

      // 气压仪表盘
      const gaugeChart = echarts.init(document.getElementById('pressure-gauge-chart'));
      gaugeChart.setOption({
        tooltip: {
          formatter: '{a} <br/>{b} : {c}'
        },
        series: [{
          name: '平均气压',
          type: 'gauge',
          min: 0,
          max: 100,
          splitNumber: 10,
          radius: '90%',
          axisLine: {
            lineStyle: {
              width: 20,
              color: [
                [0.5, '#52c41a'],
                [0.75, '#faad14'],
                [0.9, '#fa8c16'],
                [1, '#f5222d']
              ]
            }
          },
          pointer: {
            itemStyle: { color: '#1890ff' },
            width: 5
          },
          axisTick: {
            distance: -20,
            length: 8,
            lineStyle: { color: '#fff', width: 2 }
          },
          splitLine: {
            distance: -20,
            length: 20,
            lineStyle: { color: '#fff', width: 4 }
          },
          axisLabel: {
            color: '#333',
            distance: 25,
            fontSize: 12
          },
          detail: {
            valueAnimation: true,
            formatter: '{value}',
            color: '#333',
            fontSize: 24,
            offsetCenter: [0, '70%']
          },
          data: [{ value: avgPressure.toFixed(1), name: '平均气压' }]
        }]
      });

      // 响应式
      window.addEventListener('resize', function() {
        rankingChart.resize();
        checkTypeChart.resize();
        levelChart.resize();
        gaugeChart.resize();
      });
    }
  </script>
</body>
</html>`;
  }

  /**
   * 将 HTML 写入文件
   */
  writeHtmlFile(html: string, outputPath: string): void {
    const dir = path.dirname(outputPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(outputPath, html, 'utf-8');
  }
}

/**
 * 便捷函数：生成 HTML 气压仪表盘
 */
export function generatePressureDashboard(
  pressureResults: PressureResult[],
  riskResult?: RiskDetectionResult,
  outputPath?: string,
  options?: HtmlReporterOptions
): string {
  const reporter = new HtmlReporter(options);
  return reporter.generate(pressureResults, riskResult, outputPath);
}
