export type UploadUrlInput = { fileKey: string; fileName: string; mimeType: string; sizeBytes: number }
export type DownloadUrlInput = { fileKey: string }

export interface StorageAdapter {
  mode: 'local' | 'remote'
  createUploadUrl(input: UploadUrlInput): Promise<{ uploadUrl: string; expiresInSeconds: number }>
  createDownloadUrl(input: DownloadUrlInput): Promise<{ downloadUrl: string; expiresInSeconds: number }>
}

export class LocalStorageAdapter implements StorageAdapter {
  mode: 'local' = 'local'

  async createUploadUrl(input: UploadUrlInput) {
    return {
      uploadUrl: `http://localhost:4000/local-uploads/${encodeURIComponent(input.fileKey)}`,
      expiresInSeconds: 900
    }
  }

  async createDownloadUrl(input: DownloadUrlInput) {
    return {
      downloadUrl: `http://localhost:4000/local-uploads/${encodeURIComponent(input.fileKey)}`,
      expiresInSeconds: 300
    }
  }
}

export class RemoteStorageAdapter implements StorageAdapter {
  mode: 'remote' = 'remote'

  async createUploadUrl(_input: UploadUrlInput) {
    return Promise.reject(new Error('Remote storage adapter is not configured'))
  }

  async createDownloadUrl(_input: DownloadUrlInput) {
    return Promise.reject(new Error('Remote storage adapter is not configured'))
  }
}
