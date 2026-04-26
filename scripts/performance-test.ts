/**
 * 性能测试脚本
 * 测试 1000+ 条检查记录的处理性能
 */

import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { CheckRecord, CheckStatus, CheckType, BaselineConfig, PressureResult, PressureLevel } from '../src/models/types';
import { UnifiedLoader } from '../src/loaders';
import { PressureCalculator } from '../src/engine/pressure-calculator';
import { BaselineManager, DEFAULT_BASELINES } from '../src/engine/baseline-manager';
import { RiskDetector } from '../src/engine/risk-detector';
import { HtmlReporter } from '../src/reporters/html-reporter';
import { CsvReporter } from '../src/reporters/csv-reporter';

/**
 * 生成指定数量的测试数据
 */
function generateTestRecords(count: number): CheckRecord[] {
  const records: CheckRecord[] = [];
  const checkTypes = [CheckType.XRay, CheckType.CT, CheckType.MRI, CheckType.Ultrasound];
  const statuses = [CheckStatus.Signed, CheckStatus.Reviewing, CheckStatus.Reporting, CheckStatus.Examining, CheckStatus.Pending];
  const now = Date.now();

  for (let i = 0; i < count; i++) {
    const checkType = checkTypes[i % checkTypes.length];
    const status = statuses[i % statuses.length];
    const baseMinutes = Math.floor(Math.random() * 180); // 0-180 分钟随机

    const record: CheckRecord = {
      id: `PERF${String(i + 1).padStart(6, '0')}`,
      checkType,
      status,
      appointmentTime: new Date(now - (baseMinutes + 120) * 60 * 1000), // 预约时间
    };

    // 根据状态添加不同的时间节点
    if (status !== CheckStatus.Pending) {
      record.checkInTime = new Date(now - (baseMinutes + 105) * 60 * 1000);
    }
    if (status !== CheckStatus.Pending && status !== CheckStatus.Examining) {
      record.examinationStartTime = new Date(now - (baseMinutes + 90) * 60 * 1000);
      record.examinationEndTime = new Date(now - (baseMinutes + 75) * 60 * 1000);
    }
    if (status === CheckStatus.Reporting || status === CheckStatus.Reviewing || status === CheckStatus.Signed) {
      record.reportWriteStartTime = new Date(now - (baseMinutes + 60) * 60 * 1000);
      record.reportSubmitTime = new Date(now - (baseMinutes + 40) * 60 * 1000);
    }
    if (status === CheckStatus.Reviewing || status === CheckStatus.Signed) {
      record.reviewStartTime = new Date(now - (baseMinutes + 30) * 60 * 1000);
    }
    if (status === CheckStatus.Signed) {
      record.signOffTime = new Date(now - baseMinutes * 60 * 1000);
    }

    records.push(record);
  }

  return records;
}

/**
 * 生成 CSV 内容
 */
function generateCsvContent(records: CheckRecord[]): string {
  const headers = ['检查ID', '检查类型', '预约时间', '报到时间', '检查开始时间', '检查结束时间', '撰报告开始时间', '报告提交时间', '审核开始时间', '回签时间', '状态'];
  const rows = [headers.join(',')];

  for (const record of records) {
    const formatDate = (d: Date | undefined) => d ? d.toISOString().replace('T', ' ').substring(0, 19) : '';
    const row = [
      record.id,
      record.checkType,
      formatDate(record.appointmentTime),
      formatDate(record.checkInTime),
      formatDate(record.examinationStartTime),
      formatDate(record.examinationEndTime),
      formatDate(record.reportWriteStartTime),
      formatDate(record.reportSubmitTime),
      formatDate(record.reviewStartTime),
      formatDate(record.signOffTime),
      record.status
    ];
    rows.push(row.join(','));
  }

  return rows.join('\n');
}

/**
 * 运行性能测试
 */
async function runPerformanceTest(recordCount: number = 1000): Promise<void> {
  console.log('========================================');
  console.log('       影像报告气压系统 - 性能测试       ');
  console.log('========================================\n');
  console.log(`测试参数: ${recordCount} 条记录\n`);

  const results = {
    dataGenerationMs: 0,
    csvWriteMs: 0,
    csvLoadMs: 0,
    pressureCalcMs: 0,
    htmlReportMs: 0,
    csvExportMs: 0
  };

  // 1. 生成测试数据
  console.log('[1/6] 生成测试数据...');
  const startGen = Date.now();
  const testRecords = generateTestRecords(recordCount);
  results.dataGenerationMs = Date.now() - startGen;
  console.log(`      生成 ${testRecords.length} 条记录耗时: ${results.dataGenerationMs}ms`);

  // 2. 写入临时 CSV 文件
  console.log('[2/6] 写入临时 CSV 文件...');
  const startWrite = Date.now();
  const tempDir = os.tmpdir();
  const tempCsvPath = path.join(tempDir, `perf-test-${Date.now()}.csv`);
  const csvContent = generateCsvContent(testRecords);
  fs.writeFileSync(tempCsvPath, csvContent, 'utf8');
  results.csvWriteMs = Date.now() - startWrite;
  console.log(`      写入 CSV 耗时: ${results.csvWriteMs}ms (文件大小: ${(csvContent.length / 1024).toFixed(1)}KB)`);

  // 3. 从 CSV 加载数据
  console.log('[3/6] 从 CSV 加载数据...');
  const loader = new UnifiedLoader();
  const startLoad = Date.now();
  const loadResult = await loader.load(tempCsvPath);
  results.csvLoadMs = Date.now() - startLoad;

  if (!loadResult.success) {
    console.error('      CSV 加载失败:', loadResult.errors);
    return;
  }
  console.log(`      加载 ${loadResult.loadedCount} 条记录耗时: ${results.csvLoadMs}ms`);
  console.log(`      加载速度: ${(loadResult.loadedCount / (results.csvLoadMs / 1000)).toFixed(0)} 条/秒`);

  // 4. 气压计算
  console.log('[4/6] 计算气压指数...');
  const baselineManager = new BaselineManager();
  baselineManager.resetToDefault();
  const baseline = baselineManager.getBaseline(CheckType.XRay) || DEFAULT_BASELINES[0];

  const calculator = new PressureCalculator({ baselineConfig: baseline });
  const startCalc = Date.now();
  const pressureResults: PressureResult[] = [];
  for (const record of loadResult.data) {
    const result = calculator.calculateRecordPressure(record);
    pressureResults.push(result);
  }
  results.pressureCalcMs = Date.now() - startCalc;
  console.log(`      计算 ${pressureResults.length} 条记录耗时: ${results.pressureCalcMs}ms`);
  console.log(`      计算速度: ${(pressureResults.length / (results.pressureCalcMs / 1000)).toFixed(0)} 条/秒`);

  // 气压分布统计
  const pressureDistribution = { normal: 0, attention: 0, warning: 0, alert: 0 };
  for (const pr of pressureResults) {
    pressureDistribution[pr.overallLevel]++;
  }
  console.log('      气压分布:');
  console.log(`        正常: ${pressureDistribution.normal} (${(pressureDistribution.normal / pressureResults.length * 100).toFixed(1)}%)`);
  console.log(`        关注: ${pressureDistribution.attention} (${(pressureDistribution.attention / pressureResults.length * 100).toFixed(1)}%)`);
  console.log(`        警告: ${pressureDistribution.warning} (${(pressureDistribution.warning / pressureResults.length * 100).toFixed(1)}%)`);
  console.log(`        告警: ${pressureDistribution.alert} (${(pressureDistribution.alert / pressureResults.length * 100).toFixed(1)}%)`);

  // 5. HTML 报告生成
  console.log('[5/6] 生成 HTML 报告...');
  const riskDetector = new RiskDetector(baselineManager);
  const riskResult = riskDetector.detect(loadResult.data, { minLevel: PressureLevel.Attention });

  const htmlReporter = new HtmlReporter();
  const htmlPath = path.join(tempDir, `perf-report-${Date.now()}.html`);
  const startHtml = Date.now();
  htmlReporter.generate(pressureResults, riskResult, htmlPath);
  results.htmlReportMs = Date.now() - startHtml;

  const htmlSize = fs.statSync(htmlPath).size;
  console.log(`      生成 HTML 报告耗时: ${results.htmlReportMs}ms`);
  console.log(`      HTML 文件大小: ${(htmlSize / 1024).toFixed(1)}KB`);

  // 6. CSV 风险清单导出
  console.log('[6/6] 导出 CSV 风险清单...');
  const csvReporter = new CsvReporter();
  const csvRiskPath = path.join(tempDir, `perf-risk-${Date.now()}.csv`);
  const startCsvExport = Date.now();
  csvReporter.export(riskResult.riskItems, csvRiskPath, new Date());
  results.csvExportMs = Date.now() - startCsvExport;

  const csvRiskSize = fs.statSync(csvRiskPath).size;
  console.log(`      导出 CSV 耗时: ${results.csvExportMs}ms`);
  console.log(`      CSV 文件大小: ${(csvRiskSize / 1024).toFixed(1)}KB`);
  console.log(`      风险记录数: ${riskResult.riskItems.length}`);

  // 清理临时文件
  fs.unlinkSync(tempCsvPath);
  fs.unlinkSync(htmlPath);
  fs.unlinkSync(csvRiskPath);

  // 汇总
  console.log('\n========================================');
  console.log('              性能测试汇总              ');
  console.log('========================================');
  const totalMs = results.dataGenerationMs + results.csvWriteMs + results.csvLoadMs +
                  results.pressureCalcMs + results.htmlReportMs + results.csvExportMs;
  console.log(`总记录数: ${recordCount}`);
  console.log(`数据生成: ${results.dataGenerationMs}ms`);
  console.log(`CSV 写入: ${results.csvWriteMs}ms`);
  console.log(`CSV 加载: ${results.csvLoadMs}ms`);
  console.log(`气压计算: ${results.pressureCalcMs}ms`);
  console.log(`HTML 生成: ${results.htmlReportMs}ms`);
  console.log(`CSV 导出: ${results.csvExportMs}ms`);
  console.log('--------------------------------------');
  console.log(`总计耗时: ${totalMs}ms`);
  console.log(`平均每条记录: ${(totalMs / recordCount).toFixed(2)}ms`);
  console.log('========================================\n');

  // 性能评估
  console.log('性能评估:');
  if (results.csvLoadMs < 1000) {
    console.log('  CSV 加载: 优秀 (< 1秒)');
  } else if (results.csvLoadMs < 3000) {
    console.log('  CSV 加载: 良好 (1-3秒)');
  } else {
    console.log('  CSV 加载: 需要优化 (> 3秒)');
  }

  if (results.pressureCalcMs < 500) {
    console.log('  气压计算: 优秀 (< 0.5秒)');
  } else if (results.pressureCalcMs < 2000) {
    console.log('  气压计算: 良好 (0.5-2秒)');
  } else {
    console.log('  气压计算: 需要优化 (> 2秒)');
  }

  if (results.htmlReportMs < 2000) {
    console.log('  HTML 生成: 优秀 (< 2秒)');
  } else if (results.htmlReportMs < 5000) {
    console.log('  HTML 生成: 良好 (2-5秒)');
  } else {
    console.log('  HTML 生成: 需要优化 (> 5秒)');
  }

  console.log('\n性能测试完成!');
}

// 运行测试
const recordCount = parseInt(process.argv[2] || '1000', 10);
runPerformanceTest(recordCount).catch(console.error);
