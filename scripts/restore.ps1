param([Parameter(Mandatory)][string]$File)
$ErrorActionPreference = 'Stop'
if ((Read-Host 'Isso SUBSTITUI os dados atuais. Digite SIM') -ne 'SIM') { return }
docker cp $File finace-db:/tmp/restore.dump
if ($LASTEXITCODE) { throw 'Arquivo não copiado' }
docker exec finace-db pg_restore -U finace -d finace --clean --if-exists --single-transaction /tmp/restore.dump
if ($LASTEXITCODE) { throw 'Falha ao restaurar; nada foi alterado' }
Write-Host 'Restaurado.'
