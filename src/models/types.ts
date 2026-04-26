/**
 * 影像报告周转气压预警系统 - 数据模型定义
 */

// 检查状态枚举
export enum CheckStatus {
  Pending = 'Pending',       // 待检查
  Examining = 'Examining',  // 检查中
  Reporting = 'Reporting',   // 撰报告中
  Reviewing = 'Reviewing',   // 审核中
  Signed = 'Signed',         // 已回签
  Cancelled = 'Cancelled'    // 已取消
}

// 检查类型枚举
export enum CheckType {
  XRay = 'X光',      // X光
  CT = 'CT',         // CT
  MRI = 'MRI',       // MRI
  Ultrasound = 'B超' // B超
}

// 环节枚举
export enum Stage {
  Appointment = 'appointment',    // 预约
  CheckIn = 'checkIn',             // 报到
  Examination = 'examination',     // 检查
  ReportWriting = 'reportWriting', // 撰报告
  Review = 'review',               // 审核
  SignOff = 'signOff'              // 回签
}

// 气压分级
export enum PressureLevel {
  Normal = 'normal',    // 正常
  Attention = 'attention', // 关注
  Warning = 'warning',   // 警告
  Alert = 'alert'        // 告警
}

// 检查记录接口
export interface CheckRecord {
  id: string;                    // 检查ID
  checkType: CheckType | string; // 检查类型
  patientId?: string;             // 患者ID（可选）

  // 时间戳
  appointmentTime?: Date;         // 预约时间
  checkInTime?: Date;             // 报到时间
  examinationStartTime?: Date;    // 检查开始时间
  examinationEndTime?: Date;      // 检查结束时间
  reportWriteStartTime?: Date;    // 撰报告开始时间
  reportSubmitTime?: Date;        // 报告提交时间
  reviewStartTime?: Date;         // 审核开始时间
  signOffTime?: Date;             // 回签时间

  // 当前状态
  status: CheckStatus;            // 当前状态

  // 扩展字段
  ext?: Record<string, unknown>; // 扩展数据
}

// 检查类型基线接口
export interface BaselineConfig {
  checkType: CheckType | string;  // 检查类型

  // 各环节标准时长（分钟）
  stageDurations: {
    appointment: number;          // 预约到报到
    checkIn: number;              // 报到到检查开始
    examination: number;          // 检查时长
    reportWriting: number;         // 撰报告时长
    review: number;               // 审核时长
    signOff: number;              // 回签时长
  };

  // 超时阈值（分钟）
  thresholds: {
    normal: number;       // 正常上限
    attention: number;    // 关注阈值
    warning: number;      // 警告阈值
    alert: number;        // 告警阈值（超时）
  };

  // 统计参数
  statistics?: {
    mean: number;         // 各环节平均时长
    stdDev: number;       // 标准差
    sampleCount: number;   // 样本数量
  };
}

// 环节气压信息
export interface StagePressure {
  stage: Stage;                // 环节
  elapsedMinutes: number;      // 已耗时（分钟）
  standardMinutes: number;     // 标准时长（分钟）
  pressure: number;            // 气压指数（0-100）
  level: PressureLevel;       // 气压级别
}

// 气压指数结果接口
export interface PressureResult {
  checkId: string;                    // 检查ID
  checkType: string;                   // 检查类型
  status: CheckStatus;                 // 当前状态

  // 综合气压
  overallPressure: number;      // 综合气压指数（0-100）
  overallLevel: PressureLevel;  // 综合气压级别

  // 各环节气压
  stagePressures: StagePressure[];

  // 时间信息
  totalElapsedMinutes: number;  // 总已耗时
  estimatedRemainingMinutes?: number; // 预计剩余时间

  // 风险信息
  isAtRisk: boolean;            // 是否存在风险
  riskStages: Stage[];          // 风险环节列表
  nearestThreshold?: number;    // 距最近阈值分钟数（负数表示已超时）

  // 时间戳
  calculatedAt: Date;           // 计算时间
}

// 风险清单条目
export interface RiskItem {
  checkId: string;
  checkType: string;
  status: CheckStatus;
  currentStage: Stage;
  elapsedMinutes: number;
  pressure: number;
  level: PressureLevel;
  nearestThresholdMinutes?: number;
  threshold?: number;
  isOverdue: boolean;
}

// 基线配置加载结果
export interface BaselineLoadResult {
  success: boolean;
  configs: BaselineConfig[];
  errors?: string[];
}

// 气压计算选项
export interface PressureCalculationOptions {
  baselineConfig: BaselineConfig;
  currentTime?: Date;
  enableProximityBoost?: boolean;  // 启用接近超时时的气压加成
  proximityBoostFactor?: number;   // 接近加成系数
}

// 数据加载结果
export interface DataLoadResult<T> {
  success: boolean;
  data: T[];
  errors?: string[];
  totalCount: number;
  loadedCount: number;
}

// CSV字段映射配置
export interface FieldMapping {
  id: string;
  checkType: string;
  appointmentTime?: string;
  checkInTime?: string;
  examinationStartTime?: string;
  examinationEndTime?: string;
  reportWriteStartTime?: string;
  reportSubmitTime?: string;
  reviewStartTime?: string;
  signOffTime?: string;
  status?: string;
  [key: string]: string | undefined;
}

// 默认字段映射
export const DEFAULT_FIELD_MAPPING: FieldMapping = {
  id: '检查ID',
  checkType: '检查类型',
  appointmentTime: '预约时间',
  checkInTime: '报到时间',
  examinationStartTime: '检查开始时间',
  examinationEndTime: '检查结束时间',
  reportWriteStartTime: '撰报告开始时间',
  reportSubmitTime: '报告提交时间',
  reviewStartTime: '审核开始时间',
  signOffTime: '回签时间',
  status: '状态'
};
