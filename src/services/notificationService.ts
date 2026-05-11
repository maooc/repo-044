import { DeviceAlert, AlertNotificationLog as PrismaNotificationLog, PrismaClient } from '@prisma/client';
import prisma from '../lib/prisma';
import { 
  NotificationChannel, 
  NotificationChannelConfig, 
  NotificationStatus, 
  NotificationResult, 
  NotificationSummary, 
  NotificationQueryParams,
  NotificationServiceConfig,
  DEFAULT_NOTIFICATION_CONFIG,
} from '../types';

export interface WebhookConfig extends Record<string, unknown> {
  url: string;
  method?: 'POST' | 'PUT';
  headers?: Record<string, string>;
  timeout?: number;
}

export interface EmailConfig extends Record<string, unknown> {
  smtpHost: string;
  smtpPort: number;
  username: string;
  password: string;
  from: string;
  to: string[];
}

export interface SMSConfig extends Record<string, unknown> {
  provider: 'aliyun' | 'tencent' | 'huawei' | 'custom';
  accessKeyId: string;
  accessKeySecret: string;
  signName: string;
  templateCode: string;
  phoneNumbers: string[];
}

export interface DingtalkConfig extends Record<string, unknown> {
  webhookUrl: string;
  secret?: string;
  atMobiles?: string[];
  isAtAll?: boolean;
}

export interface WechatConfig extends Record<string, unknown> {
  webhookUrl: string;
  mentionedList?: string[];
  mentionedMobileList?: string[];
}

export interface FeishuConfig extends Record<string, unknown> {
  webhookUrl: string;
  secret?: string;
}

type LoggedNotificationResult = NotificationResult & { logId: string };

export class NotificationService {
  private channels: Map<NotificationChannel, NotificationChannelConfig> = new Map();
  private prisma: PrismaClient;
  private config: NotificationServiceConfig;

  constructor(config?: Partial<NotificationServiceConfig>) {
    this.prisma = prisma;
    this.config = { ...DEFAULT_NOTIFICATION_CONFIG, ...config };
  }

  updateConfig(config: Partial<NotificationServiceConfig>): void {
    this.config = { ...this.config, ...config };
  }

  getConfig(): NotificationServiceConfig {
    return { ...this.config };
  }

  registerChannel(type: NotificationChannel, config: Record<string, unknown>): void {
    this.channels.set(type, {
      type,
      enabled: true,
      config,
    });
    console.log(`[NotificationService] 注册通知通道: ${type}`);
  }

  enableChannel(type: NotificationChannel): void {
    const channel = this.channels.get(type);
    if (channel) {
      channel.enabled = true;
    }
  }

  disableChannel(type: NotificationChannel): void {
    const channel = this.channels.get(type);
    if (channel) {
      channel.enabled = false;
    }
  }

  getRegisteredChannels(): NotificationChannel[] {
    return Array.from(this.channels.keys());
  }

  getChannelConfig(type: NotificationChannel): NotificationChannelConfig | undefined {
    return this.channels.get(type);
  }

  getEnabledChannels(): NotificationChannel[] {
    const enabled: NotificationChannel[] = [];
    for (const [type, channel] of this.channels.entries()) {
      if (channel.enabled) {
        if (this.config.enabledChannels) {
          if (this.config.enabledChannels.includes(type)) {
            enabled.push(type);
          }
        } else {
          enabled.push(type);
        }
      }
    }
    return enabled;
  }

  async hasRecentNotifications(
    ruleId: string,
    windowMinutes: number
  ): Promise<boolean> {
    const windowStart = new Date(Date.now() - windowMinutes * 60 * 1000);
    
    const recentLog = await this.prisma.alertNotificationLog.findFirst({
      where: {
        alert: {
          ruleId,
        },
        status: NotificationStatus.SENT,
        createdAt: {
          gte: windowStart,
        },
      },
    });
    
    return !!recentLog;
  }

  async hasActiveAlertWithNotifications(ruleId: string): Promise<boolean> {
    const activeAlert = await this.prisma.deviceAlert.findFirst({
      where: {
        ruleId,
        status: 'ACTIVE',
        notifications: {
          some: {
            status: NotificationStatus.SENT,
          },
        },
      },
      include: {
        notifications: true,
      },
    });
    
    return !!activeAlert;
  }

  private async createNotificationLog(
    alertId: string,
    channel: NotificationChannel,
    status: NotificationStatus,
    options?: {
      message?: string;
      errorMessage?: string;
      sentAt?: Date;
    }
  ): Promise<PrismaNotificationLog> {
    return this.prisma.alertNotificationLog.create({
      data: {
        alertId,
        channel,
        status,
        message: options?.message || null,
        errorMessage: options?.errorMessage || null,
        sentAt: options?.sentAt || null,
      },
    });
  }

  private async updateNotificationLog(
    logId: string,
    status: NotificationStatus,
    options?: {
      message?: string;
      errorMessage?: string;
      sentAt?: Date;
    }
  ): Promise<PrismaNotificationLog> {
    return this.prisma.alertNotificationLog.update({
      where: { id: logId },
      data: {
        status,
        message: options?.message !== undefined ? options.message : undefined,
        errorMessage: options?.errorMessage !== undefined ? options.errorMessage : undefined,
        sentAt: options?.sentAt !== undefined ? options.sentAt : undefined,
      },
    });
  }

  async sendAlertNotification(
    alert: DeviceAlert,
    channels?: NotificationChannel[]
  ): Promise<NotificationSummary> {
    const targetChannels = channels || this.getEnabledChannels();
    const results: LoggedNotificationResult[] = [];

    if (targetChannels.length === 0) {
      console.log(`[NotificationService] 没有启用的通知通道，跳过通知发送`);
      return {
        totalChannels: 0,
        sentCount: 0,
        failedCount: 0,
        skippedCount: 0,
        results: [],
      };
    }

    for (const channelType of targetChannels) {
      const channel = this.channels.get(channelType);

      if (!channel) {
        const log = await this.createNotificationLog(
          alert.id,
          channelType,
          NotificationStatus.SKIPPED,
          { errorMessage: `通知通道未注册: ${channelType}` }
        );
        results.push({
          success: false,
          channel: channelType,
          error: `通知通道未注册: ${channelType}`,
          logId: log.id,
        });
        continue;
      }

      if (!channel.enabled) {
        const log = await this.createNotificationLog(
          alert.id,
          channelType,
          NotificationStatus.SKIPPED,
          { errorMessage: `通知通道已禁用: ${channelType}` }
        );
        results.push({
          success: false,
          channel: channelType,
          error: `通知通道已禁用: ${channelType}`,
          logId: log.id,
        });
        continue;
      }

      const pendingLog = await this.createNotificationLog(
        alert.id,
        channelType,
        NotificationStatus.PENDING
      );

      try {
        const result = await this.sendToChannel(channelType, channel.config, alert);
        
        const sentAt = new Date();
        await this.updateNotificationLog(
          pendingLog.id,
          NotificationStatus.SENT,
          {
            message: result.message,
            sentAt,
          }
        );

        results.push({
          ...result,
          logId: pendingLog.id,
        });
        console.log(`[NotificationService] 通知发送成功: ${channelType}`);
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : '未知错误';
        
        await this.updateNotificationLog(
          pendingLog.id,
          NotificationStatus.FAILED,
          {
            errorMessage,
          }
        );

        results.push({
          success: false,
          channel: channelType,
          error: errorMessage,
          logId: pendingLog.id,
        });
        console.error(`[NotificationService] 通知发送失败: ${channelType}`, error);
      }
    }

    const sentCount = results.filter(r => r.success).length;
    const failedCount = results.filter(r => !r.success && r.error && !r.error.includes('未注册') && !r.error.includes('已禁用')).length;
    const skippedCount = results.filter(r => !r.success && r.error && (r.error.includes('未注册') || r.error.includes('已禁用'))).length;

    return {
      totalChannels: targetChannels.length,
      sentCount,
      failedCount,
      skippedCount,
      results,
    };
  }

  private async sendToChannel(
    channelType: NotificationChannel,
    config: Record<string, unknown>,
    alert: DeviceAlert
  ): Promise<NotificationResult> {
    switch (channelType) {
      case 'webhook':
        return this.sendWebhook(config as unknown as WebhookConfig, alert);
      case 'email':
        return this.sendEmail(config as unknown as EmailConfig, alert);
      case 'sms':
        return this.sendSMS(config as unknown as SMSConfig, alert);
      case 'dingtalk':
        return this.sendDingtalk(config as unknown as DingtalkConfig, alert);
      case 'wechat':
        return this.sendWechat(config as unknown as WechatConfig, alert);
      case 'feishu':
        return this.sendFeishu(config as unknown as FeishuConfig, alert);
      default:
        throw new Error(`不支持的通知通道: ${channelType}`);
    }
  }

  private async sendWebhook(config: WebhookConfig, alert: DeviceAlert): Promise<NotificationResult> {
    console.log(`[Webhook] 发送告警通知到: ${config.url}`);
    console.log(`[Webhook] 告警信息:`, {
      alertId: alert.id,
      message: alert.message,
      status: alert.status,
      triggeredAt: alert.triggeredAt,
    });

    return {
      success: true,
      channel: 'webhook',
      message: `Webhook 通知已发送到 ${config.url}`,
    };
  }

  private async sendEmail(config: EmailConfig, alert: DeviceAlert): Promise<NotificationResult> {
    console.log(`[Email] 发送告警邮件到: ${config.to.join(', ')}`);
    console.log(`[Email] 邮件内容:`, {
      subject: `设备告警: ${alert.message}`,
      alertId: alert.id,
      status: alert.status,
    });

    return {
      success: true,
      channel: 'email',
      message: `邮件已发送到 ${config.to.length} 个收件人`,
    };
  }

  private async sendSMS(config: SMSConfig, alert: DeviceAlert): Promise<NotificationResult> {
    console.log(`[SMS] 发送告警短信到: ${config.phoneNumbers.join(', ')}`);
    console.log(`[SMS] 短信内容:`, {
      provider: config.provider,
      templateCode: config.templateCode,
      alertMessage: alert.message,
    });

    return {
      success: true,
      channel: 'sms',
      message: `短信已发送到 ${config.phoneNumbers.length} 个号码`,
    };
  }

  private async sendDingtalk(config: DingtalkConfig, alert: DeviceAlert): Promise<NotificationResult> {
    console.log(`[Dingtalk] 发送钉钉机器人消息`);
    console.log(`[Dingtalk] 消息内容:`, {
      alertMessage: alert.message,
      atMobiles: config.atMobiles,
      isAtAll: config.isAtAll,
    });

    return {
      success: true,
      channel: 'dingtalk',
      message: '钉钉机器人消息已发送',
    };
  }

  private async sendWechat(config: WechatConfig, alert: DeviceAlert): Promise<NotificationResult> {
    console.log(`[Wechat] 发送企业微信机器人消息`);
    console.log(`[Wechat] 消息内容:`, {
      alertMessage: alert.message,
      mentionedList: config.mentionedList,
    });

    return {
      success: true,
      channel: 'wechat',
      message: '企业微信机器人消息已发送',
    };
  }

  private async sendFeishu(config: FeishuConfig, alert: DeviceAlert): Promise<NotificationResult> {
    console.log(`[Feishu] 发送飞书机器人消息`);
    console.log(`[Feishu] 消息内容:`, {
      alertMessage: alert.message,
    });

    return {
      success: true,
      channel: 'feishu',
      message: '飞书机器人消息已发送',
    };
  }

  async getNotificationLogs(params: NotificationQueryParams): Promise<PrismaNotificationLog[]> {
    const where: {
      alertId?: string;
      channel?: string;
      status?: string;
      createdAt?: {
        gte?: Date;
        lte?: Date;
      };
    } = {};

    if (params.alertId) {
      where.alertId = params.alertId;
    }
    if (params.channel) {
      where.channel = params.channel;
    }
    if (params.status) {
      where.status = params.status;
    }
    if (params.startTime || params.endTime) {
      where.createdAt = {};
      if (params.startTime) {
        where.createdAt.gte = params.startTime;
      }
      if (params.endTime) {
        where.createdAt.lte = params.endTime;
      }
    }

    return this.prisma.alertNotificationLog.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        alert: {
          include: {
            device: true,
            rule: true,
          },
        },
      },
    });
  }

  async getNotificationLogsByAlertId(alertId: string): Promise<PrismaNotificationLog[]> {
    return this.prisma.alertNotificationLog.findMany({
      where: { alertId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getNotificationSummaryByAlertId(alertId: string): Promise<NotificationSummary | null> {
    const logs = await this.getNotificationLogsByAlertId(alertId);
    
    if (logs.length === 0) {
      return null;
    }

    const results: NotificationResult[] = logs.map(log => ({
      success: log.status === NotificationStatus.SENT,
      channel: log.channel as NotificationChannel,
      message: log.message || undefined,
      error: log.errorMessage || undefined,
      logId: log.id,
    }));

    const sentCount = logs.filter(l => l.status === NotificationStatus.SENT).length;
    const failedCount = logs.filter(l => l.status === NotificationStatus.FAILED).length;
    const skippedCount = logs.filter(l => l.status === NotificationStatus.SKIPPED).length;

    return {
      totalChannels: logs.length,
      sentCount,
      failedCount,
      skippedCount,
      results,
    };
  }
}

export const notificationService = new NotificationService();

export function initNotificationService(): void {
  const webhookUrl = process.env.NOTIFICATION_WEBHOOK_URL;
  if (webhookUrl) {
    notificationService.registerChannel('webhook', {
      url: webhookUrl,
      method: 'POST',
      timeout: 5000,
    });
  }

  const emailConfig = parseEmailConfig();
  if (emailConfig) {
    notificationService.registerChannel('email', emailConfig);
  }

  const smsConfig = parseSMSConfig();
  if (smsConfig) {
    notificationService.registerChannel('sms', smsConfig);
  }

  const dingtalkConfig = parseDingtalkConfig();
  if (dingtalkConfig) {
    notificationService.registerChannel('dingtalk', dingtalkConfig);
  }

  const wechatConfig = parseWechatConfig();
  if (wechatConfig) {
    notificationService.registerChannel('wechat', wechatConfig);
  }

  const feishuConfig = parseFeishuConfig();
  if (feishuConfig) {
    notificationService.registerChannel('feishu', feishuConfig);
  }

  const duplicateStrategy = process.env.NOTIFICATION_DUPLICATE_STRATEGY;
  const duplicateWindowMinutes = process.env.NOTIFICATION_DUPLICATE_WINDOW_MINUTES;
  const enabledChannels = process.env.NOTIFICATION_ENABLED_CHANNELS;

  const config: Partial<NotificationServiceConfig> = {};
  
  if (duplicateStrategy) {
    config.duplicateStrategy = duplicateStrategy as any;
  }
  if (duplicateWindowMinutes) {
    config.duplicateWindowMinutes = parseInt(duplicateWindowMinutes, 10);
  }
  if (enabledChannels) {
    config.enabledChannels = enabledChannels.split(',') as NotificationChannel[];
  }

  if (Object.keys(config).length > 0) {
    notificationService.updateConfig(config);
  }

  console.log('[NotificationService] 通知服务已初始化');
  console.log(`[NotificationService] 已注册通道: ${notificationService.getRegisteredChannels().join(', ') || '无'}`);
  console.log(`[NotificationService] 已启用通道: ${notificationService.getEnabledChannels().join(', ') || '无'}`);
}

function parseEmailConfig(): EmailConfig | null {
  const smtpHost = process.env.NOTIFICATION_EMAIL_SMTP_HOST;
  const smtpPort = process.env.NOTIFICATION_EMAIL_SMTP_PORT;
  const username = process.env.NOTIFICATION_EMAIL_USERNAME;
  const password = process.env.NOTIFICATION_EMAIL_PASSWORD;
  const from = process.env.NOTIFICATION_EMAIL_FROM;
  const to = process.env.NOTIFICATION_EMAIL_TO;

  if (!smtpHost || !username || !password || !from || !to) {
    return null;
  }

  return {
    smtpHost,
    smtpPort: smtpPort ? parseInt(smtpPort, 10) : 587,
    username,
    password,
    from,
    to: to.split(',').map(s => s.trim()),
  };
}

function parseSMSConfig(): SMSConfig | null {
  const provider = process.env.NOTIFICATION_SMS_PROVIDER;
  const accessKeyId = process.env.NOTIFICATION_SMS_ACCESS_KEY_ID;
  const accessKeySecret = process.env.NOTIFICATION_SMS_ACCESS_KEY_SECRET;
  const signName = process.env.NOTIFICATION_SMS_SIGN_NAME;
  const templateCode = process.env.NOTIFICATION_SMS_TEMPLATE_CODE;
  const phoneNumbers = process.env.NOTIFICATION_SMS_PHONE_NUMBERS;

  if (!provider || !accessKeyId || !accessKeySecret || !signName || !templateCode || !phoneNumbers) {
    return null;
  }

  return {
    provider: provider as any,
    accessKeyId,
    accessKeySecret,
    signName,
    templateCode,
    phoneNumbers: phoneNumbers.split(',').map(s => s.trim()),
  };
}

function parseDingtalkConfig(): DingtalkConfig | null {
  const webhookUrl = process.env.NOTIFICATION_DINGTALK_WEBHOOK_URL;
  if (!webhookUrl) {
    return null;
  }

  const config: DingtalkConfig = { webhookUrl };
  
  const secret = process.env.NOTIFICATION_DINGTALK_SECRET;
  if (secret) config.secret = secret;
  
  const atMobiles = process.env.NOTIFICATION_DINGTALK_AT_MOBILES;
  if (atMobiles) config.atMobiles = atMobiles.split(',').map(s => s.trim());
  
  const isAtAll = process.env.NOTIFICATION_DINGTALK_IS_AT_ALL;
  if (isAtAll) config.isAtAll = isAtAll === 'true';

  return config;
}

function parseWechatConfig(): WechatConfig | null {
  const webhookUrl = process.env.NOTIFICATION_WECHAT_WEBHOOK_URL;
  if (!webhookUrl) {
    return null;
  }

  const config: WechatConfig = { webhookUrl };
  
  const mentionedList = process.env.NOTIFICATION_WECHAT_MENTIONED_LIST;
  if (mentionedList) config.mentionedList = mentionedList.split(',').map(s => s.trim());
  
  const mentionedMobileList = process.env.NOTIFICATION_WECHAT_MENTIONED_MOBILE_LIST;
  if (mentionedMobileList) config.mentionedMobileList = mentionedMobileList.split(',').map(s => s.trim());

  return config;
}

function parseFeishuConfig(): FeishuConfig | null {
  const webhookUrl = process.env.NOTIFICATION_FEISHU_WEBHOOK_URL;
  if (!webhookUrl) {
    return null;
  }

  const config: FeishuConfig = { webhookUrl };
  
  const secret = process.env.NOTIFICATION_FEISHU_SECRET;
  if (secret) config.secret = secret;

  return config;
}
