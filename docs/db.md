# Database (IndexedDB)

- **Name**: `inficraft`
- **IDB_VERSION**: `2`

## Stores

### `meta` (out-of-line key)

- `schemaVersion`: `number` (default `0`)
- `worldTime`: `{ tick: number, updatedAt: number, genesisAt: number }`

### `entities` (in-line key: `id`)

- Stores world entity records (`EntityBase` and derived entity types).

## Migrations

- **v1.0.0 (0 -> 1)**: Initialize `meta.worldTime` (`tick: 0`, `updatedAt: now`, `genesisAt: now`) if missing.
