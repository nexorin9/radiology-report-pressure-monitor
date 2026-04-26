/**
 * CLI 气压计算命令
 * 支持指定数据文件、基线配置、输出目录等参数
 */

import { Command } from 'commander';
import * as path from 'path';
import * as fs from 'fs';
import { loadData, UnifiedLoader } from '../../loaders';
import { BaselineManager, DEFAULT_BASELINES } from '../../engine/baseline-manager';
import { PressureCalculator } from '../../engine/pressure-calculator';
import { PressureResult, PressureLevel } from '../../models/types';
import { HtmlReporter } from '../../reporters/html-reporter';
import { CsvReporter } from '../../reporters/csv-reporter';
import { RiskDetector } from '../../engine/risk-detector';

export const pressureCommand = new Command('pressure')
  .description('计算影像检查的气压指数')
  .option('-i, --input <path>', '输入数据文件路径 (CSV/Excel/JSON)')
  .option('-o, --output <dir>', '输出目录路径', './output')
  .option('-b, --baseline <path>', '基线配置文件路径 (JSON)')
  .option('-t, --type <type>', '检查类型 (X光/CT/MRI/B超)', 'auto')
  .option('--html', '生成 HTML 仪表盘', false)
  .option('--csv', '导出 CSV 风险清单', false)
  .option('--threshold <level>', '气压阈值过滤 (normal/attention/warning/alert)', 'attention')
  .option('--current-time <iso>', '指定当前时间 (ISO 格式)')
  .action(async (options) => {
    try {
      // 1. 验证输入文件
      if (!options.input) {
        console.error('错误: 请指定输入数据文件 (-i/--input)');
        process.exit(1);
      }

      const inputPath = path.resolve(process.cwd(), options.input);
      if (!fs.existsSync(inputPath)) {
        console.error(`错误: 输入文件不存在: ${inputPath}`);
        process.exit(1);
      }

      // 2. 创建输出目录
      const outputDir = path.resolve(process.cwd(), options.output);
      if (!fs.existsSync(outputDir)) {
        fs.mkdirSync(outputDir, { recursive: true });
      }

      // 3. 加载基线配置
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
        console.log('使用默认基线配置');
        baselineManager.resetToDefault();
      }

      // 4. 加载检查数据
      console.log(`\n加载数据文件: ${inputPath}`);
      const loader = new UnifiedLoader();
      const loadResult = await loader.load(inputPath);

      if (!loadResult.success || loadResult.loadedCount === 0) {
        console.error('错误: 数据加载失败:');
        loadResult.errors?.forEach(e => console.error(`  - ${e}`));
        process.exit(1);
      }

      console.log(`成功加载 ${loadResult.loadedCount} 条检查记录`);

      // 5. 确定基线配置
      const checkType = options.type !== 'auto' ? options.type : null;
      let baseline = checkType ? baselineManager.getBaseline(checkType) : undefined;

      if (!baseline) {
        // 如果没有指定类型或找不到对应基线，使用第一条记录的类型
        const firstRecord = loadResult.data[0];
        baseline = baselineManager.getBaseline(firstRecord.checkType as string);
        if (!baseline) {
          baseline = DEFAULT_BASELINES[0]; // 默认使用 X光 基线
        }
        console.log(`使用检查类型 "${baseline.checkType}" 的基线配置`);
      }

      // 6. 计算气压
      const currentTime = options.currentTime
        ? new Date(options.currentTime)
        : new Date();

      const calculator = new PressureCalculator({
        baselineConfig: baseline,
        currentTime
      });

      console.log(`\n计算气压指数 (当前时间: ${currentTime.toISOString()})...`);
      const results: PressureResult[] = [];

      for (const record of loadResult.data) {
        const result = calculator.calculateRecordPressure(record);
        results.push(result);
      }

      // 7. 统计结果
      const stats = {
        total: results.length,
        normal: results.filter(r => r.overallLevel === PressureLevel.Normal).length,
        attention: results.filter(r => r.overallLevel === PressureLevel.Attention).length,
        warning: results.filter(r => r.overallLevel === PressureLevel.Warning).length,
        alert: results.filter(r => r.overallLevel === PressureLevel.Alert).length
      };

      console.log('\n========== 气压计算结果摘要 ==========');
      console.log(`总检查数: ${stats.total}`);
      console.log(`  正常: ${stats.normal}`);
      console.log(`  关注: ${stats.attention}`);
      console.log(`  警告: ${stats.warning}`);
      console.log(`  告警: ${stats.alert}`);
      console.log('========================================\n');

      // 8. 气压最高的记录
      const topPressure = [...results]
        .sort((a, b) => b.overallPressure - a.overallPressure)
        .slice(0, 5);

      if (topPressure.length > 0) {
        console.log('气压最高的 5 条记录:');
        console.log('------------------------------------------');
        topPressure.forEach((r, i) => {
          const levelName = PressureCalculator.getLevelName(r.overallLevel);
          console.log(
            `${i + 1}. [${r.checkId}] ${r.checkType} - 气压: ${r.overallPressure.toFixed(1)} (${levelName})`
          );
        });
        console.log('------------------------------------------\n');
      }

      // 9. 生成报告
      if (options.html) {
        console.log('生成 HTML 仪表盘...');
        const htmlReporter = new HtmlReporter();
        const htmlPath = path.join(outputDir, `pressure-dashboard-${Date.now()}.html`);

        const htmlContent = htmlReporter.generate(results, undefined, htmlPath);

        console.log(`HTML 仪表盘已生成: ${htmlPath}`);
      }

      if (options.csv) {
        console.log('导出 CSV 风险清单...');

        // 使用风险检测器将 PressureResult 转换为 RiskItem
        const riskDetector = new RiskDetector(baselineManager);
        const riskResult = riskDetector.detect(loadResult.data, {
          currentTime,
          minLevel: PressureLevel.Attention
        });

        const csvReporter = new CsvReporter();
        const csvPath = path.join(outputDir, `risk-list-${Date.now()}.csv`);
        csvReporter.export(riskResult.riskItems, csvPath, riskResult.detectedAt);

        console.log(`CSV 风险清单已导出: ${csvPath}`);
      }

      console.log('气压计算完成！');

    } catch (error) {
      console.error('执行失败:', error instanceof Error ? error.message : String(error));
      process.exit(1);
    }
  });
