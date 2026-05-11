import { describe, beforeEach, afterEach, it, expect } from 'vitest';
import fastify, { FastifyInstance } from 'fastify';
import { AlertStatus, NotificationStatus } from '../types';
import { alertRoutes } from './alerts';
import { clearDatabase, createTestDevice, createTestRule, createTelemetryRecord, createTestAlert, createNotificationLog } from '../test/helpers';

describe('Alert Routes', () => {
  let app: FastifyInstance;

  beforeEach(async () => {
    await clearDatabase();
    app = fastify({ logger: false });
    app.register(alertRoutes, { prefix: '/api/alerts' });
  });

  afterEach(async () => {
    await app.close();
  });

  describe('GET /api/alerts', () => {
    it('应该返回 400 当查询参数包含未知字段', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/alerts?unknownParam=value',
      });

      expect(response.statusCode).toBe(400);
      const body = JSON.parse(response.body);
      expect(body.error).toBe('验证失败');
      expect(body.details).toBeDefined();
      expect(body.details.some((d: { code: string }) => d.code === 'unrecognized_keys')).toBe(true);
    });

    it('应该返回 400 当 status 参数不是有效值', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/alerts?status=INVALID',
      });

      expect(response.statusCode).toBe(400);
      const body = JSON.parse(response.body);
      expect(body.error).toBe('验证失败');
    });

    it('应该返回 400 当 deviceId 参数不是有效的 UUID', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/alerts?deviceId=invalid-uuid',
      });

      expect(response.statusCode).toBe(400);
      const body = JSON.parse(response.body);
      expect(body.error).toBe('验证失败');
    });

    it('应该返回 400 当 ruleId 参数不是有效的 UUID', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/alerts?ruleId=invalid-uuid',
      });

      expect(response.statusCode).toBe(400);
      const body = JSON.parse(response.body);
      expect(body.error).toBe('验证失败');
    });

    it('应该返回 400 当 triggeredAfter 参数不是有效的日期', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/alerts?triggeredAfter=invalid-date',
      });

      expect(response.statusCode).toBe(400);
      const body = JSON.parse(response.body);
      expect(body.error).toBe('验证失败');
    });

    it('应该默认只返回活动告警', async () => {
      const device = await createTestDevice();
      const rule = await createTestRule(device.id);
      const telemetry = await createTelemetryRecord(device.id, { temperature: 25 });

      await createTestAlert(device.id, rule.id, telemetry.id, {
        message: '活动告警',
        status: AlertStatus.ACTIVE,
      });
      await createTestAlert(device.id, rule.id, telemetry.id, {
        message: '已解决告警',
        status: AlertStatus.RESOLVED,
        resolvedAt: new Date(),
      });

      const response = await app.inject({
        method: 'GET',
        url: '/api/alerts',
      });

      expect(response.statusCode).toBe(200);
      const alerts = JSON.parse(response.body);
      expect(alerts).toHaveLength(1);
      expect(alerts[0].status).toBe(AlertStatus.ACTIVE);
    });

    it('应该允许显式查询所有状态的告警', async () => {
      const device = await createTestDevice();
      const rule = await createTestRule(device.id);
      const telemetry = await createTelemetryRecord(device.id, { temperature: 25 });

      await createTestAlert(device.id, rule.id, telemetry.id, {
        message: '活动告警',
        status: AlertStatus.ACTIVE,
      });
      await createTestAlert(device.id, rule.id, telemetry.id, {
        message: '已解决告警',
        status: AlertStatus.RESOLVED,
        resolvedAt: new Date(),
      });

      const activeResponse = await app.inject({
        method: 'GET',
        url: '/api/alerts?status=ACTIVE',
      });
      expect(activeResponse.statusCode).toBe(200);
      const activeAlerts = JSON.parse(activeResponse.body);
      expect(activeAlerts).toHaveLength(1);
      expect(activeAlerts[0].status).toBe(AlertStatus.ACTIVE);

      const resolvedResponse = await app.inject({
        method: 'GET',
        url: '/api/alerts?status=RESOLVED',
      });
      expect(resolvedResponse.statusCode).toBe(200);
      const resolvedAlerts = JSON.parse(resolvedResponse.body);
      expect(resolvedAlerts).toHaveLength(1);
      expect(resolvedAlerts[0].status).toBe(AlertStatus.RESOLVED);
    });
  });

  describe('POST /api/alerts/:alertId/resolve', () => {
    it('应该返回 400 当 alertId 不是有效的 UUID', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/alerts/invalid-uuid/resolve',
      });

      expect(response.statusCode).toBe(400);
      const body = JSON.parse(response.body);
      expect(body.error).toBe('验证失败');
    });

    it('应该返回 400 当请求体包含未知字段', async () => {
      const device = await createTestDevice();
      const rule = await createTestRule(device.id);
      const telemetry = await createTelemetryRecord(device.id, { temperature: 25 });
      const alert = await createTestAlert(device.id, rule.id, telemetry.id, {
        message: '测试告警',
        status: AlertStatus.ACTIVE,
      });

      const response = await app.inject({
        method: 'POST',
        url: `/api/alerts/${alert.id}/resolve`,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          resolvedBy: '测试用户',
          unknownField: '不应该存在的字段',
        }),
      });

      expect(response.statusCode).toBe(400);
      const body = JSON.parse(response.body);
      expect(body.error).toBe('验证失败');
      expect(body.details).toBeDefined();
      expect(body.details.some((d: { code: string }) => d.code === 'unrecognized_keys')).toBe(true);
    });

    it('应该返回 404 当告警不存在', async () => {
      const nonExistentId = '00000000-0000-0000-0000-000000000000';

      const response = await app.inject({
        method: 'POST',
        url: `/api/alerts/${nonExistentId}/resolve`,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          resolvedBy: '测试用户',
        }),
      });

      expect(response.statusCode).toBe(404);
      const body = JSON.parse(response.body);
      expect(body.error).toBe('告警不存在');
    });

    it('应该成功解决告警（不传请求体）', async () => {
      const device = await createTestDevice();
      const rule = await createTestRule(device.id);
      const telemetry = await createTelemetryRecord(device.id, { temperature: 25 });
      const alert = await createTestAlert(device.id, rule.id, telemetry.id, {
        message: '测试告警',
        status: AlertStatus.ACTIVE,
      });

      const response = await app.inject({
        method: 'POST',
        url: `/api/alerts/${alert.id}/resolve`,
      });

      expect(response.statusCode).toBe(200);
      const resolvedAlert = JSON.parse(response.body);
      expect(resolvedAlert.status).toBe(AlertStatus.RESOLVED);
      expect(resolvedAlert.resolvedAt).toBeDefined();
    });

    it('应该成功解决告警（空请求体 {}）', async () => {
      const device = await createTestDevice();
      const rule = await createTestRule(device.id);
      const telemetry = await createTelemetryRecord(device.id, { temperature: 25 });
      const alert = await createTestAlert(device.id, rule.id, telemetry.id, {
        message: '测试告警',
        status: AlertStatus.ACTIVE,
      });

      const response = await app.inject({
        method: 'POST',
        url: `/api/alerts/${alert.id}/resolve`,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });

      expect(response.statusCode).toBe(200);
      const resolvedAlert = JSON.parse(response.body);
      expect(resolvedAlert.status).toBe(AlertStatus.RESOLVED);
      expect(resolvedAlert.resolvedAt).toBeDefined();
    });

    it('应该成功解决告警（带 resolvedBy 和 resolutionNote）', async () => {
      const device = await createTestDevice();
      const rule = await createTestRule(device.id);
      const telemetry = await createTelemetryRecord(device.id, { temperature: 25 });
      const alert = await createTestAlert(device.id, rule.id, telemetry.id, {
        message: '测试告警',
        status: AlertStatus.ACTIVE,
      });

      const response = await app.inject({
        method: 'POST',
        url: `/api/alerts/${alert.id}/resolve`,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          resolvedBy: '测试用户',
          resolutionNote: '已处理完成',
        }),
      });

      expect(response.statusCode).toBe(200);
      const resolvedAlert = JSON.parse(response.body);
      expect(resolvedAlert.status).toBe(AlertStatus.RESOLVED);
      expect(resolvedAlert.resolvedBy).toBe('测试用户');
      expect(resolvedAlert.resolutionNote).toBe('已处理完成');
    });
  });

  describe('POST /api/alerts/batch-resolve', () => {
    it('应该返回 400 当请求体包含未知字段', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/alerts/batch-resolve',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          alertIds: ['00000000-0000-0000-0000-000000000000'],
          unknownField: '不应该存在的字段',
        }),
      });

      expect(response.statusCode).toBe(400);
      const body = JSON.parse(response.body);
      expect(body.error).toBe('验证失败');
      expect(body.details.some((d: { code: string }) => d.code === 'unrecognized_keys')).toBe(true);
    });

    it('应该返回 400 当 alertIds 不是数组', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/alerts/batch-resolve',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          alertIds: 'not-an-array',
        }),
      });

      expect(response.statusCode).toBe(400);
      const body = JSON.parse(response.body);
      expect(body.error).toBe('验证失败');
    });

    it('应该返回 400 当 alertIds 为空数组', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/alerts/batch-resolve',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          alertIds: [],
        }),
      });

      expect(response.statusCode).toBe(400);
      const body = JSON.parse(response.body);
      expect(body.error).toBe('验证失败');
    });

    it('应该返回 400 当 alertIds 包含无效的 UUID', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/alerts/batch-resolve',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          alertIds: ['invalid-uuid', '00000000-0000-0000-0000-000000000000'],
        }),
      });

      expect(response.statusCode).toBe(400);
      const body = JSON.parse(response.body);
      expect(body.error).toBe('验证失败');
    });
  });

  describe('GET /api/alerts/:alertId 带 includeNotifications', () => {
    it('应该返回告警详情但不带通知信息（不带参数）', async () => {
      const device = await createTestDevice();
      const rule = await createTestRule(device.id);
      const telemetry = await createTelemetryRecord(device.id, { temperature: 25 });
      const alert = await createTestAlert(device.id, rule.id, telemetry.id, {
        message: '测试告警',
        status: AlertStatus.ACTIVE,
      });

      await createNotificationLog(alert.id, {
        channel: 'webhook',
        status: NotificationStatus.SENT,
        message: '通知已发送',
      });

      const response = await app.inject({
        method: 'GET',
        url: `/api/alerts/${alert.id}`,
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.id).toBe(alert.id);
      expect(body.notifications).toBeUndefined();
      expect(body.notificationSummary).toBeUndefined();
    });

    it('应该返回告警详情带通知信息（includeNotifications=true）', async () => {
      const device = await createTestDevice();
      const rule = await createTestRule(device.id);
      const telemetry = await createTelemetryRecord(device.id, { temperature: 25 });
      const alert = await createTestAlert(device.id, rule.id, telemetry.id, {
        message: '测试告警',
        status: AlertStatus.ACTIVE,
      });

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

      const response = await app.inject({
        method: 'GET',
        url: `/api/alerts/${alert.id}?includeNotifications=true`,
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.id).toBe(alert.id);
      expect(body.notifications).toBeDefined();
      expect(body.notifications).toHaveLength(2);
      expect(body.notificationSummary).toBeDefined();
      expect(body.notificationSummary.sentCount).toBe(1);
      expect(body.notificationSummary.failedCount).toBe(1);
    });

    it('应该返回 404 当告警不存在', async () => {
      const nonExistentId = '00000000-0000-0000-0000-000000000000';

      const response = await app.inject({
        method: 'GET',
        url: `/api/alerts/${nonExistentId}?includeNotifications=true`,
      });

      expect(response.statusCode).toBe(404);
    });

    it('应该不包含通知信息当没有 includeNotifications 参数', async () => {
      const device = await createTestDevice();
      const rule = await createTestRule(device.id);
      const telemetry = await createTelemetryRecord(device.id, { temperature: 25 });
      const alert = await createTestAlert(device.id, rule.id, telemetry.id, {
        message: '测试告警',
        status: AlertStatus.ACTIVE,
      });

      await createNotificationLog(alert.id, {
        channel: 'webhook',
        status: NotificationStatus.SENT,
      });

      const response = await app.inject({
        method: 'GET',
        url: `/api/alerts/${alert.id}`,
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.notifications).toBeUndefined();
      expect(body.notificationSummary).toBeUndefined();
    });

    it('应该正确处理 includeNotifications=1（等同于 true）', async () => {
      const device = await createTestDevice();
      const rule = await createTestRule(device.id);
      const telemetry = await createTelemetryRecord(device.id, { temperature: 25 });
      const alert = await createTestAlert(device.id, rule.id, telemetry.id, {
        message: '测试告警',
        status: AlertStatus.ACTIVE,
      });

      await createNotificationLog(alert.id, {
        channel: 'webhook',
        status: NotificationStatus.SENT,
      });

      const response = await app.inject({
        method: 'GET',
        url: `/api/alerts/${alert.id}?includeNotifications=1`,
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.notifications).toBeDefined();
    });
  });

  describe('GET /api/alerts/:alertId/notifications', () => {
    it('应该返回告警的通知历史和摘要', async () => {
      const device = await createTestDevice();
      const rule = await createTestRule(device.id);
      const telemetry = await createTelemetryRecord(device.id, { temperature: 25 });
      const alert = await createTestAlert(device.id, rule.id, telemetry.id, {
        message: '测试告警',
        status: AlertStatus.ACTIVE,
      });

      await createNotificationLog(alert.id, {
        channel: 'webhook',
        status: NotificationStatus.SENT,
        message: 'Webhook 通知已发送',
      });
      await createNotificationLog(alert.id, {
        channel: 'dingtalk',
        status: NotificationStatus.SENT,
        message: '钉钉通知已发送',
      });

      const response = await app.inject({
        method: 'GET',
        url: `/api/alerts/${alert.id}/notifications`,
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.logs).toBeDefined();
      expect(body.logs).toHaveLength(2);
      expect(body.summary).toBeDefined();
      expect(body.summary.sentCount).toBe(2);
      expect(body.summary.totalChannels).toBe(2);
    });

    it('应该返回空结果当告警没有通知记录', async () => {
      const device = await createTestDevice();
      const rule = await createTestRule(device.id);
      const telemetry = await createTelemetryRecord(device.id, { temperature: 25 });
      const alert = await createTestAlert(device.id, rule.id, telemetry.id, {
        message: '测试告警',
        status: AlertStatus.ACTIVE,
      });

      const response = await app.inject({
        method: 'GET',
        url: `/api/alerts/${alert.id}/notifications`,
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.logs).toHaveLength(0);
      expect(body.summary).toBeNull();
    });

    it('应该返回 400 当 alertId 不是有效的 UUID', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/alerts/invalid-uuid/notifications',
      });

      expect(response.statusCode).toBe(400);
    });
  });

  describe('GET /api/alerts/notifications/history', () => {
    it('应该返回所有通知历史', async () => {
      const device = await createTestDevice();
      const rule = await createTestRule(device.id);
      const telemetry = await createTelemetryRecord(device.id, { temperature: 25 });
      const alert1 = await createTestAlert(device.id, rule.id, telemetry.id, {
        message: '测试告警1',
        status: AlertStatus.ACTIVE,
      });
      const alert2 = await createTestAlert(device.id, rule.id, telemetry.id, {
        message: '测试告警2',
        status: AlertStatus.ACTIVE,
      });

      await createNotificationLog(alert1.id, {
        channel: 'webhook',
        status: NotificationStatus.SENT,
      });
      await createNotificationLog(alert2.id, {
        channel: 'email',
        status: NotificationStatus.FAILED,
        errorMessage: '发送失败',
      });

      const response = await app.inject({
        method: 'GET',
        url: '/api/alerts/notifications/history',
      });

      expect(response.statusCode).toBe(200);
      const logs = JSON.parse(response.body);
      expect(logs.length).toBeGreaterThanOrEqual(2);
    });

    it('应该支持按 alertId 过滤', async () => {
      const device = await createTestDevice();
      const rule = await createTestRule(device.id);
      const telemetry = await createTelemetryRecord(device.id, { temperature: 25 });
      const alert1 = await createTestAlert(device.id, rule.id, telemetry.id, {
        message: '测试告警1',
        status: AlertStatus.ACTIVE,
      });
      const alert2 = await createTestAlert(device.id, rule.id, telemetry.id, {
        message: '测试告警2',
        status: AlertStatus.ACTIVE,
      });

      await createNotificationLog(alert1.id, {
        channel: 'webhook',
        status: NotificationStatus.SENT,
      });
      await createNotificationLog(alert2.id, {
        channel: 'email',
        status: NotificationStatus.SENT,
      });

      const response = await app.inject({
        method: 'GET',
        url: `/api/alerts/notifications/history?alertId=${alert1.id}`,
      });

      expect(response.statusCode).toBe(200);
      const logs = JSON.parse(response.body);
      expect(logs).toHaveLength(1);
      expect(logs[0].alertId).toBe(alert1.id);
    });

    it('应该支持按 channel 过滤', async () => {
      const device = await createTestDevice();
      const rule = await createTestRule(device.id);
      const telemetry = await createTelemetryRecord(device.id, { temperature: 25 });
      const alert = await createTestAlert(device.id, rule.id, telemetry.id, {
        message: '测试告警',
        status: AlertStatus.ACTIVE,
      });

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
        status: NotificationStatus.SENT,
      });

      const response = await app.inject({
        method: 'GET',
        url: '/api/alerts/notifications/history?channel=webhook',
      });

      expect(response.statusCode).toBe(200);
      const logs = JSON.parse(response.body);
      logs.forEach((log: { channel: string }) => {
        expect(log.channel).toBe('webhook');
      });
    });

    it('应该支持按 status 过滤', async () => {
      const device = await createTestDevice();
      const rule = await createTestRule(device.id);
      const telemetry = await createTelemetryRecord(device.id, { temperature: 25 });
      const alert = await createTestAlert(device.id, rule.id, telemetry.id, {
        message: '测试告警',
        status: AlertStatus.ACTIVE,
      });

      await createNotificationLog(alert.id, {
        channel: 'webhook',
        status: NotificationStatus.SENT,
      });
      await createNotificationLog(alert.id, {
        channel: 'email',
        status: NotificationStatus.FAILED,
        errorMessage: '发送失败',
      });

      const response = await app.inject({
        method: 'GET',
        url: '/api/alerts/notifications/history?status=FAILED',
      });

      expect(response.statusCode).toBe(200);
      const logs = JSON.parse(response.body);
      logs.forEach((log: { status: string }) => {
        expect(log.status).toBe('FAILED');
      });
    });

    it('应该支持按时间范围过滤', async () => {
      const device = await createTestDevice();
      const rule = await createTestRule(device.id);
      const telemetry = await createTelemetryRecord(device.id, { temperature: 25 });
      const alert = await createTestAlert(device.id, rule.id, telemetry.id, {
        message: '测试告警',
        status: AlertStatus.ACTIVE,
      });

      await createNotificationLog(alert.id, {
        channel: 'webhook',
        status: NotificationStatus.SENT,
      });

      const now = new Date();
      const startTime = new Date(now.getTime() - 60000);
      const endTime = new Date(now.getTime() + 60000);

      const response = await app.inject({
        method: 'GET',
        url: `/api/alerts/notifications/history?startTime=${startTime.toISOString()}&endTime=${endTime.toISOString()}`,
      });

      expect(response.statusCode).toBe(200);
    });

    it('应该返回 400 当参数无效', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/alerts/notifications/history?alertId=invalid-uuid',
      });

      expect(response.statusCode).toBe(400);
    });

    it('应该返回 400 当 channel 不是有效值', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/alerts/notifications/history?channel=invalid-channel',
      });

      expect(response.statusCode).toBe(400);
    });

    it('应该返回 400 当 status 不是有效值', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/alerts/notifications/history?status=INVALID_STATUS',
      });

      expect(response.statusCode).toBe(400);
    });
  });
});
