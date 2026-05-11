export enum DeviceStatus {
  ACTIVE = 'ACTIVE',
  DISABLED = 'DISABLED',
}

export enum RuleField {
  TEMPERATURE = 'TEMPERATURE',
  HUMIDITY = 'HUMIDITY',
  BATTERY = 'BATTERY',
}

export enum RuleOperator {
  GREATER_THAN = 'GREATER_THAN',
  LESS_THAN = 'LESS_THAN',
  GREATER_THAN_OR_EQUAL = 'GREATER_THAN_OR_EQUAL',
  LESS_THAN_OR_EQUAL = 'LESS_THAN_OR_EQUAL',
  EQUAL = 'EQUAL',
  NOT_EQUAL = 'NOT_EQUAL',
}

export enum AlertStatus {
  ACTIVE = 'ACTIVE',
  RESOLVED = 'RESOLVED',
}

export interface CreateDeviceRequest {
  deviceCode: string;
  name: string;
  type: string;
}

export interface TelemetryData {
  temperature?: number;
  humidity?: number;
  battery?: number;
  customAttributes?: Record<string, unknown>;
  reportedAt?: Date;
}

export interface CreateRuleRequest {
  name: string;
  field: RuleField;
  operator: RuleOperator;
  threshold: number;
}

export interface DeviceWithLastTelemetry {
  id: string;
  deviceCode: string;
  name: string;
  type: string;
  status: DeviceStatus;
  lastReportedAt: Date | null;
  lastTelemetry?: {
    temperature: number | null;
    humidity: number | null;
    battery: number | null;
    customAttributes: Record<string, unknown> | null;
    reportedAt: Date;
  } | null;
}

export interface RuleMatchResult {
  ruleId: string;
  ruleName: string;
  field: RuleField;
  operator: RuleOperator;
  threshold: number;
  actualValue: number;
  message: string;
}

export interface TelemetryBatchRecord {
  temperature?: number;
  humidity?: number;
  battery?: number;
  customAttributes?: Record<string, unknown>;
  reportedAt?: Date | string;
}

export interface BatchTelemetryRequest {
  deviceCode: string;
  records: TelemetryBatchRecord[];
}

export interface AlertWithNotificationSummary {
  alertId: string;
  ruleId: string;
  ruleName: string;
  message: string;
  notificationSummary?: NotificationSummary;
}

export interface BatchTelemetryResultItem {
  temperature?: number;
  humidity?: number;
  battery?: number;
  success: boolean;
  error?: string;
  ruleMatches: RuleMatchResult[];
  alertsCount: number;
  alertsWithNotifications?: AlertWithNotificationSummary[];
}

export interface BatchTelemetryResult {
  success: boolean;
  total: number;
  successCount: number;
  failCount: number;
  results: BatchTelemetryResultItem[];
}

export type NotificationChannel = 'webhook' | 'email' | 'sms' | 'dingtalk' | 'wechat' | 'feishu';

export interface NotificationChannelConfig {
  type: NotificationChannel;
  enabled: boolean;
  config: Record<string, unknown>;
}

export interface TimeseriesConfig {
  type: 'influxdb' | 'timescaledb' | 'prometheus';
  url: string;
  org?: string;
  bucket?: string;
  token?: string;
  username?: string;
  password?: string;
}

export interface MQTTConfig {
  brokerUrl: string;
  clientId?: string;
  username?: string;
  password?: string;
  topics?: string[];
}

export interface AlertQueryParams {
  status?: AlertStatus;
  deviceId?: string;
  ruleId?: string;
  triggeredAfter?: Date;
  triggeredBefore?: Date;
  resolvedAfter?: Date;
  resolvedBefore?: Date;
}

export interface BatchResolveAlertsRequest {
  alertIds: string[];
  resolvedBy?: string;
  resolutionNote?: string;
}

export interface BatchResolveAlertsResult {
  success: boolean;
  resolvedCount: number;
  failedCount: number;
  resolvedIds: string[];
  failedIds: string[];
}

export enum NotificationStatus {
  PENDING = 'PENDING',
  SENT = 'SENT',
  FAILED = 'FAILED',
  SKIPPED = 'SKIPPED',
}

export enum DuplicateAlertStrategy {
  ALWAYS_NOTIFY = 'ALWAYS_NOTIFY',
  SKIP_IF_EXISTS = 'SKIP_IF_EXISTS',
  SKIP_WITHIN_WINDOW = 'SKIP_WITHIN_WINDOW',
}

export interface NotificationResult {
  success: boolean;
  channel: NotificationChannel;
  message?: string;
  error?: string;
  logId?: string;
}

export interface NotificationSummary {
  totalChannels: number;
  sentCount: number;
  failedCount: number;
  skippedCount: number;
  results: NotificationResult[];
}

export interface AlertWithNotifications {
  id: string;
  deviceId: string;
  ruleId: string;
  telemetryRecordId: string;
  message: string;
  status: string;
  triggeredAt: Date;
  resolvedAt: Date | null;
  resolvedBy: string | null;
  resolutionNote: string | null;
  createdAt: Date;
  notifications?: AlertNotificationLog[];
  notificationSummary?: NotificationSummary;
}

export interface AlertNotificationLog {
  id: string;
  alertId: string;
  channel: string;
  status: string;
  message: string | null;
  errorMessage: string | null;
  sentAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface NotificationQueryParams {
  alertId?: string;
  channel?: NotificationChannel;
  status?: NotificationStatus;
  startTime?: Date;
  endTime?: Date;
}

export interface NotificationServiceConfig {
  duplicateStrategy: DuplicateAlertStrategy;
  duplicateWindowMinutes: number;
  enabledChannels?: NotificationChannel[];
}

export const DEFAULT_NOTIFICATION_CONFIG: NotificationServiceConfig = {
  duplicateStrategy: DuplicateAlertStrategy.ALWAYS_NOTIFY,
  duplicateWindowMinutes: 60,
};