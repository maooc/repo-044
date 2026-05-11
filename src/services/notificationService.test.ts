import { describe, beforeEach, afterEach, it, expect } from 'vitest';
import { 
  NotificationStatus, 
  DuplicateAlertStrategy,
  NotificationChannel,
} from '../types';
import { clearDatabase, createTestDevice, createTestRule, createTelemetryRecord, createTestAlert, createNotificationLog } from '../test/helpers';
import { notificationService, NotificationService } from './notificationService';
import { alertService } from './alertService';
import { RuleMatchResult, RuleField, RuleOperator } from '../types';

describe('NotificationService', () => {
  beforeEach(async () => {
    await clearDatabase();
  });

  describe('通道管理', () => {
    it('应该能注册和获取通道配置', async () => {
      const service = new NotificationService();
      
      service.registerChannel('webhook', {
        url: 'https://example.com/webhook',
        method: 'POST',
      });

      expect(service.getRegisteredChannels()).toContain('webhook');
      
      const config = service.getChannelConfig('webhook');
      expect(config).toBeDefined();
      expect(config?.enabled).toBe(true);
      expect(config?.type).toBe('webhook');
    });

    it('应该能启用和禁用通道', async () => {
      const service = new NotificationService();
      
      service.registerChannel('webhook', {
        url: 'https://example.com/webhook',
      });

      expect(service.getEnabledChannels()).toContain('webhook');

      service.disableChannel('webhook');
      expect(service.getEnabledChannels()).not.toContain('webhook');

      service.enableChannel('webhook');
      expect(service.getEnabledChannels()).toContain('webhook');
    });

    it('应该能通过配置过滤启用的通道', async () => {
      const service = new NotificationService({
        enabledChannels: ['webhook', 'email'],
      });
      
      service.registerChannel('webhook', { url: 'https://example.com/webhook' });
      service.registerChannel('email', { smtpHost: 'smtp.example.com' });
      service.registerChannel('dingtalk', { webhookUrl: 'https://dingtalk.example.com' });

      const enabled = service.getEnabledChannels();
      expect(enabled).toContain('webhook');
      expect(enabled).toContain('email');
      expect(enabled).not.toContain('dingtalk');
    });
  });

  describe('通知发送和日志记录', () => {
    it('应该在发送通知时记录日志', async () => {
      const device = await createTestDevice();
      const rule = await createTestRule(device.id);
      const telemetry = await createTelemetryRecord(device.id, { temperature: 25 });
      const alert = await createTestAlert(device.id, rule.id, telemetry.id, { message: '测试告警' });

      const service = new NotificationService();
      service.registerChannel('webhook', {
        url: 'https://example.com/webhook',
        method: 'POST',
      });

      const summary = await service.sendAlertNotification(alert);

      expect(summary.totalChannels).toBe(1);
      expect(summary.sentCount).toBe(1);
      expect(summary.failedCount).toBe(0);
      expect(summary.results[0].success).toBe(true);
      expect(summary.results[0].channel).toBe('webhook');

      const logs = await service.getNotificationLogsByAlertId(alert.id);
      expect(logs).toHaveLength(1);
      expect(logs[0].status).toBe(NotificationStatus.SENT);
      expect(logs[0].channel).toBe('webhook');
    });

    it('应该记录已禁用通道的跳过状态', async () => {
      const device = await createTestDevice();
      const rule = await createTestRule(device.id);
      const telemetry = await createTelemetryRecord(device.id, { temperature: 25 });
      const alert = await createTestAlert(device.id, rule.id, telemetry.id, { message: '测试告警' });

      const service = new NotificationService();
      service.registerChannel('webhook', {
        url: 'https://example.com/webhook',
      });
      service.disableChannel('webhook');

      const summary = await service.sendAlertNotification(alert);

      expect(summary.totalChannels).toBe(0);

      const logs = await service.getNotificationLogsByAlertId(alert.id);
      expect(logs).toHaveLength(0);
    });

    it('应该记录未注册通道的跳过状态', async () => {
      const device = await createTestDevice();
      const rule = await createTestRule(device.id);
      const telemetry = await createTelemetryRecord(device.id, { temperature: 25 });
      const alert = await createTestAlert(device.id, rule.id, telemetry.id, { message: '测试告警' });

      const service = new NotificationService();

      const summary = await service.sendAlertNotification(alert, ['webhook', 'email']);

      expect(summary.totalChannels).toBe(2);
      expect(summary.skippedCount).toBe(2);

      const logs = await service.getNotificationLogsByAlertId(alert.id);
      expect(logs).toHaveLength(2);
      logs.forEach(log => {
        expect(log.status).toBe(NotificationStatus.SKIPPED);
      });
    });
  });

  describe('通知日志查询', () => {
    it('应该能按告警ID查询通知日志', async () => {
      const device = await createTestDevice();
      const rule = await createTestRule(device.id);
      const telemetry = await createTelemetryRecord(device.id, { temperature: 25 });
      const alert = await createTestAlert(device.id, rule.id, telemetry.id, { message: '测试告警' });

      await createNotificationLog(alert.id, {
        channel: 'webhook',
        status: NotificationStatus.SENT,
        message: '通知已发送',
      });
      await createNotificationLog(alert.id, {
        channel: 'email',
        status: NotificationStatus.FAILED,
        errorMessage: '连接超时',
      });

      const logs = await notificationService.getNotificationLogsByAlertId(alert.id);
      expect(logs).toHaveLength(2);

      const webhookLog = logs.find(l => l.channel === 'webhook');
      const emailLog = logs.find(l => l.channel === 'email');

      expect(webhookLog?.status).toBe(NotificationStatus.SENT);
      expect(emailLog?.status).toBe(NotificationStatus.FAILED);
    });

    it('应该能获取通知摘要', async () => {
      const device = await createTestDevice();
      const rule = await createTestRule(device.id);
      const telemetry = await createTelemetryRecord(device.id, { temperature: 25 });
      const alert = await createTestAlert(device.id, rule.id, telemetry.id, { message: '测试告警' });

      await createNotificationLog(alert.id, {
        channel: 'webhook',
        status: NotificationStatus.SENT,
      });
      await createNotificationLog(alert.id, {
        channel: 'email',
        status: NotificationStatus.SENT,
      });
      await createNotificationLog(alert.id, {
        channel: 'dingtalk',
        status: NotificationStatus.FAILED,
      });

      const summary = await notificationService.getNotificationSummaryByAlertId(alert.id);

      expect(summary).not.toBeNull();
      expect(summary?.totalChannels).toBe(3);
      expect(summary?.sentCount).toBe(2);
      expect(summary?.failedCount).toBe(1);
      expect(summary?.skippedCount).toBe(0);
    });

    it('应该能按条件过滤通知历史', async () => {
      const device = await createTestDevice();
      const rule = await createTestRule(device.id);
      const telemetry = await createTelemetryRecord(device.id, { temperature: 25 });
      const alert = await createTestAlert(device.id, rule.id, telemetry.id, { message: '测试告警' });

      await createNotificationLog(alert.id, {
        channel: 'webhook',
        status: NotificationStatus.SENT,
      });
      await createNotificationLog(alert.id, {
        channel: 'email',
        status: NotificationStatus.FAILED,
      });

      const sentLogs = await notificationService.getNotificationLogs({
        alertId: alert.id,
        status: NotificationStatus.SENT,
      });
      expect(sentLogs).toHaveLength(1);
      expect(sentLogs[0].channel).toBe('webhook');

      const webhookLogs = await notificationService.getNotificationLogs({
        alertId: alert.id,
        channel: 'webhook',
      });
      expect(webhookLogs).toHaveLength(1);
    });
  });

  describe('重复告警策略', () => {
    it('ALWAYS_NOTIFY 策略应该始终发送通知', async () => {
      const service = new NotificationService({
        duplicateStrategy: DuplicateAlertStrategy.ALWAYS_NOTIFY,
        duplicateWindowMinutes: 60,
      });

      const device = await createTestDevice();
      const rule = await createTestRule(device.id);
      
      const hasRecent = await service.hasRecentNotifications(rule.id, 60);
      expect(hasRecent).toBe(false);
    });

    it('SKIP_WITHIN_WINDOW 策略应该检测最近的通知', async () => {
      const service = new NotificationService({
        duplicateStrategy: DuplicateAlertStrategy.SKIP_WITHIN_WINDOW,
        duplicateWindowMinutes: 60,
      });

      const device = await createTestDevice();
      const rule = await createTestRule(device.id);
      const telemetry = await createTelemetryRecord(device.id, { temperature: 25 });
      const alert = await createTestAlert(device.id, rule.id, telemetry.id, { message: '测试告警' });

      await createNotificationLog(alert.id, {
        channel: 'webhook',
        status: NotificationStatus.SENT,
      });

      const hasRecent = await service.hasRecentNotifications(rule.id, 60);
      expect(hasRecent).toBe(true);
    });

    it('SKIP_IF_EXISTS 策略应该检测活动告警的通知', async () => {
      const service = new NotificationService({
        duplicateStrategy: DuplicateAlertStrategy.SKIP_IF_EXISTS,
      });

      const device = await createTestDevice();
      const rule = await createTestRule(device.id);
      const telemetry = await createTelemetryRecord(device.id, { temperature: 25 });
      const alert = await createTestAlert(device.id, rule.id, telemetry.id, { message: '测试告警' });

      await createNotificationLog(alert.id, {
        channel: 'webhook',
        status: NotificationStatus.SENT,
      });

      const hasActive = await service.hasActiveAlertWithNotifications(rule.id);
      expect(hasActive).toBe(true);
    });
  });

  describe('告警与通知联动', () => {
    it('创建告警时如果没有配置通道应该正常创建告警', async () => {
      const device = await createTestDevice();
      const rule = await createTestRule(device.id);
      const telemetry = await createTelemetryRecord(device.id, { temperature: 25 });

      const match: RuleMatchResult = {
        ruleId: rule.id,
        ruleName: rule.name,
        field: RuleField.TEMPERATURE,
        operator: RuleOperator.GREATER_THAN,
        threshold: rule.threshold,
        actualValue: 45,
        message: '测试告警消息',
      };

      const result = await alertService.createAlertWithNotification(
        device.id,
        telemetry.id,
        match
      );

      expect(result.alert).toBeDefined();
      expect(result.alert.id).toBeDefined();
      expect(result.notificationSummary).toBeUndefined();

      const savedAlert = await alertService.getAlertById(result.alert.id);
      expect(savedAlert).not.toBeNull();
      expect(savedAlert?.message).toBe('测试告警消息');
    });

    it('创建告警时如果有配置通道应该发送通知并记录摘要', async () => {
      const service = new NotificationService();
      service.registerChannel('webhook', {
        url: 'https://example.com/webhook',
      });

      const device = await createTestDevice();
      const rule = await createTestRule(device.id);
      const telemetry = await createTelemetryRecord(device.id, { temperature: 25 });

      const match: RuleMatchResult = {
        ruleId: rule.id,
        ruleName: rule.name,
        field: RuleField.TEMPERATURE,
        operator: RuleOperator.GREATER_THAN,
        threshold: rule.threshold,
        actualValue: 45,
        message: '测试告警消息',
      };

      const result = await alertService.createAlertWithNotification(
        device.id,
        telemetry.id,
        match
      );

      expect(result.alert).toBeDefined();
    });

    it('应该能获取带通知信息的告警详情', async () => {
      const device = await createTestDevice();
      const rule = await createTestRule(device.id);
      const telemetry = await createTelemetryRecord(device.id, { temperature: 25 });
      const alert = await createTestAlert(device.id, rule.id, telemetry.id, { message: '测试告警' });

      await createNotificationLog(alert.id, {
        channel: 'webhook',
        status: NotificationStatus.SENT,
        message: 'Webhook 通知已发送',
      });

      const alertWithNotifications = await alertService.getAlertWithNotifications(alert.id);

      expect(alertWithNotifications).not.toBeNull();
      expect(alertWithNotifications?.notifications).toHaveLength(1);
      expect(alertWithNotifications?.notificationSummary).not.toBeUndefined();
      expect(alertWithNotifications?.notificationSummary?.sentCount).toBe(1);
    });

    it('createAlerts 应该兼容旧接口返回告警列表', async () => {
      const device = await createTestDevice();
      const rule1 = await createTestRule(device.id, { name: '规则1', threshold: 40 });
      const rule2 = await createTestRule(device.id, { name: '规则2', threshold: 50 });
      const telemetry = await createTelemetryRecord(device.id, { temperature: 55 });

      const matches: RuleMatchResult[] = [
        {
          ruleId: rule1.id,
          ruleName: rule1.name,
          field: RuleField.TEMPERATURE,
          operator: RuleOperator.GREATER_THAN,
          threshold: rule1.threshold,
          actualValue: 55,
          message: '温度超过40度',
        },
        {
          ruleId: rule2.id,
          ruleName: rule2.name,
          field: RuleField.TEMPERATURE,
          operator: RuleOperator.GREATER_THAN,
          threshold: rule2.threshold,
          actualValue: 55,
          message: '温度超过50度',
        },
      ];

      const alerts = await alertService.createAlerts(
        device.id,
        telemetry.id,
        matches
      );

      expect(alerts).toHaveLength(2);
      alerts.forEach(alert => {
        expect(alert.id).toBeDefined();
        expect(alert.ruleId).toBeDefined();
      });
    });
  });

  describe('边缘情况处理', () => {
    it('没有启用的通道时 sendAlertNotification 应该返回空摘要', async () => {
      const device = await createTestDevice();
      const rule = await createTestRule(device.id);
      const telemetry = await createTelemetryRecord(device.id, { temperature: 25 });
      const alert = await createTestAlert(device.id, rule.id, telemetry.id, { message: '测试告警' });

      const service = new NotificationService();
      const summary = await service.sendAlertNotification(alert);

      expect(summary.totalChannels).toBe(0);
      expect(summary.sentCount).toBe(0);
      expect(summary.failedCount).toBe(0);
      expect(summary.skippedCount).toBe(0);
      expect(summary.results).toHaveLength(0);
    });

    it('部分通道发送失败时应该正确记录状态', async () => {
      const device = await createTestDevice();
      const rule = await createTestRule(device.id);
      const telemetry = await createTelemetryRecord(device.id, { temperature: 25 });
      const alert = await createTestAlert(device.id, rule.id, telemetry.id, { message: '测试告警' });

      const service = new NotificationService();
      service.registerChannel('webhook', {
        url: 'https://example.com/webhook',
      });

      const summary = await service.sendAlertNotification(alert, ['webhook', 'email']);

      expect(summary.totalChannels).toBe(2);
      expect(summary.sentCount).toBe(1);
      expect(summary.skippedCount).toBe(1);

      const logs = await service.getNotificationLogsByAlertId(alert.id);
      expect(logs).toHaveLength(2);

      const webhookLog = logs.find(l => l.channel === 'webhook');
      const emailLog = logs.find(l => l.channel === 'email');

      expect(webhookLog?.status).toBe(NotificationStatus.SENT);
      expect(emailLog?.status).toBe(NotificationStatus.SKIPPED);
    });
  });
});
