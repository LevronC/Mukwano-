export interface NotificationAdapter {
  mode: 'console' | 'provider'
  send(event: string, payload: Record<string, unknown>): Promise<void>
}

export class ConsoleNotificationAdapter implements NotificationAdapter {
  mode: 'console' = 'console'

  async send(event: string, payload: Record<string, unknown>) {
    console.info('[DEMO_NOTIFICATION]', event, payload)
  }
}

export class ProviderNotificationAdapter implements NotificationAdapter {
  mode: 'provider' = 'provider'

  async send(_event: string, _payload: Record<string, unknown>) {
    // Placeholder: provider integration deferred
  }
}
