import { MQTTConfig, TelemetryData } from '../types';
import { telemetryService } from '../services/telemetryService';

export type MQTTMessageHandler = (topic: string, message: unknown) => void;

export interface MQTTClientEvents {
  connect: () => void;
  disconnect: () => void;
  error: (error: Error) => void;
  message: (topic: string, message: unknown) => void;
}

export class MQTTClient {
  private config: MQTTConfig;
  private connected: boolean = false;
  private eventHandlers: Partial<MQTTClientEvents> = {};
  private subscriptions: Set<string> = new Set();

  constructor(config: MQTTConfig) {
    this.config = {
      clientId: config.clientId || `iot-telemetry-api-${Date.now()}`,
      ...config,
    };
  }

  async connect(): Promise<void> {
    console.log(`[MQTT] 连接到 Broker: ${this.config.brokerUrl}`);
    console.log(`[MQTT] 客户端ID: ${this.config.clientId}`);

    this.connected = true;
    this.eventHandlers.connect?.();

    if (this.config.topics && this.config.topics.length > 0) {
      for (const topic of this.config.topics) {
        await this.subscribe(topic);
      }
    }

    console.log('[MQTT] 连接成功');
  }

  async disconnect(): Promise<void> {
    console.log('[MQTT] 断开连接...');
    this.connected = false;
    this.eventHandlers.disconnect?.();
    console.log('[MQTT] 已断开连接');
  }

  async subscribe(topic: string): Promise<void> {
    if (this.subscriptions.has(topic)) {
      console.log(`[MQTT] 已订阅主题: ${topic}`);
      return;
    }

    this.subscriptions.add(topic);
    console.log(`[MQTT] 订阅主题: ${topic}`);
  }

  async unsubscribe(topic: string): Promise<void> {
    if (this.subscriptions.delete(topic)) {
      console.log(`[MQTT] 取消订阅主题: ${topic}`);
    }
  }

  async publish(topic: string, message: unknown): Promise<void> {
    if (!this.connected) {
      throw new Error('MQTT 客户端未连接');
    }

    console.log(`[MQTT] 发布消息到 ${topic}:`, message);
    this.eventHandlers.message?.(topic, message);
  }

  on<K extends keyof MQTTClientEvents>(event: K, handler: MQTTClientEvents[K]): void {
    this.eventHandlers[event] = handler;
  }

  isConnected(): boolean {
    return this.connected;
  }

  getSubscriptions(): string[] {
    return Array.from(this.subscriptions);
  }

  handleTelemetryMessage(topic: string, payload: unknown): void {
    console.log(`[MQTT] 处理遥测消息: ${topic}`);

    try {
      if (typeof payload !== 'object' || payload === null) {
        console.error('[MQTT] 无效的消息格式');
        return;
      }

      const message = payload as Record<string, unknown>;

      const deviceCode = message.deviceCode as string;
      if (!deviceCode) {
        console.error('[MQTT] 消息缺少 deviceCode');
        return;
      }

      const telemetry: TelemetryData = {
        temperature: message.temperature as number,
        humidity: message.humidity as number,
        battery: message.battery as number,
        customAttributes: message.customAttributes as Record<string, unknown>,
        reportedAt: message.reportedAt
          ? new Date(message.reportedAt as string)
          : undefined,
      };

      telemetryService.processTelemetry(deviceCode, telemetry)
        .then((result) => {
          console.log(`[MQTT] 遥测处理成功: ${deviceCode}`, {
            ruleMatches: result.ruleMatches.length,
            alertsCount: result.alertsCount,
          });
        })
        .catch((error) => {
          console.error(`[MQTT] 遥测处理失败: ${deviceCode}`, error);
        });
    } catch (error) {
      console.error('[MQTT] 消息解析失败:', error);
    }
  }
}

export function createMQTTClient(config: MQTTConfig): MQTTClient {
  return new MQTTClient(config);
}

let mqttClient: MQTTClient | null = null;

export async function startMQTTService(config?: MQTTConfig): Promise<MQTTClient> {
  if (mqttClient) {
    return mqttClient;
  }

  const defaultConfig: MQTTConfig = config || {
    brokerUrl: process.env.MQTT_BROKER_URL || 'mqtt://localhost:1883',
    clientId: process.env.MQTT_CLIENT_ID,
    username: process.env.MQTT_USERNAME,
    password: process.env.MQTT_PASSWORD,
    topics: (process.env.MQTT_TOPICS || 'devices/+/telemetry').split(','),
  };

  mqttClient = new MQTTClient(defaultConfig);

  mqttClient.on('connect', () => {
    console.log('[MQTT Service] 已连接到 MQTT Broker');
  });

  mqttClient.on('disconnect', () => {
    console.log('[MQTT Service] 已从 MQTT Broker 断开');
  });

  mqttClient.on('error', (error) => {
    console.error('[MQTT Service] 错误:', error);
  });

  mqttClient.on('message', (topic, message) => {
    mqttClient?.handleTelemetryMessage(topic, message);
  });

  await mqttClient.connect();
  return mqttClient;
}

export async function stopMQTTService(): Promise<void> {
  if (mqttClient) {
    await mqttClient.disconnect();
    mqttClient = null;
  }
}

export function getMQTTClient(): MQTTClient | null {
  return mqttClient;
}
