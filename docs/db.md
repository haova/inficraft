# Database (IndexedDB)

- **Name**: `inficraft`
- **IDB_VERSION**: `1`

## Stores (out-of-line key)

### `meta`

- `schemaVersion`: `number` (default `0`)
- `worldTime`: `{ tick: number, updatedAt: number, genesisAt: number }`

## Migrations

- **v1.0.0 (0 -> 1)**: Initialize `meta.worldTime` (`tick: 0`, `updatedAt: now`, `genesisAt: now`) if missing.
