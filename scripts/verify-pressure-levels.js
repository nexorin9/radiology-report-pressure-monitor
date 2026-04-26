/**
 * 气压分级准确性验证脚本
 * 使用正确的 CST 时区解析验证气压计算
 */

// 设置为 CST 时区 (UTC+8)
const CST_OFFSET = 8 * 60; // minutes

function parseCSDate(dateStr) {
  // 解析 "YYYY-MM-DD HH:mm" 格式，手动处理 CST 时区
  const match = dateStr.match(/(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})/);
  if (!match) return null;

  const [, year, month, day, hour, minute] = match.map(Number);

  // 创建 Date 对象，JavaScript 会按本地时区解析
  // 但由于我们要确保 CST，我们需要添加 8 小时偏移
  // 实际上，"2026-04-17 08:00" 在 CST 就是 "2026-04-17T08:00:00+08:00"
  // JavaScript Date 构造如果只提供日期字符串会按 UTC 解析
  // 所以我们需要用 ISO 格式带时区

  // 使用 Date.UTC 然后手动添加 CST 偏移
  const utcDate = Date.UTC(year, month - 1, day, hour, minute);
  // CST = UTC + 8
  return new Date(utcDate + CST_OFFSET * 60 * 1000);
}

// 模拟数据
const now = parseCSDate("2026-04-17 18:19"); // 当前时间 CST 18:19
console.log("当前时间 (CST):", now.toISOString());

// 测试样本数据解析
const sampleRecords = [
  {
    id: "XR20260417001",
    checkType: "X光",
    status: "Signed",
    appointmentTime: parseCSDate("2026-04-17 08:00"),
    checkInTime: parseCSDate("2026-04-17 08:15"),
    examinationStartTime: parseCSDate("2026-04-17 08:20"),
    examinationEndTime: parseCSDate("2026-04-17 08:35"),
    reportWriteStartTime: parseCSDate("2026-04-17 08:40"),
    reportSubmitTime: parseCSDate("2026-04-17 09:10"),
    reviewStartTime: parseCSDate("2026-04-17 09:15"),
    signOffTime: parseCSDate("2026-04-17 09:30"),
  },
  {
    id: "XR20260417003",
    checkType: "X光",
    status: "Signed",
    appointmentTime: parseCSDate("2026-04-17 10:00"),
    checkInTime: parseCSDate("2026-04-17 10:08"),
    examinationStartTime: parseCSDate("2026-04-17 10:15"),
    examinationEndTime: parseCSDate("2026-04-17 10:30"),
    reportWriteStartTime: parseCSDate("2026-04-17 10:35"),
    reportSubmitTime: parseCSDate("2026-04-17 11:50"), // 报告撰写超时
    reviewStartTime: parseCSDate("2026-04-17 11:55"),
    signOffTime: parseCSDate("2026-04-17 12:10"),
  },
  {
    id: "XR20260417004",
    checkType: "X光",
    status: "Reporting",
    appointmentTime: parseCSDate("2026-04-17 11:00"),
    checkInTime: parseCSDate("2026-04-17 11:03"),
    examinationStartTime: parseCSDate("2026-04-17 11:10"),
    examinationEndTime: parseCSDate("2026-04-17 11:25"),
    reportWriteStartTime: parseCSDate("2026-04-17 11:30"),
    // 撰报告中，未完成
  },
  {
    id: "CT20260417003",
    checkType: "CT",
    status: "Reporting",
    appointmentTime: parseCSDate("2026-04-17 10:30"),
    checkInTime: parseCSDate("2026-04-17 10:38"),
    examinationStartTime: parseCSDate("2026-04-17 10:45"),
    examinationEndTime: parseCSDate("2026-04-17 11:20"),
    reportWriteStartTime: parseCSDate("2026-04-17 11:25"),
    // 撰报告中
  },
];

// X光 基线
const xrayBaseline = {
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

// CT 基线
const ctBaseline = {
  stageDurations: {
    appointment: 60,
    checkIn: 20,
    examination: 15,
    reportWriting: 30,
    review: 15,
    signOff: 10
  },
  thresholds: {
    normal: 60,
    attention: 90,
    warning: 120,
    alert: 180
  }
};

function getBaseline(checkType) {
  switch (checkType) {
    case "X光": return xrayBaseline;
    case "CT": return ctBaseline;
    default: return xrayBaseline;
  }
}

function getElapsedMinutes(startTime, endTime) {
  if (!startTime) return 0;
  const end = endTime || now;
  return Math.floor((end.getTime() - startTime.getTime()) / (1000 * 60));
}

function calculateTotalElapsed(record) {
  if (!record.appointmentTime) return 0;
  // 对于已完成记录，使用 signOffTime 或 now
  const effectiveTime = record.signOffTime || now;
  return getElapsedMinutes(record.appointmentTime, effectiveTime);
}

function calculateOverallPressure(record) {
  const baseline = getBaseline(record.checkType);
  const totalElapsed = calculateTotalElapsed(record);
  const thresholds = baseline.thresholds;

  if (totalElapsed <= thresholds.normal) {
    return (totalElapsed / thresholds.normal) * 50;
  } else if (totalElapsed <= thresholds.attention) {
    const normalRange = thresholds.attention - thresholds.normal;
    const overage = totalElapsed - thresholds.normal;
    return 50 + (overage / normalRange) * 25;
  } else if (totalElapsed <= thresholds.warning) {
    const attentionRange = thresholds.warning - thresholds.attention;
    const overage = totalElapsed - thresholds.attention;
    return 75 + (overage / attentionRange) * 15;
  } else if (totalElapsed <= thresholds.alert) {
    const warningRange = thresholds.alert - thresholds.warning;
    const overage = totalElapsed - thresholds.warning;
    return 90 + (overage / warningRange) * 10;
  } else {
    return 100;
  }
}

function getPressureLevel(pressure) {
  if (pressure < 50) return "正常";
  if (pressure < 75) return "关注";
  if (pressure < 90) return "警告";
  return "告警";
}

console.log("\n========== 气压分级验证 ==========\n");

for (const record of sampleRecords) {
  const totalElapsed = calculateTotalElapsed(record);
  const pressure = calculateOverallPressure(record);
  const level = getPressureLevel(pressure);

  console.log(`[${record.id}] ${record.checkType} - ${record.status}`);
  console.log(`  预约时间: ${record.appointmentTime.toISOString()}`);
  if (record.signOffTime) {
    console.log(`  回签时间: ${record.signOffTime.toISOString()}`);
  }
  console.log(`  总耗时: ${totalElapsed} 分钟`);
  console.log(`  气压指数: ${pressure.toFixed(2)}`);
  console.log(`  气压级别: ${level}`);
  console.log();
}

// 验证分级逻辑
console.log("\n========== 分级逻辑验证 ==========\n");

const testCases = [
  { elapsed: 20, baseline: "X光", expected: "正常" },
  { elapsed: 40, baseline: "X光", expected: "关注" },
  { elapsed: 65, baseline: "X光", expected: "警告" },
  { elapsed: 95, baseline: "X光", expected: "告警" },
  { elapsed: 50, baseline: "CT", expected: "正常" },
  { elapsed: 80, baseline: "CT", expected: "关注" },
  { elapsed: 130, baseline: "CT", expected: "警告" },
  { elapsed: 200, baseline: "CT", expected: "告警" },
];

for (const tc of testCases) {
  const baseline = getBaseline(tc.baseline);
  let pressure;

  if (tc.elapsed <= baseline.thresholds.normal) {
    pressure = (tc.elapsed / baseline.thresholds.normal) * 50;
  } else if (tc.elapsed <= baseline.thresholds.attention) {
    const normalRange = baseline.thresholds.attention - baseline.thresholds.normal;
    const overage = tc.elapsed - baseline.thresholds.normal;
    pressure = 50 + (overage / normalRange) * 25;
  } else if (tc.elapsed <= baseline.thresholds.warning) {
    const attentionRange = baseline.thresholds.warning - baseline.thresholds.attention;
    const overage = tc.elapsed - baseline.thresholds.attention;
    pressure = 75 + (overage / attentionRange) * 15;
  } else if (tc.elapsed <= baseline.thresholds.alert) {
    const warningRange = baseline.thresholds.alert - baseline.thresholds.warning;
    const overage = tc.elapsed - baseline.thresholds.warning;
    pressure = 90 + (overage / warningRange) * 10;
  } else {
    pressure = 100;
  }

  const level = getPressureLevel(pressure);
  const pass = level === tc.expected ? "✓" : "✗";

  console.log(`${pass} ${tc.baseline} - ${tc.elapsed}分钟: 气压=${pressure.toFixed(2)}, 级别=${level} (期望: ${tc.expected})`);
}

console.log("\n========== 验证完成 ==========");