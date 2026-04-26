/**
 * 示例数据生成脚本
 * 支持生成指定检查类型、数量、气压级别的模拟检查数据
 *
 * 使用方式:
 *   npx ts-node scripts/generate-sample-data.ts --count 50 --type X光 --level normal --format csv
 *   npx ts-node scripts/generate-sample-data.ts --count 100 --type all --level mixed --format json
 *   npx ts-node scripts/generate-sample-data.ts --count 20 --type CT --level alert --format csv --output my-data.csv
 *
 * 参数说明:
 *   --count <number>   生成记录数量 (默认: 25)
 *   --type <type>      检查类型: X光, CT, MRI, B超, all (默认: all)
 *   --level <level>    气压级别: normal, attention, warning, alert, mixed (默认: mixed)
 *   --format <format>  输出格式: csv, json (默认: csv)
 *   --output <path>    输出文件路径
 *   --seed <number>    随机种子（用于复现）
 */

import * as fs from 'fs';
import * as path from 'path';

// 导入类型
interface BaselineConfig {
  checkType: string;
  stageDurations: {
    appointment: number;
    checkIn: number;
    examination: number;
    reportWriting: number;
    review: number;
    signOff: number;
  };
  thresholds: {
    normal: number;
    attention: number;
    warning: number;
    alert: number;
  };
}

interface CheckRecord {
  id: string;
  checkType: string;
  status: string;
  appointmentTime?: Date;
  checkInTime?: Date;
  examinationStartTime?: Date;
  examinationEndTime?: Date;
  reportWriteStartTime?: Date;
  reportSubmitTime?: Date;
  reviewStartTime?: Date;
  signOffTime?: Date;
}

// 检查状态
enum CheckStatus {
  Pending = 'Pending',
  Examining = 'Examining',
  Reporting = 'Reporting',
  Reviewing = 'Reviewing',
  Signed = 'Signed',
  Cancelled = 'Cancelled'
}

// 检查类型
enum CheckType {
  XRay = 'X光',
  CT = 'CT',
  MRI = 'MRI',
  Ultrasound = 'B超'
}

// 检查类型前缀映射
const TYPE_PREFIX: Record<string, string> = {
  'X光': 'XR',
  'CT': 'CT',
  'MRI': 'MR',
  'B超': 'US'
};

// 默认基线配置
const DEFAULT_BASELINES: BaselineConfig[] = [
  {
    checkType: 'X光',
    stageDurations: { appointment: 30, checkIn: 15, examination: 10, reportWriting: 20, review: 10, signOff: 5 },
    thresholds: { normal: 30, attention: 45, warning: 60, alert: 90 }
  },
  {
    checkType: 'CT',
    stageDurations: { appointment: 60, checkIn: 20, examination: 15, reportWriting: 30, review: 15, signOff: 10 },
    thresholds: { normal: 60, attention: 90, warning: 120, alert: 180 }
  },
  {
    checkType: 'MRI',
    stageDurations: { appointment: 120, checkIn: 30, examination: 30, reportWriting: 45, review: 20, signOff: 10 },
    thresholds: { normal: 120, attention: 180, warning: 240, alert: 360 }
  },
  {
    checkType: 'B超',
    stageDurations: { appointment: 30, checkIn: 10, examination: 15, reportWriting: 15, review: 10, signOff: 5 },
    thresholds: { normal: 30, attention: 45, warning: 60, alert: 90 }
  }
];

interface GenerationOptions {
  count: number;
  type: string;
  level: string;
  format: string;
  output: string;
  seed: number;
}

/**
 * 解析命令行参数
 */
function parseArgs(): GenerationOptions {
  const args = process.argv.slice(2);
  const options: GenerationOptions = {
    count: 25,
    type: 'all',
    level: 'mixed',
    format: 'csv',
    output: '',
    seed: Date.now()
  };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--count' || arg === '-c') {
      options.count = parseInt(args[++i], 10) || 25;
    } else if (arg === '--type' || arg === '-t') {
      options.type = args[++i] || 'all';
    } else if (arg === '--level' || arg === '-l') {
      options.level = args[++i] || 'mixed';
    } else if (arg === '--format' || arg === '-f') {
      options.format = (args[++i] || 'csv').toLowerCase();
    } else if (arg === '--output' || arg === '-o') {
      options.output = args[++i] || '';
    } else if (arg === '--seed' || arg === '-s') {
      options.seed = parseInt(args[++i], 10) || Date.now();
    } else if (arg === '--help' || arg === '-h') {
      printHelp();
      process.exit(0);
    }
  }

  return options;
}

/**
 * 打印帮助信息
 */
function printHelp(): void {
  console.log(`
示例数据生成脚本

使用方法:
  npx ts-node scripts/generate-sample-data.ts [选项]

选项:
  --count, -c <number>   生成记录数量 (默认: 25)
  --type, -t <type>      检查类型: X光, CT, MRI, B超, all (默认: all)
  --level, -l <level>    气压级别: normal, attention, warning, alert, mixed (默认: mixed)
  --format, -f <format>  输出格式: csv, json (默认: csv)
  --output, -o <path>    输出文件路径
  --seed, -s <number>    随机种子（用于复现）
  --help, -h             显示帮助信息

示例:
  npx ts-node scripts/generate-sample-data.ts --count 50 --type X光 --level normal
  npx ts-node scripts/generate-sample-data.ts --count 100 --type all --level mixed --format json
  npx ts-node scripts/generate-sample-data.ts --count 20 --type CT --level alert -o my-data.csv
`);
}

/**
 * 根据检查类型获取基线配置
 */
function getBaselineForType(checkType: string): BaselineConfig | undefined {
  return DEFAULT_BASELINES.find(b => b.checkType === checkType);
}

/**
 * 生成单条检查记录
 */
function generateRecord(
  id: string,
  checkType: string,
  status: CheckStatus,
  baseDate: Date,
  elapsedMinutes: number
): CheckRecord {
  const record: CheckRecord = {
    id,
    checkType,
    status
  };

  if (elapsedMinutes > 0) {
    const baseline = getBaselineForType(checkType);
    const durations = baseline?.stageDurations || { appointment: 30, checkIn: 15, examination: 10, reportWriting: 20, review: 10, signOff: 5 };

    // 预约时间
    record.appointmentTime = new Date(baseDate.getTime() - elapsedMinutes * 60 * 1000);

    // 报到时间
    let checkInElapsed = durations.appointment;
    if (elapsedMinutes >= checkInElapsed) {
      record.checkInTime = new Date(baseDate.getTime() - (elapsedMinutes - checkInElapsed) * 60 * 1000);
    }

    // 检查开始/结束时间
    let examStartElapsed = checkInElapsed + durations.checkIn;
    if (elapsedMinutes >= examStartElapsed) {
      record.examinationStartTime = new Date(baseDate.getTime() - (elapsedMinutes - examStartElapsed) * 60 * 1000);
      record.examinationEndTime = new Date(record.examinationStartTime.getTime() + durations.examination * 60 * 1000);
    }

    // 撰报告时间
    let reportStartElapsed = examStartElapsed + durations.examination;
    if (elapsedMinutes >= reportStartElapsed) {
      record.reportWriteStartTime = new Date(baseDate.getTime() - (elapsedMinutes - reportStartElapsed) * 60 * 1000);
      record.reportSubmitTime = new Date(record.reportWriteStartTime.getTime() + durations.reportWriting * 60 * 1000);
    }

    // 审核时间
    let reviewStartElapsed = reportStartElapsed + durations.reportWriting;
    if (elapsedMinutes >= reviewStartElapsed) {
      record.reviewStartTime = new Date(baseDate.getTime() - (elapsedMinutes - reviewStartElapsed) * 60 * 1000);
    }

    // 回签时间
    let signOffElapsed = reviewStartElapsed + durations.review;
    if (elapsedMinutes >= signOffElapsed) {
      record.signOffTime = new Date(baseDate.getTime() - (elapsedMinutes - signOffElapsed) * 60 * 1000);
    }
  }

  return record;
}

/**
 * 根据气压级别生成记录
 */
function generateByLevel(
  checkType: string,
  status: CheckStatus,
  baseDate: Date,
  level: string,
  baseline: BaselineConfig
): CheckRecord {
  const { thresholds } = baseline;
  let elapsedMinutes: number;

  switch (level) {
    case 'normal':
      elapsedMinutes = thresholds.normal * (0.5 + random() * 0.3);
      break;
    case 'attention':
      elapsedMinutes = thresholds.normal + random() * (thresholds.warning - thresholds.normal) * 0.5;
      break;
    case 'warning':
      elapsedMinutes = thresholds.warning + random() * (thresholds.alert - thresholds.warning) * 0.5;
      break;
    case 'alert':
      elapsedMinutes = thresholds.alert * (1.1 + random() * 0.5);
      break;
    case 'mixed':
    default:
      const rand = random();
      if (rand < 0.5) {
        elapsedMinutes = thresholds.normal * (0.5 + random() * 0.3);
      } else if (rand < 0.75) {
        elapsedMinutes = thresholds.normal + random() * (thresholds.warning - thresholds.normal) * 0.5;
      } else if (rand < 0.9) {
        elapsedMinutes = thresholds.warning + random() * (thresholds.alert - thresholds.warning) * 0.5;
      } else {
        elapsedMinutes = thresholds.alert * (1.1 + random() * 0.5);
      }
      break;
  }

  const derivedStatus = deriveStatusFromElapsed(checkType, elapsedMinutes, baseline);
  return generateRecord(
    `${TYPE_PREFIX[checkType] || 'XX'}${Date.now()}${Math.floor(random() * 1000).toString().padStart(3, '0')}`,
    checkType,
    derivedStatus,
    baseDate,
    elapsedMinutes
  );
}

/**
 * 生成随机数（使用种子）
 */
let seedValue = Date.now();
function random(): number {
  seedValue = Math.sin(seedValue) * 10000;
  return seedValue - Math.floor(seedValue);
}

/**
 * 根据已用时间推导应该处于的状态
 */
function deriveStatusFromElapsed(checkType: string, elapsedMinutes: number, baseline: BaselineConfig): CheckStatus {
  const { stageDurations } = baseline;

  const totalStandard =
    stageDurations.appointment +
    stageDurations.checkIn +
    stageDurations.examination +
    stageDurations.reportWriting +
    stageDurations.review +
    stageDurations.signOff;

  const signOffBoundary = totalStandard - stageDurations.signOff;
  const reviewBoundary = signOffBoundary - stageDurations.review;
  const reportBoundary = reviewBoundary - stageDurations.reportWriting;
  const examEndBoundary = reportBoundary - stageDurations.examination - stageDurations.checkIn;
  const checkInBoundary = examEndBoundary - stageDurations.appointment;

  if (elapsedMinutes >= signOffBoundary) {
    return CheckStatus.Signed;
  } else if (elapsedMinutes >= reviewBoundary) {
    return CheckStatus.Reviewing;
  } else if (elapsedMinutes >= reportBoundary) {
    return CheckStatus.Reporting;
  } else if (elapsedMinutes >= examEndBoundary) {
    return CheckStatus.Examining;
  } else {
    return CheckStatus.Pending;
  }
}

/**
 * 生成指定条件的检查记录
 */
function generateRecords(options: GenerationOptions): CheckRecord[] {
  const { count, type, level } = options;
  const records: CheckRecord[] = [];
  const baseDate = new Date();
  const types = type === 'all' ? ['X光', 'CT', 'MRI', 'B超'] : [type];
  const levels = level === 'mixed' ? ['normal', 'attention', 'warning', 'alert'] : [level];

  for (let i = 0; i < count; i++) {
    const checkType = types[i % types.length];
    const dataLevel = levels[Math.floor(random() * levels.length)];
    const baseline = getBaselineForType(checkType)!;

    // 状态分布
    let status: CheckStatus;
    const statusRand = random();
    if (statusRand < 0.3) {
      status = CheckStatus.Signed;
    } else if (statusRand < 0.5) {
      status = CheckStatus.Reviewing;
    } else if (statusRand < 0.7) {
      status = CheckStatus.Reporting;
    } else if (statusRand < 0.85) {
      status = CheckStatus.Examining;
    } else {
      status = CheckStatus.Pending;
    }

    const id = `${TYPE_PREFIX[checkType] || 'XX'}${new Date().toISOString().slice(0, 10).replace(/-/g, '')}${String(i + 1).padStart(4, '0')}`;
    const record = generateByLevel(checkType, status, baseDate, dataLevel, baseline);
    record.id = id;
    records.push(record);
  }

  return records;
}

/**
 * 格式化日期为 CSV/JSON 友好格式
 */
function formatDate(date: Date | undefined): string {
  if (!date) return '';
  return date.toISOString().replace('T', ' ').substring(0, 19);
}

/**
 * 将记录转换为 CSV 格式
 */
function recordsToCsv(records: CheckRecord[]): string {
  const headers = ['检查ID', '检查类型', '预约时间', '报到时间', '检查开始时间', '检查结束时间', '撰报告开始时间', '报告提交时间', '审核开始时间', '回签时间', '状态'];
  const rows = [headers.join(',')];

  for (const record of records) {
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
    rows.push(row.map(v => `"${v}"`).join(','));
  }

  return rows.join('\n');
}

/**
 * 将记录转换为 JSON 格式
 */
function recordsToJson(records: CheckRecord[]): string {
  const jsonRecords = records.map(record => ({
    id: record.id,
    checkType: record.checkType,
    appointmentTime: formatDate(record.appointmentTime),
    checkInTime: formatDate(record.checkInTime),
    examinationStartTime: formatDate(record.examinationStartTime),
    examinationEndTime: formatDate(record.examinationEndTime),
    reportWriteStartTime: formatDate(record.reportWriteStartTime),
    reportSubmitTime: formatDate(record.reportSubmitTime),
    reviewStartTime: formatDate(record.reviewStartTime),
    signOffTime: formatDate(record.signOffTime),
    status: record.status
  }));

  return JSON.stringify({ records: jsonRecords }, null, 2);
}

/**
 * 主函数
 */
async function main() {
  const options = parseArgs();

  // 设置随机种子
  seedValue = options.seed;

  console.log('========================================');
  console.log('     影像报告气压系统 - 示例数据生成     ');
  console.log('========================================\n');
  console.log(`生成参数:`);
  console.log(`  记录数量: ${options.count}`);
  console.log(`  检查类型: ${options.type}`);
  console.log(`  气压级别: ${options.level}`);
  console.log(`  输出格式: ${options.format}`);
  console.log(`  随机种子: ${options.seed}`);
  console.log();

  // 生成数据
  const records = generateRecords(options);

  // 转换格式
  let content: string;
  let outputPath: string;

  if (options.format === 'json') {
    content = recordsToJson(records);
    outputPath = options.output || `data/sample-data-${Date.now()}.json`;
  } else {
    content = recordsToCsv(records);
    outputPath = options.output || `data/sample-data-${Date.now()}.csv`;
  }

  // 确保目录存在
  const outputDir = path.dirname(outputPath);
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  // 写入文件
  fs.writeFileSync(outputPath, content, 'utf8');

  console.log(`生成完成!`);
  console.log(`  输出文件: ${outputPath}`);
  console.log(`  记录数量: ${records.length}`);

  // 统计各类型数量
  const typeStats: Record<string, number> = {};
  for (const record of records) {
    typeStats[record.checkType] = (typeStats[record.checkType] || 0) + 1;
  }
  console.log(`  类型分布:`, typeStats);

  // 统计各状态数量
  const statusStats: Record<string, number> = {};
  for (const record of records) {
    statusStats[record.status] = (statusStats[record.status] || 0) + 1;
  }
  console.log(`  状态分布:`, statusStats);
  console.log();
  console.log('========================================\n');
}

// 运行
main().catch(err => {
  console.error('生成失败:', err);
  process.exit(1);
});