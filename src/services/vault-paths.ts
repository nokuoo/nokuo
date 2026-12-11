/** 拆分后的 Vault 元数据布局（schemaVersion 3）。 */
export const VAULT_META_DIR = 'meta'
export const VAULT_DOC_INDEX_FILE = 'meta/index.enc'
export const VAULT_DOC_PENDING_FILE = 'meta/pending.json'
export const MANIFEST_SCHEMA_VERSION = 3

export const docMetaPath = (docId: string) => `${VAULT_META_DIR}/d_${docId}.enc`
