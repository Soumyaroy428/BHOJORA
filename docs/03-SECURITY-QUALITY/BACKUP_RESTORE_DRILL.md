# Bhojora Backup & Timed Restore Drill Runbook

> Never run restore steps against the live production database. Always restore into an isolated test cluster or local `mongod` instance.

## 1. Prerequisites
- MongoDB Database Tools installed (`mongodump`, `mongorestore`, `mongosh`).
- Source URI stored only in a temporary shell env var (`SRC_MONGODB_URI` — read-only backup user or Atlas snapshot export).
- Isolated test target URI (`TEST_MONGODB_URI`, e.g., `mongodb://127.0.0.1:27017/bhojora_restore_drill`).

## 2. Export Snapshot (or download from Atlas)
```powershell
$start = Get-Date
mongodump --uri="$env:SRC_MONGODB_URI" --archive="bhojora-backup.archive.gz" --gzip
$dumpSec = [math]::Round(((Get-Date) - $start).TotalSeconds, 1)
Write-Output "Dump completed in ${dumpSec}s"
```

## 3. Restore Into Isolated Test Database (Timed)
```powershell
$restoreStart = Get-Date
mongorestore --uri="$env:TEST_MONGODB_URI" --archive="bhojora-backup.archive.gz" --gzip --nsFrom="bhojora.*" --nsTo="bhojora_restore_drill.*"
$restoreSec = [math]::Round(((Get-Date) - $restoreStart).TotalSeconds, 1)
Write-Output "Restore completed in ${restoreSec}s"
```

## 4. Verify Restored Data Integrity
```powershell
mongosh "$env:TEST_MONGODB_URI" --eval '
  const cols = db.getCollectionNames().sort();
  print("Collections:", cols.length);
  for (const c of ["users", "delivery_regions", "orders", "cash_ledger", "payments"]) {
    if (cols.includes(c)) print(c, db[c].countDocuments());
  }
'
```

Expected checks:
- `delivery_regions` contains `region_2_krishnanagar`, `region_5_rudranagar_bazar`, and `region_4_kalibazar` (active) and keeps `kachuberia` / `chemaguri_dhablat` inactive.
- `orders`, `payments`, and `cash_ledger` counts match the production snapshot metadata.
- Delete `bhojora-backup.archive.gz` from local disk once verified (`Remove-Item bhojora-backup.archive.gz`).

## 5. Record Results
| Drill Date | Source Snapshot | Dump Time (s) | Restore Time (s) | Verified By | Notes |
| --- | --- | --- | --- | --- | --- |
| _TBD_ | _Atlas daily snapshot_ | _TBD_ | _TBD_ | _Owner_ | _Run before launch_ |
