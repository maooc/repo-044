import prisma from '../lib/prisma';
import { DeviceStatus, RuleField, RuleOperator, AlertStatus, NotificationStatus } from '../types';

export async function clearDatabase(): Promise<void> {
  const notificationLogs = await prisma.alertNotificationLog.findMany({});
  for (const log of notificationLogs) {
    try {
      await prisma.alertNotificationLog.delete({ where: { id: log.id } });
    } catch (e) {
      // 忽略已被删除的记录
    }
  }

  const deviceAlerts = await prisma.deviceAlert.findMany({});
  for (const alert of deviceAlerts) {
    try {
      await prisma.deviceAlert.delete({ where: { id: alert.id } });
    } catch (e) {
      // 忽略已被删除的记录
    }
  }

  const deviceRules = await prisma.deviceRule.findMany({});
  for (const rule of deviceRules) {
    try {
      await prisma.deviceRule.delete({ where: { id: rule.id } });
    } catch (e) {
      // 忽略已被删除的记录
    }
  }

  const telemetryRecords = await prisma.telemetryRecord.findMany({});
  for (const record of telemetryRecords) {
    try {
      await prisma.telemetryRecord.delete({ where: { id: record.id } });
    } catch (e) {
      // 忽略已被删除的记录
    }
  }

  const devices = await prisma.device.findMany({});
  for (const device of devices) {
    try {
      await prisma.device.delete({ where: { id: device.id } });
    } catch (e) {
      // 忽略已被删除的记录
    }
  }
}

export async function createNotificationLog(
  alertId: string,
  overrides?: Partial<{
    channel: string;
    status: NotificationStatus;
    message: string;
    errorMessage: string;
    sentAt: Date;
  }>
): Promise<{
  id: string;
  alertId: string;
  channel: string;
  status: string;
  message: string | null;
  errorMessage: string | null;
  sentAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}> {
  const log = await prisma.alertNotificationLog.create({
    data: {
      alertId,
      channel: overrides?.channel || 'webhook',
      status: overrides?.status || NotificationStatus.SENT,
      message: overrides?.message || null,
      errorMessage: overrides?.errorMessage || null,
      sentAt: overrides?.sentAt || null,
    },
  });
  return log;
}

let deviceCounter = 0;

export async function createTestDevice(overrides?: Partial<{
  deviceCode: string;
  name: string;
  type: string;
  status: DeviceStatus;
}>): Promise<{ id: string; deviceCode: string; name: string; type: string; status: string }> {
  deviceCounter++;
  const device = await prisma.device.create({
    data: {
      deviceCode: overrides?.deviceCode || `TEST-${Date.now()}-${deviceCounter}`,
      name: overrides?.name || '测试设备',
      type: overrides?.type || 'sensor',
      status: overrides?.status || DeviceStatus.ACTIVE,
    },
  });
  return device;
}

export async function createTestRule(
  deviceId: string,
  overrides?: Partial<{
    name: string;
    field: RuleField;
    operator: RuleOperator;
    threshold: number;
    enabled: boolean;
  }>
): Promise<{ id: string; deviceId: string; name: string; field: string; operator: string; threshold: number; enabled: boolean }> {
  const rule = await prisma.deviceRule.create({
    data: {
      deviceId,
      name: overrides?.name || '测试规则',
      field: overrides?.field || RuleField.TEMPERATURE,
      operator: overrides?.operator || RuleOperator.GREATER_THAN,
      threshold: overrides?.threshold ?? 40,
      enabled: overrides?.enabled ?? true,
    },
  });
  return rule;
}

export async function createTelemetryRecord(
  deviceId: string,
  data: {
    temperature?: number;
    humidity?: number;
    battery?: number;
    customAttributes?: Record<string, unknown>;
    reportedAt?: Date;
  }
): Promise<{ id: string; deviceId: string; temperature: number | null; humidity: number | null; battery: number | null; customAttributes: string | null; reportedAt: Date }> {
  const record = await prisma.telemetryRecord.create({
    data: {
      deviceId,
      temperature: data.temperature ?? null,
      humidity: data.humidity ?? null,
      battery: data.battery ?? null,
      customAttributes: data.customAttributes ? JSON.stringify(data.customAttributes) : '{}',
      reportedAt: data.reportedAt || new Date(),
    },
  });
  return record;
}

export async function createTestAlert(
  deviceId: string,
  ruleId: string,
  telemetryRecordId: string,
  overrides?: Partial<{
    message: string;
    status: AlertStatus;
    triggeredAt: Date;
    resolvedAt: Date | null;
    resolvedBy: string | null;
    resolutionNote: string | null;
  }>
): Promise<{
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
}> {
  const alert = await prisma.deviceAlert.create({
    data: {
      deviceId,
      ruleId,
      telemetryRecordId,
      message: overrides?.message || '测试告警',
      status: overrides?.status || AlertStatus.ACTIVE,
      triggeredAt: overrides?.triggeredAt || new Date(),
      resolvedAt: overrides?.resolvedAt || null,
      resolvedBy: overrides?.resolvedBy || null,
      resolutionNote: overrides?.resolutionNote || null,
    },
  });
  return alert;
}

export { prisma };