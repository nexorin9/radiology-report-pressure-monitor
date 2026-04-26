/**
 * CLI 报告生成命令
 * 支持生成 HTML 仪表盘和 CSV 风险清单
 */

import { Command } from 'commander';
import * as path from 'path';
import * as fs from 'fs';
import { loadData, UnifiedLoader } from '../../loaders';
import { BaselineManager, DEFAULT_BASELINES } from '../../engine/baseline-manager';
import { PressureCalculator } from '../../engine/pressure-calculator';
import { PressureLevel } from '../../models/types';
import { HtmlReporter } from '../../reporters/html-reporter';
import { CsvReporter } from '../../reporters/csv-reporter';
import { RiskDetector } from '../../engine/risk-detector';

export const reportCommand = new Command('report')
  .description('生成 HTML 仪表盘或 CSV 风险清单')
  .option('-i, --input <path>', '输入数据文件路径 (CSV/Excel/JSON)')
  .option('-o, --output <path>', '输出文件路径 (默认: ./output/pressure-report-{timestamp}.html)')
  .option('-b, --baseline <path>', '基线配置文件路径 (JSON)')
  .option('--html', '生成 HTML 气压仪表盘', false)
  .option('--csv', '导出 CSV 风险清单', false)
  .option('--threshold <level>', '气压阈值过滤 (normal/attention/warning/alert)', 'attention')
  .option('--current-time <iso>', '指定当前时间 (ISO 格式)')
  .option('--open', '生成后自动打开浏览器预览 (仅 HTML)', false)
  .action(async (options) => {
    try {
      // 至少选择一个报告类型
      if (!options.html && !options.csv) {
        console.error('错误: 请至少选择一个报告类型 (--html 或 --csv)');
        process.exit(1);
      }

      // 验证输入文件
      if (!options.input) {
        console.error('错误: 请指定输入数据文件 (-i/--input)');
        process.exit(1);
      }

      const inputPath = path.resolve(process.cwd(), options.input);
      if (!fs.existsSync(inputPath)) {
        console.error(`错误: 输入文件不存在: ${inputPath}`);
        process.exit(1);
      }

      // 加载基线配置
      const baselineManager = new BaselineManager();
      if (options.baseline) {
        const baselinePath = path.resolve(process.cwd(), options.baseline);
        if (!fs.existsSync(baselinePath)) {
          console.error(`错误: 基线配置文件不存在: ${baselinePath}`);
          process.exit(1);
        }
        const result = baselineManager.loadFromFile(baselinePath);
        if (!result.success) {
          console.error('错误: 加载基线配置失败:');
          result.errors?.forEach(e => console.error(`  - ${e}`));
          process.exit(1);
        }
        console.log(`已加载 ${result.configs.length} 条基线配置`);
      } else {
        baselineManager.resetToDefault();
      }

      // 加载检查数据
      console.log(`\n加载数据文件: ${inputPath}`);
      const loader = new UnifiedLoader();
      const loadResult = await loader.load(inputPath);

      if (!loadResult.success || loadResult.loadedCount === 0) {
        console.error('错误: 数据加载失败:');
        loadResult.errors?.forEach(e => console.error(`  - ${e}`));
        process.exit(1);
      }

      console.log(`成功加载 ${loadResult.loadedCount} 条检查记录`);

      // 确定使用的基线配置（取第一个记录的类型）
      const firstRecord = loadResult.data[0];
      let baseline = baselineManager.getBaseline(firstRecord.checkType as string);
      if (!baseline) {
        baseline = DEFAULT_BASELINES[0];
      }
      console.log(`使用检查类型 "${baseline.checkType}" 的基线配置`);

      // 计算气压
      const currentTime = options.currentTime
        ? new Date(options.currentTime)
        : new Date();

      const calculator = new PressureCalculator({
        baselineConfig: baseline,
        currentTime
      });

      console.log(`计算气压指数 (当前时间: ${currentTime.toISOString()})...`);

      const results = [];
      for (const record of loadResult.data) {
        const result = calculator.calculateRecordPressure(record);
        results.push(result);
      }

      // 使用风险检测器生成风险清单
      const riskDetector = new RiskDetector(baselineManager);
      const riskResult = riskDetector.detect(loadResult.data, {
        currentTime,
        minLevel: options.threshold === 'alert' ? PressureLevel.Alert
          : options.threshold === 'warning' ? PressureLevel.Warning
          : options.threshold === 'attention' ? PressureLevel.Attention
          : PressureLevel.Normal
      });

      console.log(`风险记录数: ${riskResult.riskItems.length} / ${results.length}`);

      // 生成输出目录
      const timestamp = Date.now();
      const outputDir = path.resolve(process.cwd(), './output');

      // 生成 HTML 报告
      if (options.html) {
        const htmlPath = options.output
          ? path.resolve(process.cwd(), options.output)
          : path.join(outputDir, `pressure-dashboard-${timestamp}.html`);

        console.log('\n生成 HTML 气压仪表盘...');
        const htmlReporter = new HtmlReporter();
        htmlReporter.generate(results, riskResult, htmlPath);

        console.log(`HTML 仪表盘已生成: ${htmlPath}`);

        // 自动打开浏览器
        if (options.open) {
          const openCommand = process.platform === 'win32' ? 'start' : 'open';
          require('child_process').exec(`${openCommand} "${htmlPath}"`);
          console.log('已在浏览器中打开...');
        }
      }

      // 生成 CSV 报告
      if (options.csv) {
        const csvPath = options.output
          ? path.resolve(process.cwd(), options.output)
          : path.join(outputDir, `risk-list-${timestamp}.csv`);

        console.log('\n导出 CSV 风险清单...');
        const csvReporter = new CsvReporter();
        csvReporter.export(riskResult.riskItems, csvPath, riskResult.detectedAt);

        console.log(`CSV 风险清单已导出: ${csvPath}`);
      }

      console.log('\n报告生成完成！');

    } catch (error) {
      console.error('执行失败:', error instanceof Error ? error.message : String(error));
      process.exit(1);
    }
  });
