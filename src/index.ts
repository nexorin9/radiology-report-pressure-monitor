/**
 * 影像报告周转气压预警系统 - 主程序入口
 *
 * 整合数据加载、状态机、基线管理、气压计算、报告生成完整流程
 */

// 导出数据模型
export {
  CheckRecord,
  BaselineConfig,
  PressureResult,
  PressureLevel,
  StagePressure,
  RiskItem,
  Stage,
  CheckStatus,
  CheckType,
  DataLoadResult,
  BaselineLoadResult,
  PressureCalculationOptions
} from './models/types';

// 导出数据加载器
export {
  UnifiedLoader,
  loadData,
  getFileFormat,
  detectFormat,
  getSupportedExtensions,
  LoaderOptions,
  SupportedFormat
} from './loaders/index';

export { CsvLoader } from './loaders/csv-loader';
export { ExcelLoader } from './loaders/excel-loader';
export { JsonLoader } from './loaders/json-loader';

// 导出引擎
export { StateMachine } from './engine/state-machine';
export { BaselineManager, DEFAULT_BASELINES, createBaselineManager, loadBaselinesFromFile } from './engine/baseline-manager';
export { PressureCalculator, calculatePressure, calculateBatchPressure } from './engine/pressure-calculator';
export { RiskDetector, detectRisk, getHighRiskRecords, getOverdueRecords, RiskDetectionOptions, RiskDetectionResult } from './engine/risk-detector';
export { SPCEngine, createSPCEngine, trainAndGenerateBaselines } from './engine/spc-engine';

// 导出报告生成器
export { HtmlReporter } from './reporters/html-reporter';
export { CsvReporter } from './reporters/csv-reporter';

// 导出 CLI 命令
export { pressureCommand } from './cli/commands/pressure';
export { baselineCommand } from './cli/commands/baseline';
export { reportCommand } from './cli/commands/report';

import * as path from 'path';
import * as fs from 'fs';
import { loadData, UnifiedLoader } from './loaders';
import { BaselineManager, DEFAULT_BASELINES } from './engine/baseline-manager';
import { PressureCalculator } from './engine/pressure-calculator';
import { PressureResult } from './models/types';
import { RiskDetector, RiskDetectionOptions, RiskDetectionResult } from './engine/risk-detector';
import { HtmlReporter } from './reporters/html-reporter';
import { CsvReporter } from './reporters/csv-reporter';
import { CheckRecord, BaselineConfig } from './models/types';

/**
 * 主程序选项
 */
export interface RadioloyPressureOptions {
  /** 输入数据文件路径 (CSV/Excel/JSON) */
  inputFile: string;
  /** 基线配置文件路径 (可选) */
  baselineFile?: string;
  /** 输出目录路径 */
  outputDir?: string;
  /** 指定检查类型 (可选，默认自动识别) */
  checkType?: string;
  /** 是否生成 HTML 仪表盘 */
  generateHtml?: boolean;
  /** 是否导出 CSV 风险清单 */
  generateCsv?: boolean;
  /** 气压阈值过滤 (normal/attention/warning/alert) */
  thresholdLevel?: 'normal' | 'attention' | 'warning' | 'alert';
  /** 指定当前时间 (ISO 格式，可选) */
  currentTime?: Date;
}

/**
 * 主程序结果
 */
export interface RadioloyPressureResult {
  /** 是否成功 */
  success: boolean;
  /** 加载的记录数 */
  loadedCount: number;
  /** 气压计算结果 */
  pressureResults: PressureResult[];
  /** 风险检测结果 */
  riskResult: RiskDetectionResult | null;
  /** HTML 报告路径 (如果生成) */
  htmlReportPath?: string;
  /** CSV 报告路径 (如果生成) */
  csvReportPath?: string;
  /** 使用的基线配置 */
  baselineConfig: BaselineConfig;
  /** 当前时间 */
  calculatedAt: Date;
  /** 错误信息 (如果有) */
  errors?: string[];
}

/**
 * 气压预警系统主类
 */
export class RadiologyPressureMonitor {
  private baselineManager: BaselineManager;
  private loader: UnifiedLoader;

  constructor() {
    this.baselineManager = new BaselineManager();
    this.loader = new UnifiedLoader();
  }

  /**
   * 运行完整分析流程
   */
  async analyze(options: RadioloyPressureOptions): Promise<RadioloyPressureResult> {
    const errors: string[] = [];
    const calculatedAt = options.currentTime || new Date();

    try {
      // 1. 验证输入文件
      if (!options.inputFile) {
        return {
          success: false,
          loadedCount: 0,
          pressureResults: [],
          riskResult: null,
          baselineConfig: null as any,
          calculatedAt,
          errors: ['请指定输入数据文件路径']
        };
      }

      const inputPath = path.resolve(process.cwd(), options.inputFile);
      if (!fs.existsSync(inputPath)) {
        return {
          success: false,
          loadedCount: 0,
          pressureResults: [],
          riskResult: null,
          baselineConfig: null as any,
          calculatedAt,
          errors: [`输入文件不存在: ${inputPath}`]
        };
      }

      // 2. 加载基线配置
      if (options.baselineFile) {
        const baselinePath = path.resolve(process.cwd(), options.baselineFile);
        if (fs.existsSync(baselinePath)) {
          const result = this.baselineManager.loadFromFile(baselinePath);
          if (!result.success) {
            errors.push(...(result.errors || []));
          }
        }
      } else {
        this.baselineManager.resetToDefault();
      }

      // 3. 加载检查数据
      const loadResult = await this.loader.load(inputPath);
      if (!loadResult.success || loadResult.loadedCount === 0) {
        return {
          success: false,
          loadedCount: 0,
          pressureResults: [],
          riskResult: null,
          baselineConfig: null as any,
          calculatedAt,
          errors: loadResult.errors || ['数据加载失败']
        };
      }

      // 4. 确定基线配置
      let baseline = options.checkType
        ? this.baselineManager.getBaseline(options.checkType)
        : this.baselineManager.getBaseline(loadResult.data[0].checkType as string);

      if (!baseline) {
        baseline = DEFAULT_BASELINES[0];
      }

      // 5. 计算气压
      const calculator = new PressureCalculator({
        baselineConfig: baseline,
        currentTime: calculatedAt
      });

      const pressureResults: PressureResult[] = [];
      for (const record of loadResult.data) {
        const result = calculator.calculateRecordPressure(record);
        pressureResults.push(result);
      }

      // 6. 风险检测
      let riskResult: RiskDetectionResult | null = null;
      if (options.generateCsv || options.thresholdLevel) {
        const riskDetector = new RiskDetector(this.baselineManager);
        const minLevel = this.parseThresholdLevel(options.thresholdLevel || 'attention');

        riskResult = riskDetector.detect(loadResult.data, {
          currentTime: calculatedAt,
          minLevel
        });
      }

      // 7. 生成输出
      const outputDir = options.outputDir
        ? path.resolve(process.cwd(), options.outputDir)
        : path.resolve(process.cwd(), './output');

      if (!fs.existsSync(outputDir)) {
        fs.mkdirSync(outputDir, { recursive: true });
      }

      let htmlReportPath: string | undefined;
      let csvReportPath: string | undefined;

      if (options.generateHtml) {
        const htmlReporter = new HtmlReporter();
        htmlReportPath = path.join(outputDir, `pressure-dashboard-${Date.now()}.html`);
        htmlReporter.generate(pressureResults, riskResult || undefined, htmlReportPath);
      }

      if (options.generateCsv && riskResult) {
        const csvReporter = new CsvReporter();
        csvReportPath = path.join(outputDir, `risk-list-${Date.now()}.csv`);
        csvReporter.export(riskResult.riskItems, csvReportPath, calculatedAt);
      }

      return {
        success: true,
        loadedCount: loadResult.loadedCount,
        pressureResults,
        riskResult,
        baselineConfig: baseline,
        calculatedAt,
        htmlReportPath,
        csvReportPath,
        errors: errors.length > 0 ? errors : undefined
      };

    } catch (error) {
      return {
        success: false,
        loadedCount: 0,
        pressureResults: [],
        riskResult: null,
        baselineConfig: null as any,
        calculatedAt,
        errors: [error instanceof Error ? error.message : String(error)]
      };
    }
  }

  /**
   * 解析气压阈值级别
   */
  private parseThresholdLevel(level?: string): any {
    switch (level) {
      case 'normal':
        return 0; // PressureLevel.Normal
      case 'attention':
        return 1; // PressureLevel.Attention
      case 'warning':
        return 2; // PressureLevel.Warning
      case 'alert':
        return 3; // PressureLevel.Alert
      default:
        return 1; // PressureLevel.Attention
    }
  }

  /**
   * 获取基线管理器
   */
  getBaselineManager(): BaselineManager {
    return this.baselineManager;
  }

  /**
   * 设置自定义基线配置
   */
  setBaseline(config: BaselineConfig): void {
    this.baselineManager.setBaseline(config);
  }
}

/**
 * 便捷函数：快速分析
 */
export async function analyzeRadiologyPressure(
  inputFile: string,
  options?: Partial<RadioloyPressureOptions>
): Promise<RadioloyPressureResult> {
  const monitor = new RadiologyPressureMonitor();
  return monitor.analyze({
    inputFile,
    ...options
  });
}

/**
 * CLI 入口函数
 * 当直接运行 node dist/index.js 时调用此函数
 */
export function runCli(): void {
  const args = process.argv.slice(2);

  if (args.length === 0 || args.includes('--help') || args.includes('-h')) {
    console.log(`
影像报告周转气压预警系统

用法:
  npx ts-node src/index.ts <command> [options]

命令:
  analyze     运行完整分析流程
  baseline    管理基线配置
  help        显示帮助信息

示例:
  npx ts-node src/index.ts analyze -i data/sample-data.csv --html --csv
  npx ts-node src/index.ts baseline --list
    `);
    return;
  }

  const command = args[0];

  switch (command) {
    case 'analyze':
      // 解析 analyze 命令参数
      const analyzeArgs = args.slice(1);
      const inputIndex = analyzeArgs.indexOf('-i');
      const inputFile = inputIndex >= 0 ? analyzeArgs[inputIndex + 1] : undefined;

      if (!inputFile) {
        console.error('错误: 请指定输入数据文件 (-i)');
        process.exit(1);
      }

      const generateHtml = analyzeArgs.includes('--html');
      const generateCsv = analyzeArgs.includes('--csv');
      const baselineIndex = analyzeArgs.indexOf('-b');
      const baselineFile = baselineIndex >= 0 ? analyzeArgs[baselineIndex + 1] : undefined;
      const outputIndex = analyzeArgs.indexOf('-o');
      const outputDir = outputIndex >= 0 ? analyzeArgs[outputIndex + 1] : undefined;

      analyzeRadiologyPressure(inputFile, {
        baselineFile,
        outputDir,
        generateHtml,
        generateCsv,
        thresholdLevel: 'attention'
      }).then(result => {
        if (result.success) {
          console.log('\n========== 分析完成 ==========');
          console.log(`加载记录数: ${result.loadedCount}`);
          console.log(`气压计算结果: ${result.pressureResults.length} 条`);
          if (result.riskResult) {
            console.log(`风险记录数: ${result.riskResult.riskItems.length}`);
          }
          if (result.htmlReportPath) {
            console.log(`HTML 报告: ${result.htmlReportPath}`);
          }
          if (result.csvReportPath) {
            console.log(`CSV 报告: ${result.csvReportPath}`);
          }
          console.log('==============================\n');
        } else {
          console.error('分析失败:');
          result.errors?.forEach(e => console.error(`  - ${e}`));
          process.exit(1);
        }
      }).catch(err => {
        console.error('执行错误:', err);
        process.exit(1);
      });
      break;

    case 'baseline':
      // 导入并调用 baseline 命令
      import('./cli/commands/baseline').then(({ baselineCommand }) => {
        baselineCommand.parse(args.slice(1));
      });
      break;

    default:
      console.error(`未知命令: ${command}`);
      console.error('使用 --help 查看帮助信息');
      process.exit(1);
  }
}

// 如果是直接运行此文件，则执行 CLI
if (require.main === module) {
  runCli();
}
