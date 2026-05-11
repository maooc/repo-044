import { DeviceAlert, PrismaClient } from '@prisma/client';
import prisma from '../lib/prisma';
import { 
  RuleMatchResult, 
  AlertStatus, 
  AlertQueryParams, 
  BatchResolveAlertsResult,
  NotificationSummary,
  DuplicateAlertStrategy,
  AlertWithNotifications,
} from '../types';
import { notificationService } from './notificationService';

export interface AlertCreationResult {
  alert: DeviceAlert;
  notificationSummary?: NotificationSummary;
}

export class AlertService {
  private prisma: PrismaClient;

  constructor() {
    this.prisma = prisma;
  }

  private async shouldSkipNotification(ruleId: string): Promise<{ skip: boolean; reason?: string }> {
    const config = notificationService.getConfig();
    const strategy = config.duplicateStrategy;

    switch (strategy) {
      case DuplicateAlertStrategy.ALWAYS_NOTIFY:
        return { skip: false };

      case DuplicateAlertStrategy.SKIP_IF_EXISTS:
        const hasActiveAlert = await notificationService.hasActiveAlertWithNotifications(ruleId);
        if (hasActiveAlert) {
          return { 
            skip: true, 
            reason: '存在已发送过通知的活动告警，跳过重发' 
          };
        }
        return { skip: false };

      case DuplicateAlertStrategy.SKIP_WITHIN_WINDOW:
        const hasRecent = await notificationService.hasRecentNotifications(
          ruleId, 
          config.duplicateWindowMinutes
        );
        if (hasRecent) {
          return { 
            skip: true, 
            reason: `过去 ${config.duplicateWindowMinutes} 分钟内已发送过通知，跳过重发` 
          };
        }
        return { skip: false };

      default:
        return { skip: false };
    }
  }

  async createAlert(
    deviceId: string,
    telemetryRecordId: string,
    match: RuleMatchResult
  ): Promise<DeviceAlert> {
    const result = await this.createAlertWithNotification(deviceId, telemetryRecordId, match);
    return result.alert;
  }

  async createAlertWithNotification(
    deviceId: string,
    telemetryRecordId: string,
    match: RuleMatchResult
  ): Promise<AlertCreationResult> {
    const alert = await this.prisma.deviceAlert.create({
      data: {
        deviceId,
        ruleId: match.ruleId,
        telemetryRecordId,
        message: match.message,
        status: AlertStatus.ACTIVE,
        triggeredAt: new Date(),
      },
    });

    const skipCheck = await this.shouldSkipNotification(match.ruleId);
    
    if (skipCheck.skip) {
      console.log(`[AlertService] ${skipCheck.reason}，告警 ID: ${alert.id}`);
      return {
        alert,
        notificationSummary: undefined,
      };
    }

    const enabledChannels = notificationService.getEnabledChannels();
    if (enabledChannels.length === 0) {
      console.log(`[AlertService] 没有启用的通知通道，告警已创建但跳过通知发送，告警 ID: ${alert.id}`);
      return {
        alert,
        notificationSummary: undefined,
      };
    }

    try {
      const notificationSummary = await notificationService.sendAlertNotification(alert);
      
      console.log(`[AlertService] 告警创建并尝试发送通知完成，告警 ID: ${alert.id}`);
      console.log(`[AlertService] 通知结果: 成功 ${notificationSummary.sentCount} 个，失败 ${notificationSummary.failedCount} 个，跳过 ${notificationSummary.skippedCount} 个`);

      return {
        alert,
        notificationSummary,
      };
    } catch (error) {
      console.error(`[AlertService] 发送通知时发生错误（告警已创建），告警 ID: ${alert.id}`, error);
      return {
        alert,
        notificationSummary: undefined,
      };
    }
  }

  async createAlerts(
    deviceId: string,
    telemetryRecordId: string,
    matches: RuleMatchResult[]
  ): Promise<DeviceAlert[]> {
    const results = await this.createAlertsWithNotification(deviceId, telemetryRecordId, matches);
    return results.map(r => r.alert);
  }

  async createAlertsWithNotification(
    deviceId: string,
    telemetryRecordId: string,
    matches: RuleMatchResult[]
  ): Promise<AlertCreationResult[]> {
    if (matches.length === 0) {
      return [];
    }

    const results: AlertCreationResult[] = [];

    for (const match of matches) {
      try {
        const result = await this.createAlertWithNotification(
          deviceId,
          telemetryRecordId,
          match
        );
        results.push(result);
      } catch (error) {
        console.error(`[AlertService] 创建告警失败，规则 ID: ${match.ruleId}`, error);
      }
    }

    return results;
  }

  async resolveAlert(
    alertId: string,
    options?: {
      resolvedBy?: string;
      resolutionNote?: string;
    }
  ): Promise<DeviceAlert> {
    const data: {
      status: string;
      resolvedAt: Date;
      resolvedBy?: string;
      resolutionNote?: string;
    } = {
      status: AlertStatus.RESOLVED,
      resolvedAt: new Date(),
    };

    if (options?.resolvedBy) {
      data.resolvedBy = options.resolvedBy;
    }
    if (options?.resolutionNote) {
      data.resolutionNote = options.resolutionNote;
    }

    return this.prisma.deviceAlert.update({
      where: { id: alertId },
      data,
    });
  }

  async getAlertsByDeviceId(
    deviceId: string,
    status?: AlertStatus
  ): Promise<DeviceAlert[]> {
    const where: { deviceId: string; status?: string } = { deviceId };
    if (status) {
      where.status = status;
    }

    return this.prisma.deviceAlert.findMany({
      where,
      orderBy: { triggeredAt: 'desc' },
      include: {
        rule: true,
        telemetryRecord: true,
      },
    });
  }

  async getActiveAlerts(deviceId?: string): Promise<DeviceAlert[]> {
    const where: { status: string; deviceId?: string } = {
      status: AlertStatus.ACTIVE,
    };
    if (deviceId) {
      where.deviceId = deviceId;
    }

    return this.prisma.deviceAlert.findMany({
      where,
      orderBy: { triggeredAt: 'desc' },
      include: {
        device: true,
        rule: true,
      },
    });
  }

  async getAlertById(alertId: string): Promise<DeviceAlert | null> {
    return this.prisma.deviceAlert.findUnique({
      where: { id: alertId },
      include: {
        device: true,
        rule: true,
        telemetryRecord: true,
      },
    });
  }

  async getAlertWithNotifications(alertId: string): Promise<AlertWithNotifications | null> {
    const alert = await this.prisma.deviceAlert.findUnique({
      where: { id: alertId },
      include: {
        device: true,
        rule: true,
        telemetryRecord: true,
        notifications: {
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!alert) {
      return null;
    }

    const notificationSummary = await notificationService.getNotificationSummaryByAlertId(alertId);

    return {
      ...alert,
      notifications: alert.notifications.length > 0 ? alert.notifications : undefined,
      notificationSummary: notificationSummary || undefined,
    };
  }

  async getAlerts(params: AlertQueryParams): Promise<DeviceAlert[]> {
    const where: {
      status?: string;
      deviceId?: string;
      ruleId?: string;
      triggeredAt?: {
        gte?: Date;
        lte?: Date;
      };
      resolvedAt?: {
        gte?: Date;
        lte?: Date;
      };
    } = {};

    if (params.status) {
      where.status = params.status;
    }
    if (params.deviceId) {
      where.deviceId = params.deviceId;
    }
    if (params.ruleId) {
      where.ruleId = params.ruleId;
    }

    if (params.triggeredAfter || params.triggeredBefore) {
      where.triggeredAt = {};
      if (params.triggeredAfter) {
        where.triggeredAt.gte = params.triggeredAfter;
      }
      if (params.triggeredBefore) {
        where.triggeredAt.lte = params.triggeredBefore;
      }
    }

    if (params.resolvedAfter || params.resolvedBefore) {
      where.resolvedAt = {};
      if (params.resolvedAfter) {
        where.resolvedAt.gte = params.resolvedAfter;
      }
      if (params.resolvedBefore) {
        where.resolvedAt.lte = params.resolvedBefore;
      }
    }

    return this.prisma.deviceAlert.findMany({
      where,
      orderBy: { triggeredAt: 'desc' },
      include: {
        device: true,
        rule: true,
        telemetryRecord: true,
      },
    });
  }

  async resolveAlerts(
    alertIds: string[],
    options?: {
      resolvedBy?: string;
      resolutionNote?: string;
    }
  ): Promise<BatchResolveAlertsResult> {
    const resolvedIds: string[] = [];
    const failedIds: string[] = [];
    const now = new Date();

    const data: {
      status: string;
      resolvedAt: Date;
      resolvedBy?: string;
      resolutionNote?: string;
    } = {
      status: AlertStatus.RESOLVED,
      resolvedAt: now,
    };

    if (options?.resolvedBy) {
      data.resolvedBy = options.resolvedBy;
    }
    if (options?.resolutionNote) {
      data.resolutionNote = options.resolutionNote;
    }

    for (const alertId of alertIds) {
      try {
        const existingAlert = await this.prisma.deviceAlert.findUnique({
          where: { id: alertId },
        });

        if (!existingAlert) {
          failedIds.push(alertId);
          continue;
        }

        if (existingAlert.status === AlertStatus.RESOLVED) {
          resolvedIds.push(alertId);
          continue;
        }

        await this.prisma.deviceAlert.update({
          where: { id: alertId },
          data,
        });

        resolvedIds.push(alertId);
      } catch (error) {
        failedIds.push(alertId);
      }
    }

    return {
      success: failedIds.length === 0,
      resolvedCount: resolvedIds.length,
      failedCount: failedIds.length,
      resolvedIds,
      failedIds,
    };
  }
}

export const alertService = new AlertService();
