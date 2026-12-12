export interface Env {
  RECHAT_KV: KVNamespace
  ASSETS: Fetcher
  TELEGRAM_BOT_TOKEN: string
  BOT_USERNAME: string
  MINI_APP_SHORT_NAME: string
  SNAPSHOT_TTL_SECONDS: string
  WEBAPP_URL?: string
}

export interface TelegramInitUser {
  id: number
  first_name?: string
  last_name?: string
  username?: string
  photo_url?: string
}

export interface ChatMeta {
  id: string
  title: string
  type: string
  has_photo: boolean
  has_snapshot: boolean
  updated_at?: string
  member_count?: number
}

export interface EncryptedSnapshotRecord {
  v: number
  iv: string
  ciphertext: string
  updated_at: string
}

export interface EncryptedDmRecord extends EncryptedSnapshotRecord {
  participant_hashes: string[]
}
