import fp from 'fastify-plugin'
import type { FastifyPluginAsync } from 'fastify'
import { AzureBlobStorageAdapter } from '../integrations/storage/azure-blob.storage.js'
import { DemoPaymentAdapter, StripePaymentAdapter, type PaymentAdapter } from '../integrations/payments/stripe.payment.js'
import { DemoEscrowAdapter, LiveEscrowAdapter, type EscrowAdapter } from '../integrations/payments/escrow.adapter.js'
import { LocalStorageAdapter, type StorageAdapter } from '../integrations/storage/storage.adapter.js'
import {
  ConsoleNotificationAdapter,
  ProviderNotificationAdapter,
  type NotificationAdapter
} from '../integrations/notifications/notification.adapter.js'

const demoModePlugin: FastifyPluginAsync = fp(async (server) => {
  const demoMode = server.config.DEMO_MODE === 'true'
  const escrowAdapter: EscrowAdapter = demoMode ? new DemoEscrowAdapter() : new LiveEscrowAdapter()
  const notificationAdapter: NotificationAdapter = demoMode
    ? new ConsoleNotificationAdapter()
    : new ProviderNotificationAdapter()

  let storageAdapter: StorageAdapter
  if (demoMode) {
    storageAdapter = new LocalStorageAdapter()
  } else {
    const { AZURE_STORAGE_ACCOUNT_NAME, AZURE_STORAGE_ACCOUNT_KEY, AZURE_STORAGE_CONTAINER_NAME } = server.config
    if (!AZURE_STORAGE_ACCOUNT_NAME || !AZURE_STORAGE_ACCOUNT_KEY) {
      throw new Error('AZURE_STORAGE_ACCOUNT_NAME and AZURE_STORAGE_ACCOUNT_KEY are required when DEMO_MODE=false')
    }
    const azureAdapter = new AzureBlobStorageAdapter(
      AZURE_STORAGE_ACCOUNT_NAME,
      AZURE_STORAGE_ACCOUNT_KEY,
      AZURE_STORAGE_CONTAINER_NAME
    )
    await azureAdapter.ensureContainer()
    storageAdapter = azureAdapter
  }

  let paymentAdapter: PaymentAdapter
  if (demoMode) {
    paymentAdapter = new DemoPaymentAdapter()
  } else {
    const { STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET } = server.config
    if (!STRIPE_SECRET_KEY || !STRIPE_WEBHOOK_SECRET) {
      throw new Error('STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET are required when DEMO_MODE=false')
    }
    paymentAdapter = new StripePaymentAdapter(STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET)
  }

  server.decorate('demoMode', demoMode)
  server.decorate('escrowAdapter', escrowAdapter)
  server.decorate('storageAdapter', storageAdapter)
  server.decorate('notificationAdapter', notificationAdapter)
  server.decorate('paymentAdapter', paymentAdapter)
})

export { demoModePlugin }
export type { EscrowAdapter, StorageAdapter, NotificationAdapter, PaymentAdapter }
