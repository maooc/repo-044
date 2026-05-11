import { TelemetryRecord, PrismaClient } from '@prisma/client';
import prisma from '../lib/prisma';
import { 
  TelemetryData, 
  RuleMatchResult, 
  DeviceStatus, 
  TelemetryBatchRecord, 
  BatchTelemetryResult, 
  BatchTelemetryResultItem,
  NotificationSummary,
  AlertWithNotificationSummary,
} from '../types';
import { deviceService } from './deviceService';
import { ruleEngineService } from './ruleEngineService';
import { alertService, AlertCreationResult } from './alertService';

export interface TelemetryProcessingResult {
  telemetryRecord: TelemetryRecord;
  ruleMatches: RuleMatchResult[];
  alertsCount: number;
  alertsWithNotifications?: AlertWithNotificationSummary[];
}

export class TelemetryService {
  private prisma: PrismaClient;

  constructor() {
    this.prisma = prisma;
  }

  async processTelemetry(
    deviceCode: string,
    telemetry: TelemetryData
  ): Promise<TelemetryProcessingResult> {
    const device = await deviceService.findByDeviceCode(deviceCode);

    if (!device) {
      throw new Error(`设备 ${deviceCode} 不存在`);
    }

    if (device.status === DeviceStatus.DISABLED) {
      throw new Error(`设备 ${deviceCode} 已被禁用，无法上报数据`);
    }

    const reportedAt = telemetry.reportedAt || new Date();

    const telemetryRecord = await this.createTelemetryRecord(
      device.id,
      telemetry,
      reportedAt
    );

    await deviceService.updateLastReportedAt(device.id, reportedAt);

    const ruleMatches = await ruleEngineService.evaluateTelemetry(
      device.id,
      telemetry
    );

    const alertResults = await alertService.createAlertsWithNotification(
      device.id,
      telemetryRecord.id,
      ruleMatches
    );

    const alertsWithNotifications: AlertWithNotificationSummary[] = alertResults.map((result, index) => {
      const match = ruleMatches[index];
      return {
        alertId: result.alert.id,
        ruleId: result.alert.ruleId,
        ruleName: match?.ruleName || '',
        message: result.alert.message,
        notificationSummary: result.notificationSummary,
      };
    });

    return {
      telemetryRecord,
      ruleMatches,
      alertsCount: alertResults.length,
      alertsWithNotifications: alertsWithNotifications.length > 0 ? alertsWithNotifications : undefined,
    };
  }

  private stringifyJson(obj: Record<string, unknown> | undefined): string {
    if (!obj) return '{}';
    try {
      return JSON.stringify(obj);
    } catch {
      return '{}';
    }
  }

  async createTelemetryRecord(
    deviceId: string,
    telemetry: TelemetryData,
    reportedAt: Date
  ): Promise<TelemetryRecord> {
    return this.prisma.telemetryRecord.create({
      data: {
        deviceId,
        temperature: telemetry.temperature,
        humidity: telemetry.humidity,
        battery: telemetry.battery,
        customAttributes: this.stringifyJson(telemetry.customAttributes),
        reportedAt,
      },
    });
  }

  async getTelemetryHistory(
    deviceId: string,
    options?: {
      limit?: number;
      offset?: number;
      startTime?: Date;
      endTime?: Date;
    }
  ): Promise<TelemetryRecord[]> {
    const where: {
      deviceId: string;
      reportedAt?: {
        gte?: Date;
        lte?: Date;
      };
    } = { deviceId };

    if (options?.startTime || options?.endTime) {
      where.reportedAt = {};
      if (options.startTime) {
        where.reportedAt.gte = options.startTime;
      }
      if (options.endTime) {
        where.reportedAt.lte = options.endTime;
      }
    }

    return this.prisma.telemetryRecord.findMany({
      where,
      orderBy: { reportedAt: 'desc' },
      take: options?.limit || 100,
      skip: options?.offset || 0,
    });
  }

  async getLatestTelemetry(deviceId: string): Promise<TelemetryRecord | null> {
    const records = await this.prisma.telemetryRecord.findMany({
      where: { deviceId },
      orderBy: { reportedAt: 'desc' },
      take: 1,
    });

    return records[0] || null;
  }

  async processBatchTelemetry(
    deviceCode: string,
    records: TelemetryBatchRecord[]
  ): Promise<BatchTelemetryResult> {
    const device = await deviceService.findByDeviceCode(deviceCode);

    if (!device) {
      throw new Error(`设备 ${deviceCode} 不存在`);
    }

    if (device.status === DeviceStatus.DISABLED) {
      throw new Error(`设备 ${deviceCode} 已被禁用，无法上报数据`);
    }

    const results: BatchTelemetryResultItem[] = [];
    let successCount = 0;
    let failCount = 0;

    for (const record of records) {
      try {
        const telemetryData: TelemetryData = {
          temperature: record.temperature,
          humidity: record.humidity,
          battery: record.battery,
          customAttributes: record.customAttributes,
          reportedAt: record.reportedAt
            ? typeof record.reportedAt === 'string'
              ? new Date(record.reportedAt)
              : record.reportedAt
            : undefined,
        };

        const result = await this.processTelemetry(deviceCode, telemetryData);

        results.push({
          temperature: record.temperature,
          humidity: record.humidity,
          battery: record.battery,
          success: true,
          ruleMatches: result.ruleMatches,
          alertsCount: result.alertsCount,
          alertsWithNotifications: result.alertsWithNotifications,
        });

        successCount++;
      } catch (error) {
        results.push({
          temperature: record.temperature,
          humidity: record.humidity,
          battery: record.battery,
          success: false,
          error: error instanceof Error ? error.message : '未知错误',
          ruleMatches: [],
          alertsCount: 0,
        });

        failCount++;
      }
    }

    return {
      success: failCount === 0,
      total: records.length,
      successCount,
      failCount,
      results,
    };
  }
}

export const telemetryService = new TelemetryService();
