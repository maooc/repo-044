import { describe, beforeEach, afterEach, it, expect } from 'vitest';
import fastify, { FastifyInstance } from 'fastify';
import { DeviceStatus } from '../types';
import { telemetryRoutes } from './telemetry';
import { clearDatabase, createTestDevice, createTestRule } from '../test/helpers';
import prisma from '../lib/prisma';

describe('Telemetry Routes', () => {
  let app: FastifyInstance;

  beforeEach(async () => {
    await clearDatabase();
    app = fastify({ logger: false });
    app.register(telemetryRoutes, { prefix: '/api/telemetry' });
  });

  afterEach(async () => {
    await app.close();
  });

  describe('POST /api/telemetry', () => {
    it('应该返回 400 当请求体包含未知字段', async () => {
      const device = await createTestDevice();
      
      const response = await app.inject({
        method: 'POST',
        url: '/api/telemetry',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deviceCode: device.deviceCode,
          temperature: 25.5,
          unknownField: '不应该存在的字段',
        }),
      });

      expect(response.statusCode).toBe(400);
      const body = JSON.parse(response.body);
      expect(body.error).toBe('验证失败');
      expect(body.details).toBeDefined();
    });

    it('应该返回 400 当 deviceCode 为空', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/telemetry',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deviceCode: '',
          temperature: 25.5,
        }),
      });

      expect(response.statusCode).toBe(400);
    });

    it('应该返回 400 当 temperature 不是数字', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/telemetry',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deviceCode: 'TEST-001',
          temperature: 'not-a-number',
        }),
      });

      expect(response.statusCode).toBe(400);
    });

    it('应该返回 404 当设备不存在', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/telemetry',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deviceCode: 'NONEXISTENT-001',
          temperature: 25.5,
        }),
      });

      expect(response.statusCode).toBe(404);
      const body = JSON.parse(response.body);
      expect(body.error).toContain('不存在');
    });

    it('应该返回 403 当设备已被禁用', async () => {
      const device = await createTestDevice({ status: DeviceStatus.DISABLED });

      const response = await app.inject({
        method: 'POST',
        url: '/api/telemetry',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deviceCode: device.deviceCode,
          temperature: 25.5,
        }),
      });

      expect(response.statusCode).toBe(403);
      const body = JSON.parse(response.body);
      expect(body.error).toContain('已被禁用');
    });

    it('应该成功上报遥测数据（未命中规则，无 alertsWithNotifications）', async () => {
      const device = await createTestDevice();
      await createTestRule(device.id, { threshold: 100 });

      const response = await app.inject({
        method: 'POST',
        url: '/api/telemetry',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deviceCode: device.deviceCode,
          temperature: 25.5,
          humidity: 60,
          battery: 85,
        }),
      });

      expect(response.statusCode).toBe(201);
      const body = JSON.parse(response.body);
      expect(body.success).toBe(true);
      expect(body.telemetry).toBeDefined();
      expect(body.telemetry.temperature).toBe(25.5);
      expect(body.telemetry.humidity).toBe(60);
      expect(body.telemetry.battery).toBe(85);
      expect(body.ruleMatches).toEqual([]);
      expect(body.alertsCount).toBe(0);
      expect(body.alertsWithNotifications).toBeUndefined();
    });

    it('应该成功上报遥测数据并返回 alertsWithNotifications（命中规则，无通知通道）', async () => {
      const device = await createTestDevice();
      await createTestRule(device.id, { threshold: 30 });

      const response = await app.inject({
        method: 'POST',
        url: '/api/telemetry',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deviceCode: device.deviceCode,
          temperature: 45.5,
        }),
      });

      expect(response.statusCode).toBe(201);
      const body = JSON.parse(response.body);
      expect(body.success).toBe(true);
      expect(body.telemetry).toBeDefined();
      expect(body.ruleMatches).toHaveLength(1);
      expect(body.alertsCount).toBe(1);
      expect(body.alertsWithNotifications).toBeDefined();
      expect(body.alertsWithNotifications).toHaveLength(1);
      
      const alertWithNotification = body.alertsWithNotifications[0];
      expect(alertWithNotification.alertId).toBeDefined();
      expect(alertWithNotification.ruleId).toBeDefined();
      expect(alertWithNotification.ruleName).toBe('测试规则');
      expect(alertWithNotification.message).toBeDefined();
      expect(alertWithNotification.notificationSummary).toBeUndefined();
    });

    it('应该成功上报遥测数据并包含 customAttributes', async () => {
      const device = await createTestDevice();

      const response = await app.inject({
        method: 'POST',
        url: '/api/telemetry',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deviceCode: device.deviceCode,
          temperature: 25.5,
          customAttributes: {
            location: 'room-1',
            floor: 3,
          },
        }),
      });

      expect(response.statusCode).toBe(201);
      const body = JSON.parse(response.body);
      expect(body.success).toBe(true);
      expect(body.telemetry.customAttributes).toBeDefined();
    });

    it('应该成功上报遥测数据并使用 reportedAt', async () => {
      const device = await createTestDevice();
      const reportedAt = '2026-04-29T10:00:00.000Z';

      const response = await app.inject({
        method: 'POST',
        url: '/api/telemetry',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deviceCode: device.deviceCode,
          temperature: 25.5,
          reportedAt,
        }),
      });

      expect(response.statusCode).toBe(201);
      const body = JSON.parse(response.body);
      expect(body.success).toBe(true);
      expect(body.telemetry.reportedAt).toBe(reportedAt);
    });

    it('应该返回 400 当 reportedAt 不是有效的 ISO 日期', async () => {
      const device = await createTestDevice();

      const response = await app.inject({
        method: 'POST',
        url: '/api/telemetry',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deviceCode: device.deviceCode,
          temperature: 25.5,
          reportedAt: 'not-a-date',
        }),
      });

      expect(response.statusCode).toBe(400);
    });
  });

  describe('POST /api/telemetry/batch', () => {
    it('应该返回 400 当请求体包含未知字段', async () => {
      const device = await createTestDevice();
      
      const response = await app.inject({
        method: 'POST',
        url: '/api/telemetry/batch',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deviceCode: device.deviceCode,
          records: [
            { temperature: 25.5 },
          ],
          unknownField: '不应该存在的字段',
        }),
      });

      expect(response.statusCode).toBe(400);
    });

    it('应该返回 400 当 records 为空数组', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/telemetry/batch',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deviceCode: 'TEST-001',
          records: [],
        }),
      });

      expect(response.statusCode).toBe(400);
    });

    it('应该返回 404 当设备不存在', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/telemetry/batch',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deviceCode: 'NONEXISTENT-001',
          records: [
            { temperature: 25.5 },
          ],
        }),
      });

      expect(response.statusCode).toBe(404);
    });

    it('应该成功批量上报遥测数据（未命中规则）', async () => {
      const device = await createTestDevice();
      await createTestRule(device.id, { threshold: 100 });

      const response = await app.inject({
        method: 'POST',
        url: '/api/telemetry/batch',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deviceCode: device.deviceCode,
          records: [
            { temperature: 25.5, humidity: 60, battery: 85 },
            { temperature: 26.2, humidity: 58, battery: 84 },
          ],
        }),
      });

      expect(response.statusCode).toBe(201);
      const body = JSON.parse(response.body);
      expect(body.success).toBe(true);
      expect(body.total).toBe(2);
      expect(body.successCount).toBe(2);
      expect(body.failCount).toBe(0);
      expect(body.results).toHaveLength(2);
      
      body.results.forEach((result: any) => {
        expect(result.success).toBe(true);
        expect(result.ruleMatches).toEqual([]);
        expect(result.alertsCount).toBe(0);
        expect(result.alertsWithNotifications).toBeUndefined();
      });
    });

    it('应该成功批量上报遥测数据并返回 alertsWithNotifications（部分命中规则）', async () => {
      const device = await createTestDevice();
      await createTestRule(device.id, { threshold: 30 });

      const response = await app.inject({
        method: 'POST',
        url: '/api/telemetry/batch',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deviceCode: device.deviceCode,
          records: [
            { temperature: 25.5 },
            { temperature: 45.5 },
            { temperature: 28.0 },
          ],
        }),
      });

      expect(response.statusCode).toBe(201);
      const body = JSON.parse(response.body);
      expect(body.success).toBe(true);
      expect(body.total).toBe(3);
      expect(body.successCount).toBe(3);
      
      expect(body.results[0].success).toBe(true);
      expect(body.results[0].alertsCount).toBe(0);
      expect(body.results[0].alertsWithNotifications).toBeUndefined();
      
      expect(body.results[1].success).toBe(true);
      expect(body.results[1].alertsCount).toBe(1);
      expect(body.results[1].alertsWithNotifications).toBeDefined();
      expect(body.results[1].alertsWithNotifications).toHaveLength(1);
      
      expect(body.results[2].success).toBe(true);
      expect(body.results[2].alertsCount).toBe(0);
      expect(body.results[2].alertsWithNotifications).toBeUndefined();
    });

    it('应该成功批量上报遥测数据（全部命中规则）', async () => {
      const device = await createTestDevice();
      await createTestRule(device.id, { threshold: 30 });

      const response = await app.inject({
        method: 'POST',
        url: '/api/telemetry/batch',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deviceCode: device.deviceCode,
          records: [
            { temperature: 35.5 },
            { temperature: 45.5 },
          ],
        }),
      });

      expect(response.statusCode).toBe(201);
      const body = JSON.parse(response.body);
      expect(body.success).toBe(true);
      
      body.results.forEach((result: any) => {
        expect(result.success).toBe(true);
        expect(result.alertsCount).toBe(1);
        expect(result.alertsWithNotifications).toBeDefined();
        expect(result.alertsWithNotifications).toHaveLength(1);
      });
    });

    it('应该支持最大 1000 条记录批量上报', async () => {
      const device = await createTestDevice();
      const records = Array.from({ length: 100 }, (_, i) => ({
        temperature: 25 + i * 0.1,
      }));

      const response = await app.inject({
        method: 'POST',
        url: '/api/telemetry/batch',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deviceCode: device.deviceCode,
          records,
        }),
      });

      expect(response.statusCode).toBe(201);
      const body = JSON.parse(response.body);
      expect(body.total).toBe(100);
      expect(body.results).toHaveLength(100);
    });
  });

  describe('GET /api/telemetry/device/:deviceId', () => {
    it('应该返回 400 当 deviceId 不是有效的 UUID', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/telemetry/device/invalid-uuid',
      });

      expect(response.statusCode).toBe(400);
    });

    it('应该返回 404 当设备不存在', async () => {
      const nonExistentId = '00000000-0000-0000-0000-000000000000';

      const response = await app.inject({
        method: 'GET',
        url: `/api/telemetry/device/${nonExistentId}`,
      });

      expect(response.statusCode).toBe(404);
    });

    it('应该返回设备的遥测历史', async () => {
      const device = await createTestDevice();
      await prisma.telemetryRecord.create({
        data: {
          deviceId: device.id,
          temperature: 25.5,
          humidity: 60,
          battery: 85,
          customAttributes: '{}',
          reportedAt: new Date(),
        },
      });

      const response = await app.inject({
        method: 'GET',
        url: `/api/telemetry/device/${device.id}`,
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(Array.isArray(body)).toBe(true);
      expect(body.length).toBeGreaterThanOrEqual(1);
    });

    it('应该支持按时间范围过滤', async () => {
      const device = await createTestDevice();
      const now = new Date();

      const response = await app.inject({
        method: 'GET',
        url: `/api/telemetry/device/${device.id}?startTime=${encodeURIComponent(new Date(now.getTime() - 3600000).toISOString())}&endTime=${encodeURIComponent(now.toISOString())}`,
      });

      expect(response.statusCode).toBe(200);
    });

    it('应该支持 limit 和 offset 参数', async () => {
      const device = await createTestDevice();

      const response = await app.inject({
        method: 'GET',
        url: `/api/telemetry/device/${device.id}?limit=10&offset=0`,
      });

      expect(response.statusCode).toBe(200);
    });
  });

  describe('GET /api/telemetry/device/:deviceId/latest', () => {
    it('应该返回 400 当 deviceId 不是有效的 UUID', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/telemetry/device/invalid-uuid/latest',
      });

      expect(response.statusCode).toBe(400);
    });

    it('应该返回 404 当设备不存在', async () => {
      const nonExistentId = '00000000-0000-0000-0000-000000000000';

      const response = await app.inject({
        method: 'GET',
        url: `/api/telemetry/device/${nonExistentId}/latest`,
      });

      expect(response.statusCode).toBe(404);
    });

    it('应该返回 404 当设备没有遥测数据', async () => {
      const device = await createTestDevice();

      const response = await app.inject({
        method: 'GET',
        url: `/api/telemetry/device/${device.id}/latest`,
      });

      expect(response.statusCode).toBe(404);
    });

    it('应该返回设备的最新遥测数据', async () => {
      const device = await createTestDevice();
      await prisma.telemetryRecord.create({
        data: {
          deviceId: device.id,
          temperature: 25.5,
          humidity: 60,
          battery: 85,
          customAttributes: '{}',
          reportedAt: new Date(),
        },
      });

      const response = await app.inject({
        method: 'GET',
        url: `/api/telemetry/device/${device.id}/latest`,
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.temperature).toBe(25.5);
      expect(body.humidity).toBe(60);
      expect(body.battery).toBe(85);
    });
  });
});
