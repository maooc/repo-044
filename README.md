# 物联网设备遥测接入 API (BE-018)

一个基于 Node.js + TypeScript + Fastify + Prisma + SQLite 的物联网设备遥测后端系统。

## Docker 快速启动

### 构建镜像

```bash
docker build -t iot-telemetry-api .
```

### 运行容器

```bash
docker run -d -p 18044:3000 --name iot-telemetry-container iot-telemetry-api
```

### 验证服务

```bash
# 健康检查
curl -fsS http://127.0.0.1:3000/health

# 验证 git status
docker exec iot-telemetry-container git status --short

# 运行测试
docker exec iot-telemetry-container npm test
```

### 访问地址

服务启动后访问：`http://localhost:18044`

## 功能特性

- 设备管理：设备注册、启用、禁用
- 遥测数据上报：支持温度、湿度、电量和自定义属性
- 异常规则配置：支持温度大于/小于阈值、电量低于阈值等规则
- 告警生成：当上报数据命中规则时自动生成告警
- 查询功能：设备最近状态查询、历史遥测数据查询

## 技术栈

- **后端框架**: Fastify
- **语言**: TypeScript
- **ORM**: Prisma
- **数据库**: SQLite
- **测试框架**: Vitest
- **数据验证**: Zod

## 项目结构

```
├── prisma/
│   ├── migrations/          # 数据库迁移文件
│   └── schema.prisma        # 数据库模型定义
├── src/
│   ├── lib/
│   │   └── prisma.ts        # Prisma 客户端初始化
│   ├── mqtt/                 # MQTT 接入预留模块
│   │   └── index.ts
│   ├── routes/
│   │   ├── alerts.ts         # 告警路由
│   │   ├── devices.ts        # 设备路由
│   │   ├── rules.ts          # 规则路由
│   │   └── telemetry.ts      # 遥测路由
│   ├── services/
│   │   ├── alertService.ts   # 告警管理服务
│   │   ├── deviceService.ts  # 设备管理服务
│   │   ├── notificationService.ts # 告警通知预留服务
│   │   ├── ruleEngineService.ts # 规则引擎服务
│   │   ├── telemetryService.ts # 遥测处理服务
│   │   └── timeseriesService.ts # 时序存储预留服务
│   ├── test/
│   │   └── helpers.ts        # 测试辅助函数
│   ├── types/
│   │   └── index.ts          # 类型定义和枚举
│   └── index.ts              # 应用入口
├── .env                       # 环境变量
├── package.json
├── tsconfig.json
└── vitest.config.ts
```

## 快速开始

### 1. 安装依赖

```bash
npm install
```

### 2. 配置环境变量

创建 `.env` 文件（已预设）：

```env
# 基础配置
DATABASE_URL="file:./dev.db"
PORT=3000

# MQTT 服务 (可选)
ENABLE_MQTT=false
MQTT_BROKER_URL=mqtt://localhost:1883
MQTT_CLIENT_ID=iot-telemetry-api
MQTT_USERNAME=
MQTT_PASSWORD=
MQTT_TOPICS=devices/+/telemetry

# 时序存储服务 (可选)
ENABLE_TIMESERIES=false
TIMESERIES_TYPE=influxdb
TIMESERIES_URL=http://localhost:8086
TIMESERIES_ORG=my-org
TIMESERIES_BUCKET=iot-telemetry
TIMESERIES_TOKEN=my-influxdb-token

# 通知服务 (可选)
NOTIFICATION_WEBHOOK_URL=

# 重复告警通知策略 (可选)
# 可选值: ALWAYS_NOTIFY, SKIP_IF_EXISTS, SKIP_WITHIN_WINDOW
NOTIFICATION_DUPLICATE_STRATEGY=ALWAYS_NOTIFY

# 重复告警通知时间窗口 (分钟，仅当策略为 SKIP_WITHIN_WINDOW 时生效)
NOTIFICATION_DUPLICATE_WINDOW_MINUTES=60

# 指定启用的通知通道 (可选，多个用逗号分隔)
# 可选值: webhook, email, sms, dingtalk, wechat, feishu
NOTIFICATION_ENABLED_CHANNELS=

# 邮件通知配置 (可选)
NOTIFICATION_EMAIL_SMTP_HOST=
NOTIFICATION_EMAIL_SMTP_PORT=587
NOTIFICATION_EMAIL_USERNAME=
NOTIFICATION_EMAIL_PASSWORD=
NOTIFICATION_EMAIL_FROM=
NOTIFICATION_EMAIL_TO=

# 短信通知配置 (可选)
NOTIFICATION_SMS_PROVIDER=
NOTIFICATION_SMS_ACCESS_KEY_ID=
NOTIFICATION_SMS_ACCESS_KEY_SECRET=
NOTIFICATION_SMS_SIGN_NAME=
NOTIFICATION_SMS_TEMPLATE_CODE=
NOTIFICATION_SMS_PHONE_NUMBERS=

# 钉钉机器人配置 (可选)
NOTIFICATION_DINGTALK_WEBHOOK_URL=
NOTIFICATION_DINGTALK_SECRET=
NOTIFICATION_DINGTALK_AT_MOBILES=
NOTIFICATION_DINGTALK_IS_AT_ALL=false

# 企业微信机器人配置 (可选)
NOTIFICATION_WECHAT_WEBHOOK_URL=
NOTIFICATION_WECHAT_MENTIONED_LIST=
NOTIFICATION_WECHAT_MENTIONED_MOBILE_LIST=

# 飞书机器人配置 (可选)
NOTIFICATION_FEISHU_WEBHOOK_URL=
NOTIFICATION_FEISHU_SECRET=
```

**环境变量说明：**

| 变量名 | 类型 | 默认值 | 描述 |
|--------|------|--------|------|
| `DATABASE_URL` | String | - | 数据库连接字符串 |
| `PORT` | Number | 3000 | HTTP 服务端口 |
| `ENABLE_MQTT` | Boolean | false | 是否启用 MQTT 服务 |
| `MQTT_BROKER_URL` | String | mqtt://localhost:1883 | MQTT Broker 地址 |
| `MQTT_CLIENT_ID` | String | iot-telemetry-api | MQTT 客户端 ID |
| `MQTT_USERNAME` | String | - | MQTT 用户名（可选） |
| `MQTT_PASSWORD` | String | - | MQTT 密码（可选） |
| `MQTT_TOPICS` | String | devices/+/telemetry | 订阅的主题，多个用逗号分隔 |
| `ENABLE_TIMESERIES` | Boolean | false | 是否启用时序存储服务 |
| `TIMESERIES_TYPE` | String | influxdb | 时序数据库类型 (influxdb/timescaledb/prometheus) |
| `TIMESERIES_URL` | String | http://localhost:8086 | 时序数据库地址 |
| `TIMESERIES_ORG` | String | - | InfluxDB 组织名 |
| `TIMESERIES_BUCKET` | String | - | InfluxDB Bucket 名 |
| `TIMESERIES_TOKEN` | String | - | InfluxDB Token |
| `NOTIFICATION_WEBHOOK_URL` | String | - | 告警通知 Webhook 地址 |
| `NOTIFICATION_DUPLICATE_STRATEGY` | String | ALWAYS_NOTIFY | 重复告警通知策略 |
| `NOTIFICATION_DUPLICATE_WINDOW_MINUTES` | Number | 60 | 重复告警时间窗口（分钟） |
| `NOTIFICATION_ENABLED_CHANNELS` | String | - | 指定启用的通知通道，多个用逗号分隔 |
| `NOTIFICATION_EMAIL_*` | String | - | 邮件通知配置 |
| `NOTIFICATION_SMS_*` | String | - | 短信通知配置 |
| `NOTIFICATION_DINGTALK_*` | String | - | 钉钉机器人配置 |
| `NOTIFICATION_WECHAT_*` | String | - | 企业微信机器人配置 |
| `NOTIFICATION_FEISHU_*` | String | - | 飞书机器人配置 |

### 3. 初始化数据库

```bash
# 生成 Prisma 客户端
npx prisma generate

# 运行数据库迁移
npx prisma migrate dev
```

### 4. 启动服务

#### 开发模式（带热重载）

```bash
npm run dev
```

#### 生产模式

```bash
npm run build
npm start
```

服务启动后访问：`http://localhost:18044`

### 5. 运行测试

```bash
# 运行所有测试
npm test

# 运行测试并监听文件变化
npm run test:watch

# 运行测试并生成覆盖率报告
npm run test:coverage
```

## API 端点

### 健康检查

| 端点 | 方法 | 描述 |
|------|------|------|
| `/health` | GET | 服务健康检查 |

### 设备管理

| 端点 | 方法 | 描述 |
|------|------|------|
| `/api/devices` | POST | 注册新设备 |
| `/api/devices` | GET | 获取设备列表 |
| `/api/devices/:id` | GET | 获取设备详情 |
| `/api/devices/code/:deviceCode` | GET | 通过设备编号获取设备 |
| `/api/devices/:id/status` | GET | 获取设备状态（含最近遥测） |
| `/api/devices/:id/disable` | POST | 禁用设备 |
| `/api/devices/:id/enable` | POST | 启用设备 |

### 遥测数据

| 端点 | 方法 | 描述 |
|------|------|------|
| `/api/telemetry` | POST | 上报单条遥测数据 |
| `/api/telemetry/batch` | POST | 批量上报遥测数据 |
| `/api/telemetry/device/:deviceId` | GET | 获取设备遥测历史 |
| `/api/telemetry/device/:deviceId/latest` | GET | 获取设备最新遥测 |

### 规则管理

| 端点 | 方法 | 描述 |
|------|------|------|
| `/api/rules/device/:deviceId` | POST | 为设备创建规则 |
| `/api/rules/device/:deviceId` | GET | 获取设备规则列表 |
| `/api/rules/:ruleId` | PUT | 更新规则 |
| `/api/rules/:ruleId` | DELETE | 删除规则 |

### 告警管理

| 端点 | 方法 | 描述 |
|------|------|------|
| `/api/alerts` | GET | 获取所有活动告警 |
| `/api/alerts/device/:deviceId` | GET | 获取设备告警列表 |
| `/api/alerts/:alertId` | GET | 获取告警详情 |
| `/api/alerts/:alertId/resolve` | POST | 标记告警为已解决 |
| `/api/alerts/:alertId/notifications` | GET | 获取告警的通知历史和摘要 |
| `/api/alerts/notifications/history` | GET | 获取所有通知历史记录 |

## API 示例请求

### 1. 注册设备

**请求:**
```bash
curl -X POST http://localhost:18044/api/devices \
  -H "Content-Type: application/json" \
  -d '{
    "deviceCode": "TEMP-SENSOR-001",
    "name": "温度传感器一号",
    "type": "temperature_sensor"
  }'
```

**响应:**
```json
{
  "id": "uuid",
  "deviceCode": "TEMP-SENSOR-001",
  "name": "温度传感器一号",
  "type": "temperature_sensor",
  "status": "ACTIVE",
  "lastReportedAt": null,
  "createdAt": "2026-04-29T00:00:00.000Z",
  "updatedAt": "2026-04-29T00:00:00.000Z"
}
```

### 2. 创建设备规则

**请求:**
```bash
curl -X POST http://localhost:18044/api/rules/device/{deviceId} \
  -H "Content-Type: application/json" \
  -d '{
    "name": "温度过高告警",
    "field": "TEMPERATURE",
    "operator": "GREATER_THAN",
    "threshold": 40,
    "enabled": true
  }'
```

**响应:**
```json
{
  "id": "uuid",
  "deviceId": "device-uuid",
  "name": "温度过高告警",
  "field": "TEMPERATURE",
  "operator": "GREATER_THAN",
  "threshold": 40,
  "enabled": true,
  "createdAt": "2026-04-29T00:00:00.000Z",
  "updatedAt": "2026-04-29T00:00:00.000Z"
}
```

### 3. 上报单条遥测数据

**请求:**
```bash
curl -X POST http://localhost:18044/api/telemetry \
  -H "Content-Type: application/json" \
  -d '{
    "deviceCode": "TEMP-SENSOR-001",
    "temperature": 45.2,
    "humidity": 55,
    "battery": 75,
    "customAttributes": {
      "location": "room-1",
      "floor": 3
    }
  }'
```

**响应 (规则命中时，已配置通知通道):**
```json
{
  "success": true,
  "telemetry": {
    "id": "uuid",
    "deviceId": "device-uuid",
    "temperature": 45.2,
    "humidity": 55,
    "battery": 75,
    "customAttributes": "{\"location\":\"room-1\",\"floor\":3}",
    "reportedAt": "2026-04-29T00:00:00.000Z",
    "createdAt": "2026-04-29T00:00:00.000Z"
  },
  "ruleMatches": [
    {
      "ruleId": "rule-uuid",
      "ruleName": "温度过高告警",
      "field": "TEMPERATURE",
      "operator": "GREATER_THAN",
      "threshold": 40,
      "actualValue": 45.2,
      "message": "温度 异常: 45.2 大于 40"
    }
  ],
  "alertsCount": 1,
  "alertsWithNotifications": [
    {
      "alertId": "alert-uuid",
      "ruleId": "rule-uuid",
      "ruleName": "温度过高告警",
      "message": "温度 异常: 45.2 大于 40",
      "notificationSummary": {
        "totalChannels": 2,
        "sentCount": 1,
        "failedCount": 1,
        "skippedCount": 0,
        "results": [
          {
            "success": true,
            "channel": "webhook",
            "message": "Webhook 通知已发送到 https://example.com/webhook",
            "logId": "log-uuid-1"
          },
          {
            "success": false,
            "channel": "email",
            "error": "SMTP 连接超时",
            "logId": "log-uuid-2"
          }
        ]
      }
    }
  ]
}
```

**响应 (规则命中时，未配置通知通道):**
```json
{
  "success": true,
  "telemetry": {
    "id": "uuid",
    "deviceId": "device-uuid",
    "temperature": 45.2,
    "humidity": 55,
    "battery": 75,
    "customAttributes": "{\"location\":\"room-1\",\"floor\":3}",
    "reportedAt": "2026-04-29T00:00:00.000Z",
    "createdAt": "2026-04-29T00:00:00.000Z"
  },
  "ruleMatches": [
    {
      "ruleId": "rule-uuid",
      "ruleName": "温度过高告警",
      "field": "TEMPERATURE",
      "operator": "GREATER_THAN",
      "threshold": 40,
      "actualValue": 45.2,
      "message": "温度 异常: 45.2 大于 40"
    }
  ],
  "alertsCount": 1,
  "alertsWithNotifications": [
    {
      "alertId": "alert-uuid",
      "ruleId": "rule-uuid",
      "ruleName": "温度过高告警",
      "message": "温度 异常: 45.2 大于 40"
    }
  ]
}
```

### 4. 批量上报遥测数据

**请求:**
```bash
curl -X POST http://localhost:18044/api/telemetry/batch \
  -H "Content-Type: application/json" \
  -d '{
    "deviceCode": "TEMP-SENSOR-001",
    "records": [
      {
        "temperature": 25.5,
        "humidity": 60,
        "battery": 85,
        "reportedAt": "2026-04-29T10:00:00.000Z"
      },
      {
        "temperature": 26.2,
        "humidity": 58,
        "battery": 84,
        "reportedAt": "2026-04-29T10:05:00.000Z"
      },
      {
        "temperature": 45.0,
        "humidity": 55,
        "battery": 83,
        "reportedAt": "2026-04-29T10:10:00.000Z"
      }
    ]
  }'
```

**响应:**
```json
{
  "success": true,
  "total": 3,
  "successCount": 3,
  "failCount": 0,
  "results": [
    {
      "temperature": 25.5,
      "success": true,
      "ruleMatches": [],
      "alertsCount": 0
    },
    {
      "temperature": 26.2,
      "success": true,
      "ruleMatches": [],
      "alertsCount": 0
    },
    {
      "temperature": 45.0,
      "success": true,
      "ruleMatches": [
        {
          "ruleId": "rule-uuid",
          "ruleName": "温度过高告警",
          "field": "TEMPERATURE",
          "operator": "GREATER_THAN",
          "threshold": 40,
          "actualValue": 45,
          "message": "温度 异常: 45 大于 40"
        }
      ],
      "alertsCount": 1
    }
  ]
}
```

### 5. 禁用设备

**请求:**
```bash
curl -X POST http://localhost:18044/api/devices/{deviceId}/disable
```

**响应:**
```json
{
  "id": "device-uuid",
  "deviceCode": "TEMP-SENSOR-001",
  "name": "温度传感器一号",
  "type": "temperature_sensor",
  "status": "DISABLED",
  "lastReportedAt": "2026-04-29T00:00:00.000Z",
  "createdAt": "2026-04-29T00:00:00.000Z",
  "updatedAt": "2026-04-29T00:01:00.000Z"
}
```

### 6. 禁用设备后上报（会被拦截）

**请求:**
```bash
curl -X POST http://localhost:18044/api/telemetry \
  -H "Content-Type: application/json" \
  -d '{
    "deviceCode": "TEMP-SENSOR-001",
    "temperature": 25.0,
    "humidity": 50,
    "battery": 80
  }'
```

**响应:**
```json
{
  "error": "设备 TEMP-SENSOR-001 已被禁用，无法上报数据"
}
```

### 7. 获取设备状态（含最近遥测）

**请求:**
```bash
curl http://localhost:18044/api/devices/{deviceId}/status
```

**响应:**
```json
{
  "id": "device-uuid",
  "deviceCode": "TEMP-SENSOR-001",
  "name": "温度传感器一号",
  "type": "temperature_sensor",
  "status": "ACTIVE",
  "lastReportedAt": "2026-04-29T00:00:00.000Z",
  "lastTelemetry": {
    "temperature": 45.2,
    "humidity": 55,
    "battery": 75,
    "customAttributes": {
      "location": "room-1",
      "floor": 3
    },
    "reportedAt": "2026-04-29T00:00:00.000Z"
  }
}
```

### 8. 获取设备告警列表

**请求:**
```bash
curl http://localhost:18044/api/alerts/device/{deviceId}
```

**响应:**
```json
[
  {
    "id": "alert-uuid",
    "deviceId": "device-uuid",
    "ruleId": "rule-uuid",
    "telemetryRecordId": "telemetry-uuid",
    "message": "温度 异常: 45.2 大于 40",
    "status": "ACTIVE",
    "triggeredAt": "2026-04-29T00:00:00.000Z",
    "resolvedAt": null,
    "createdAt": "2026-04-29T00:00:00.000Z",
    "rule": {
      "id": "rule-uuid",
      "deviceId": "device-uuid",
      "name": "温度过高告警",
      "field": "TEMPERATURE",
      "operator": "GREATER_THAN",
      "threshold": 40,
      "enabled": true,
      "createdAt": "2026-04-29T00:00:00.000Z",
      "updatedAt": "2026-04-29T00:00:00.000Z"
    },
    "telemetryRecord": {
      "id": "telemetry-uuid",
      "deviceId": "device-uuid",
      "temperature": 45.2,
      "humidity": 55,
      "battery": 75,
      "customAttributes": "{\"location\":\"room-1\",\"floor\":3}",
      "reportedAt": "2026-04-29T00:00:00.000Z",
      "createdAt": "2026-04-29T00:00:00.000Z"
    }
  }
]
```

### 9. 解决告警

**请求:**
```bash
curl -X POST http://localhost:18044/api/alerts/{alertId}/resolve \
  -H "Content-Type: application/json" \
  -d '{
    "resolvedBy": "admin",
    "resolutionNote": "已排查并修复温度异常问题"
  }'
```

**响应:**
```json
{
  "id": "alert-uuid",
  "deviceId": "device-uuid",
  "ruleId": "rule-uuid",
  "telemetryRecordId": "telemetry-uuid",
  "message": "温度 异常: 45.2 大于 40",
  "status": "RESOLVED",
  "triggeredAt": "2026-04-29T00:00:00.000Z",
  "resolvedAt": "2026-04-29T00:02:00.000Z",
  "createdAt": "2026-04-29T00:00:00.000Z"
}
```

### 10. 获取告警详情（含通知信息）

**请求 (不带通知信息):**
```bash
curl http://localhost:18044/api/alerts/{alertId}
```

**请求 (带通知信息):**
```bash
curl http://localhost:18044/api/alerts/{alertId}?includeNotifications=true
```

**响应 (带通知信息):**
```json
{
  "id": "alert-uuid",
  "deviceId": "device-uuid",
  "ruleId": "rule-uuid",
  "telemetryRecordId": "telemetry-uuid",
  "message": "温度 异常: 45.2 大于 40",
  "status": "ACTIVE",
  "triggeredAt": "2026-04-29T00:00:00.000Z",
  "resolvedAt": null,
  "resolvedBy": null,
  "resolutionNote": null,
  "createdAt": "2026-04-29T00:00:00.000Z",
  "notifications": [
    {
      "id": "log-uuid-1",
      "alertId": "alert-uuid",
      "channel": "webhook",
      "status": "SENT",
      "message": "Webhook 通知已发送到 https://example.com/webhook",
      "errorMessage": null,
      "sentAt": "2026-04-29T00:00:01.000Z",
      "createdAt": "2026-04-29T00:00:01.000Z",
      "updatedAt": "2026-04-29T00:00:01.000Z"
    },
    {
      "id": "log-uuid-2",
      "alertId": "alert-uuid",
      "channel": "email",
      "status": "FAILED",
      "message": null,
      "errorMessage": "SMTP 连接超时",
      "sentAt": null,
      "createdAt": "2026-04-29T00:00:01.000Z",
      "updatedAt": "2026-04-29T00:00:02.000Z"
    }
  ],
  "notificationSummary": {
    "totalChannels": 2,
    "sentCount": 1,
    "failedCount": 1,
    "skippedCount": 0,
    "results": [
      {
        "success": true,
        "channel": "webhook",
        "message": "Webhook 通知已发送到 https://example.com/webhook",
        "logId": "log-uuid-1"
      },
      {
        "success": false,
        "channel": "email",
        "error": "SMTP 连接超时",
        "logId": "log-uuid-2"
      }
    ]
  }
}
```

### 11. 获取告警的通知历史和摘要

**请求:**
```bash
curl http://localhost:18044/api/alerts/{alertId}/notifications
```

**响应:**
```json
{
  "logs": [
    {
      "id": "log-uuid-1",
      "alertId": "alert-uuid",
      "channel": "webhook",
      "status": "SENT",
      "message": "Webhook 通知已发送",
      "errorMessage": null,
      "sentAt": "2026-04-29T00:00:01.000Z",
      "createdAt": "2026-04-29T00:00:01.000Z",
      "updatedAt": "2026-04-29T00:00:01.000Z"
    }
  ],
  "summary": {
    "totalChannels": 1,
    "sentCount": 1,
    "failedCount": 0,
    "skippedCount": 0,
    "results": [
      {
        "success": true,
        "channel": "webhook",
        "message": "Webhook 通知已发送",
        "logId": "log-uuid-1"
      }
    ]
  }
}
```

### 12. 查询所有通知历史

**请求 (获取所有通知历史):**
```bash
curl http://localhost:18044/api/alerts/notifications/history
```

**请求 (按条件过滤):**
```bash
# 按告警 ID 过滤
curl "http://localhost:18044/api/alerts/notifications/history?alertId={alertId}"

# 按通道过滤
curl "http://localhost:18044/api/alerts/notifications/history?channel=webhook"

# 按状态过滤 (PENDING/SENT/FAILED/SKIPPED)
curl "http://localhost:18044/api/alerts/notifications/history?status=FAILED"

# 按时间范围过滤
curl "http://localhost:18044/api/alerts/notifications/history?startTime=2026-04-28T00:00:00.000Z&endTime=2026-04-29T00:00:00.000Z"

# 组合过滤
curl "http://localhost:18044/api/alerts/notifications/history?channel=webhook&status=FAILED&startTime=2026-04-28T00:00:00.000Z"
```

**响应:**
```json
[
  {
    "id": "log-uuid-1",
    "alertId": "alert-uuid-1",
    "channel": "webhook",
    "status": "SENT",
    "message": "Webhook 通知已发送",
    "errorMessage": null,
    "sentAt": "2026-04-29T00:00:01.000Z",
    "createdAt": "2026-04-29T00:00:01.000Z",
    "updatedAt": "2026-04-29T00:00:01.000Z",
    "alert": {
      "id": "alert-uuid-1",
      "message": "温度 异常: 45.2 大于 40",
      "status": "ACTIVE",
      "device": {
        "id": "device-uuid",
        "deviceCode": "TEMP-SENSOR-001",
        "name": "温度传感器一号"
      },
      "rule": {
        "id": "rule-uuid",
        "name": "温度过高告警"
      }
    }
  },
  {
    "id": "log-uuid-2",
    "alertId": "alert-uuid-2",
    "channel": "email",
    "status": "FAILED",
    "message": null,
    "errorMessage": "SMTP 连接超时",
    "sentAt": null,
    "createdAt": "2026-04-29T00:05:00.000Z",
    "updatedAt": "2026-04-29T00:05:01.000Z",
    "alert": {
      "id": "alert-uuid-2",
      "message": "电量过低: 10 小于 20",
      "status": "ACTIVE",
      "device": {
        "id": "device-uuid",
        "deviceCode": "TEMP-SENSOR-001",
        "name": "温度传感器一号"
      },
      "rule": {
        "id": "rule-uuid-2",
        "name": "电量过低告警"
      }
    }
  }
]
```

## 数据模型

### Device (设备表)

| 字段 | 类型 | 描述 |
|------|------|------|
| id | String | 主键 UUID |
| deviceCode | String | 设备编号（唯一） |
| name | String | 设备名称 |
| type | String | 设备类型 |
| status | String | 状态 (ACTIVE/DISABLED) |
| lastReportedAt | DateTime | 最后上报时间 |
| createdAt | DateTime | 创建时间 |
| updatedAt | DateTime | 更新时间 |

### TelemetryRecord (遥测记录表)

| 字段 | 类型 | 描述 |
|------|------|------|
| id | String | 主键 UUID |
| deviceId | String | 设备外键 |
| temperature | Float | 温度 |
| humidity | Float | 湿度 |
| battery | Float | 电量 |
| customAttributes | String | 自定义属性 (JSON 字符串) |
| reportedAt | DateTime | 上报时间 |
| createdAt | DateTime | 创建时间 |

### DeviceRule (规则表)

| 字段 | 类型 | 描述 |
|------|------|------|
| id | String | 主键 UUID |
| deviceId | String | 设备外键 |
| name | String | 规则名称 |
| field | String | 规则字段 |
| operator | String | 比较操作符 |
| threshold | Float | 阈值 |
| enabled | Boolean | 是否启用 |
| createdAt | DateTime | 创建时间 |
| updatedAt | DateTime | 更新时间 |

### DeviceAlert (告警表)

| 字段 | 类型 | 描述 |
|------|------|------|
| id | String | 主键 UUID |
| deviceId | String | 设备外键 |
| ruleId | String | 规则外键 |
| telemetryRecordId | String | 遥测记录外键 |
| message | String | 告警消息 |
| status | String | 状态 (ACTIVE/RESOLVED) |
| triggeredAt | DateTime | 触发时间 |
| resolvedAt | DateTime | 解决时间 |
| createdAt | DateTime | 创建时间 |

## 枚举定义

### DeviceStatus (设备状态)

```typescript
enum DeviceStatus {
  ACTIVE = 'ACTIVE',      // 启用
  DISABLED = 'DISABLED',  // 禁用
}
```

### RuleField (规则字段)

```typescript
enum RuleField {
  TEMPERATURE = 'TEMPERATURE',  // 温度
  HUMIDITY = 'HUMIDITY',        // 湿度
  BATTERY = 'BATTERY',          // 电量
}
```

### RuleOperator (比较操作符)

```typescript
enum RuleOperator {
  GREATER_THAN = 'GREATER_THAN',              // 大于
  GREATER_THAN_OR_EQUAL = 'GREATER_THAN_OR_EQUAL', // 大于等于
  LESS_THAN = 'LESS_THAN',                     // 小于
  LESS_THAN_OR_EQUAL = 'LESS_THAN_OR_EQUAL',  // 小于等于
  EQUAL = 'EQUAL',                             // 等于
  NOT_EQUAL = 'NOT_EQUAL',                     // 不等于
}
```

### AlertStatus (告警状态)

```typescript
enum AlertStatus {
  ACTIVE = 'ACTIVE',      // 活动告警
  RESOLVED = 'RESOLVED',  // 已解决
}
```

## 告警通知模块说明

### 1. 通知服务 (`src/services/notificationService.ts`)

**已实现**的告警通知模块，支持多渠道告警通知，并已集成到告警生成链路中。

**支持的通知方式:**
- Webhook 回调
- 邮件通知
- 短信通知（阿里云/腾讯云/华为云/自定义）
- 钉钉机器人
- 企业微信机器人
- 飞书机器人

**核心特性:**

1. **多通道管理**
   - 支持动态注册/注销通知通道
   - 支持启用/禁用单个通道
   - 支持通过配置指定启用的通道子集

2. **通知结果持久化**
   - 每次通知发送结果都会记录到 `AlertNotificationLog` 表
   - 支持查询通知历史和统计摘要
   - 记录成功消息和错误详情

3. **重复告警策略**

   支持三种重复告警通知策略，通过 `NOTIFICATION_DUPLICATE_STRATEGY` 环境变量配置：

   | 策略 | 描述 |
   |------|------|
   | `ALWAYS_NOTIFY` | 每次创建告警都发送通知（默认） |
   | `SKIP_IF_EXISTS` | 如果存在已发送过通知的活动告警，跳过重发 |
   | `SKIP_WITHIN_WINDOW` | 在指定时间窗口内已发送过通知，跳过重发 |

   当使用 `SKIP_WITHIN_WINDOW` 策略时，可通过 `NOTIFICATION_DUPLICATE_WINDOW_MINUTES` 配置时间窗口（默认 60 分钟）。

4. **优雅降级**
   - 未配置任何通知通道时，系统仍能正常创建告警
   - 通知发送失败不会影响告警的创建
   - 部分通道失败会正确记录状态，不影响其他通道

**使用方式:**

```typescript
import { notificationService, NotificationService } from './services/notificationService';
import { DuplicateAlertStrategy } from './types';

// 配置通知服务
notificationService.updateConfig({
  duplicateStrategy: DuplicateAlertStrategy.SKIP_WITHIN_WINDOW,
  duplicateWindowMinutes: 30,
});

// 注册通知通道
notificationService.registerChannel('webhook', {
  url: 'https://api.example.com/alerts',
  method: 'POST',
  timeout: 5000,
});

notificationService.registerChannel('email', {
  smtpHost: 'smtp.example.com',
  smtpPort: 587,
  username: 'alerts@example.com',
  password: 'password',
  from: 'alerts@example.com',
  to: ['admin@example.com'],
});

// 发送告警通知
const summary = await notificationService.sendAlertNotification(alert);
console.log(`发送结果: 成功 ${summary.sentCount}，失败 ${summary.failedCount}`);

// 查询通知历史
const logs = await notificationService.getNotificationLogsByAlertId(alert.id);

// 获取通知摘要
const notificationSummary = await notificationService.getNotificationSummaryByAlertId(alert.id);
```

### 2. 预留模块说明

#### MQTT 接入模块 (`src/mqtt/`)

为后续接入 MQTT 协议预留的模块结构。

**功能说明:**
- 连接 MQTT Broker
- 订阅设备遥测主题
- 处理 MQTT 消息并转发到遥测服务

#### 批量上报模块

已集成到遥测服务和路由中。

**API 端点:** `POST /api/telemetry/batch`

**特性:**
- 支持单设备多条遥测记录上报
- 每条记录独立处理规则匹配和告警生成
- 返回详细的处理结果（包含成功/失败状态、规则匹配情况）

### 4. 时序存储模块 (`src/services/timeseriesService.ts`)

为后续高性能时序数据库预留的模块结构。

**支持的时序数据库 (预留):**
- InfluxDB
- TimescaleDB
- Prometheus

**使用方式 (预留):**

```typescript
// 创建时序存储服务
const timeseriesService = new TimeseriesService({
  type: 'influxdb',
  url: 'http://localhost:8086',
  org: 'my-org',
  bucket: 'iot-telemetry',
  token: 'my-token',
});

// 写入遥测数据
await timeseriesService.writeTelemetry(deviceId, telemetry);

// 查询历史数据
const data = await timeseriesService.queryTelemetry(deviceId, {
  startTime: new Date(Date.now() - 24 * 60 * 60 * 1000),
  endTime: new Date(),
  field: 'temperature',
});
```

## 架构设计

### 模块化架构

系统采用分层架构设计，各模块职责清晰：

```
┌─────────────────────────────────────────────────────────────┐
│                         API 层 (Fastify)                      │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐     │
│  │ 设备路由  │ │ 遥测路由  │ │ 规则路由  │ │ 告警路由  │     │
│  └──────────┘ └──────────┘ └──────────┘ └──────────┘     │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                        服务层 (Services)                      │
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────┐       │
│  │ DeviceService│ │TelemetryServ │ │RuleEngineServ│       │
│  │  (设备管理)   │ │   ice        │ │   ice        │       │
│  │              │ │  (遥测处理)   │ │  (规则引擎)   │       │
│  └──────────────┘ └──────────────┘ └──────────────┘       │
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────┐       │
│  │ AlertService │ │Notification  │ │TimeseriesSer │       │
│  │  (告警管理)   │ │   Service    │ │   vice       │       │
│  │              │ │  (通知预留)   │ │  (时序预留)   │       │
│  └──────────────┘ └──────────────┘ └──────────────┘       │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                        数据层 (Prisma)                        │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐     │
│  │  Device  │ │Telemetry │ │DeviceRule│ │DeviceAlert│     │
│  │  (设备)   │ │ Record   │ │  (规则)   │ │  (告警)   │     │
│  └──────────┘ └──────────┘ └──────────┘ └──────────┘     │
│                        │
│                        ▼
│                  ┌──────────────┐
│                  │   SQLite     │
│                  │  (关系数据库) │
│                  └──────────────┘
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                      预留接入层 (Reserved)                    │
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────┐       │
│  │  MQTT 接入   │ │  Webhook 通知 │ │  时序数据库   │       │
│  │  (预留)      │ │  (预留)       │ │  (预留)       │       │
│  └──────────────┘ └──────────────┘ └──────────────┘       │
└─────────────────────────────────────────────────────────────┘
```

### 核心服务职责

1. **DeviceService (设备管理服务)**
   - 设备注册、启用、禁用
   - 设备状态查询
   - 更新设备最后上报时间

2. **TelemetryService (遥测处理服务)**
   - 单条/批量遥测数据处理
   - 协调规则匹配和告警生成
   - 遥测历史查询

3. **RuleEngineService (规则引擎服务)**
   - 规则配置管理
   - 遥测数据规则匹配
   - 支持多种比较操作符

4. **AlertService (告警管理服务)**
   - 告警创建和解决
   - 告警查询

5. **NotificationService (通知服务 - 预留)**
   - 多渠道告警通知
   - Webhook 回调

6. **TimeseriesService (时序服务 - 预留)**
   - 高性能时序数据存储
   - 时序数据查询和聚合

## 测试覆盖

项目包含完整的单元测试，覆盖所有核心功能：

```
Test Files  2 passed
     Tests  28 passed
```

### 测试用例列表

**设备服务测试 (14 个):**
- 创建设备（成功场景）
- 创建设备（编号重复失败）
- 通过编号查找设备（存在）
- 通过编号查找设备（不存在）
- 通过 ID 查找设备（存在）
- 通过 ID 查找设备（不存在）
- 更新最后上报时间
- 禁用设备
- 启用设备
- 获取设备状态（有遥测）
- 获取设备状态（无遥测）
- 获取设备状态（设备不存在）
- 获取设备列表（有设备）
- 获取设备列表（无设备）

**遥测服务测试 (14 个):**
- 成功上报遥测数据并更新设备最后上报时间
- 设备不存在时抛出错误
- 设备被禁用时抛出错误
- 遥测数据命中规则时生成告警
- 遥测数据命中多个规则时生成多个告警
- 规则被禁用时不触发告警
- 支持所有比较操作符（大于等于、小于等于、等于、不等于）
- 获取遥测历史记录
- 支持分页和时间范围过滤
- 获取最新遥测（有数据）
- 获取最新遥测（无数据）

## 命令速查

| 命令 | 描述 |
|------|------|
| `npm install` | 安装依赖 |
| `npm run dev` | 启动开发服务器 |
| `npm run build` | 编译 TypeScript |
| `npm start` | 启动生产服务器 |
| `npm test` | 运行所有测试 |
| `npm run test:watch` | 运行测试（监听模式） |
| `npm run test:coverage` | 运行测试并生成覆盖率报告 |
| `npx prisma generate` | 生成 Prisma 客户端 |
| `npx prisma migrate dev` | 运行开发环境迁移 |
| `npx prisma studio` | 启动 Prisma 数据库管理界面 |

## 注意事项

1. **SQLite 兼容性**: 由于 SQLite 不支持枚举和 JSON 类型，本项目使用 String 类型存储枚举值，并在代码层面进行验证。

2. **测试隔离**: 测试使用 `beforeEach` 钩子清理数据库，确保测试之间相互独立。

3. **预留模块**: MQTT 接入、告警通知、时序存储模块当前为预留结构，可根据实际需求进行扩展。

4. **批量上报**: 批量上报接口支持单设备多条记录上报，每条记录独立处理规则匹配和告警生成。

## 许可证

MIT License
