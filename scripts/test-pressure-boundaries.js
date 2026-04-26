/**
 * 气压分级边界测试验证
 * 验证气压分级在边界值上的准确性
 */

const { PressureCalculator, calculatePressure } = require('../dist/engine/pressure-calculator');
const { PressureLevel, CheckStatus, CheckType } = require('../dist/models/types');

// X光基线 (阈值: 30, 45, 60, 90)
const xrayBaseline = {
  checkType: CheckType.XRay,
  stageDurations: {
    appointment: 30,
    checkIn: 15,
    examination: 10,
    reportWriting: 20,
    review: 10,
    signOff: 5
  },
  thresholds: {
    normal: 30,
    attention: 45,
    warning: 60,
    alert: 90
  }
};

function createRecord(checkType, minutesAgo) {
  const now = new Date();
  return {
    id: 'TEST001',
    checkType: checkType,
    status: CheckStatus.Reporting,
    appointmentTime: new Date(now.getTime() - minutesAgo * 60 * 1000)
  };
}

console.log('========== 气压分级边界测试 ==========\n');

const testCases = [
  // X光 测试用例
  { checkType: CheckType.XRay, minutes: 20, expectedLevel: '正常', description: 'X光 20分钟 (正常范围)' },
  { checkType: CheckType.XRay, minutes: 30, expectedLevel: '正常', description: 'X光 30分钟 (正常边界)' },
  { checkType: CheckType.XRay, minutes: 40, expectedLevel: '关注', description: 'X光 40分钟 (关注范围)' },
  { checkType: CheckType.XRay, minutes: 45, expectedLevel: '关注', description: 'X光 45分钟 (关注边界)' },
  { checkType: CheckType.XRay, minutes: 50, expectedLevel: '警告', description: 'X光 50分钟 (警告范围)' },
  { checkType: CheckType.XRay, minutes: 60, expectedLevel: '警告', description: 'X光 60分钟 (警告边界)' },
  { checkType: CheckType.XRay, minutes: 75, expectedLevel: '告警', description: 'X光 75分钟 (告警范围)' },
  { checkType: CheckType.XRay, minutes: 90, expectedLevel: '告警', description: 'X光 90分钟 (告警边界)' },
  { checkType: CheckType.XRay, minutes: 120, expectedLevel: '告警', description: 'X光 120分钟 (超过告警)' },

  // CT 测试用例
  { checkType: CheckType.CT, minutes: 50, expectedLevel: '正常', description: 'CT 50分钟 (正常范围)' },
  { checkType: CheckType.CT, minutes: 60, expectedLevel: '正常', description: 'CT 60分钟 (正常边界)' },
  { checkType: CheckType.CT, minutes: 80, expectedLevel: '关注', description: 'CT 80分钟 (关注范围)' },
  { checkType: CheckType.CT, minutes: 90, expectedLevel: '关注', description: 'CT 90分钟 (关注边界)' },
  { checkType: CheckType.CT, minutes: 110, expectedLevel: '警告', description: 'CT 110分钟 (警告范围)' },
  { checkType: CheckType.CT, minutes: 120, expectedLevel: '警告', description: 'CT 120分钟 (警告边界)' },
  { checkType: CheckType.CT, minutes: 150, expectedLevel: '告警', description: 'CT 150分钟 (告警范围)' },
  { checkType: CheckType.CT, minutes: 180, expectedLevel: '告警', description: 'CT 180分钟 (告警边界)' },
];

console.log('测试 getPressureLevel 边界:');
console.log('  getPressureLevel(49):', PressureCalculator.getPressureLevel(49), '- 期望: 正常');
console.log('  getPressureLevel(50):', PressureCalculator.getPressureLevel(50), '- 期望: 关注');
console.log('  getPressureLevel(74):', PressureCalculator.getPressureLevel(74), '- 期望: 关注');
console.log('  getPressureLevel(75):', PressureCalculator.getPressureLevel(75), '- 期望: 警告');
console.log('  getPressureLevel(89):', PressureCalculator.getPressureLevel(89), '- 期望: 警告');
console.log('  getPressureLevel(90):', PressureCalculator.getPressureLevel(90), '- 期望: 告警');
console.log('  getPressureLevel(100):', PressureCalculator.getPressureLevel(100), '- 期望: 告警');
console.log();

console.log('测试气压分级准确性:');
let passed = 0;
let failed = 0;

for (const tc of testCases) {
  const baseline = tc.checkType === CheckType.XRay ? xrayBaseline : {
    checkType: CheckType.CT,
    stageDurations: { appointment: 60, checkIn: 20, examination: 15, reportWriting: 30, review: 15, signOff: 10 },
    thresholds: { normal: 60, attention: 90, warning: 120, alert: 180 }
  };

  const record = createRecord(tc.checkType, tc.minutes);
  const result = calculatePressure(record, baseline);

  const levelName = PressureCalculator.getLevelName(result.overallLevel);
  const pass = levelName === tc.expectedLevel ? '✓' : '✗';

  if (pass === '✓') {
    passed++;
    console.log(`${pass} ${tc.description}: 气压=${result.overallPressure.toFixed(2)}, 级别=${levelName}`);
  } else {
    failed++;
    console.log(`${pass} ${tc.description}: 气压=${result.overallPressure.toFixed(2)}, 级别=${levelName} (期望: ${tc.expectedLevel})`);
  }
}

console.log();
console.log(`========== 测试结果: ${passed} 通过, ${failed} 失败 ==========`);

// 测试已完成记录的气压计算
console.log();
console.log('测试已完成记录的气压计算:');

const completedBaseline = xrayBaseline;
const completedRecord = {
  id: 'COMPLETED001',
  checkType: CheckType.XRay,
  status: CheckStatus.Signed,
  appointmentTime: new Date(Date.now() - 90 * 60 * 1000),    // 90分钟前预约
  checkInTime: new Date(Date.now() - 85 * 60 * 1000),
  examinationStartTime: new Date(Date.now() - 80 * 60 * 1000),
  examinationEndTime: new Date(Date.now() - 70 * 60 * 1000),
  reportWriteStartTime: new Date(Date.now() - 65 * 60 * 1000),
  reportSubmitTime: new Date(Date.now() - 50 * 60 * 1000),
  reviewStartTime: new Date(Date.now() - 45 * 60 * 1000),
  signOffTime: new Date(Date.now() - 40 * 60 * 1000)  // 40分钟前完成
};

const completedResult = calculatePressure(completedRecord, completedBaseline);
console.log(`  完成记录 (90分钟总耗时, 40分钟前签收):`);
console.log(`    气压=${completedResult.overallPressure.toFixed(2)}, 级别=${PressureCalculator.getLevelName(completedResult.overallLevel)}`);
console.log(`    状态=${completedResult.status}, isAtRisk=${completedResult.isAtRisk}`);

console.log();
console.log('========== 验证完成 ==========');