import { describe, it, expect, vi, beforeEach } from 'vitest'

/**
 * Simulates a storage account with "Allow Blob anonymous access" disabled:
 * any create-container request that asks for public access is rejected the way
 * Azure rejects it (409 PublicAccessNotPermitted). SAS generation stays real.
 */
const createIfNotExists = vi.fn(async (options?: { access?: string }) => {
  if (options?.access) {
    const err = new Error('Public access is not permitted on this storage account.') as Error & {
      statusCode: number
      details: { errorCode: string }
    }
    err.statusCode = 409
    err.details = { errorCode: 'PublicAccessNotPermitted' }
    throw err
  }
  return { succeeded: false, errorCode: 'ContainerAlreadyExists' }
})

vi.mock('@azure/storage-blob', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@azure/storage-blob')>()
  return {
    ...actual,
    BlobServiceClient: class {
      getContainerClient() {
        return { createIfNotExists }
      }
    }
  }
})

const { AzureBlobStorageAdapter } = await import('../../../src/integrations/storage/azure-blob.storage.js')

// Base64 dummy key: SAS signing needs a decodable key, never a real one.
const FAKE_KEY = Buffer.from('not-a-real-azure-storage-account-key').toString('base64')

describe('AzureBlobStorageAdapter', () => {
  beforeEach(() => createIfNotExists.mockClear())

  it('ensureContainer creates the container private, so startup works when anonymous access is disabled', async () => {
    const adapter = new AzureBlobStorageAdapter('mukwanotest', FAKE_KEY, 'mukwano-proofs')

    await expect(adapter.ensureContainer()).resolves.toBeUndefined()
    expect(createIfNotExists).toHaveBeenCalledTimes(1)
    const [options] = createIfNotExists.mock.calls[0]
    expect(options?.access).toBeUndefined()
  })

  it('requesting public access is what such an account rejects (the original startup failure)', async () => {
    await expect(createIfNotExists({ access: 'blob' })).rejects.toMatchObject({
      statusCode: 409,
      details: { errorCode: 'PublicAccessNotPermitted' }
    })
  })

  it('upload URL is an HTTPS SAS scoped to create+write on the blob', async () => {
    const adapter = new AzureBlobStorageAdapter('mukwanotest', FAKE_KEY, 'mukwano-proofs')
    const fileKey = 'circle-1/contribution-1/uuid-receipt.pdf'

    const { uploadUrl, expiresInSeconds } = await adapter.createUploadUrl({
      fileKey,
      fileName: 'receipt.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 1234
    })

    const url = new URL(uploadUrl)
    expect(url.protocol).toBe('https:')
    expect(url.host).toBe('mukwanotest.blob.core.windows.net')
    expect(url.pathname).toBe(`/mukwano-proofs/${encodeURIComponent(fileKey)}`)
    expect(url.searchParams.get('sp')).toBe('cw')
    expect(url.searchParams.get('spr')).toBe('https')
    expect(url.searchParams.get('sr')).toBe('b')
    expect(url.searchParams.get('rsct')).toBe('application/pdf')
    expect(url.searchParams.get('sig')).toBeTruthy()
    expect(expiresInSeconds).toBe(900)
  })

  it('download URL is an HTTPS SAS scoped to read-only on the blob', async () => {
    const adapter = new AzureBlobStorageAdapter('mukwanotest', FAKE_KEY, 'mukwano-proofs')
    const fileKey = 'circle-1/contribution-1/uuid-receipt.pdf'

    const { downloadUrl, expiresInSeconds } = await adapter.createDownloadUrl({ fileKey })

    const url = new URL(downloadUrl)
    expect(url.protocol).toBe('https:')
    expect(url.pathname).toBe(`/mukwano-proofs/${encodeURIComponent(fileKey)}`)
    expect(url.searchParams.get('sp')).toBe('r')
    expect(url.searchParams.get('sr')).toBe('b')
    expect(url.searchParams.get('sig')).toBeTruthy()
    expect(expiresInSeconds).toBe(300)
  })
})
