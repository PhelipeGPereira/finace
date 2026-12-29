$ErrorActionPreference = 'Stop'
$file = "finace-$(Get-Date -Format 'yyyyMMdd-HHmm').dump"
New-Item -ItemType Directory -Force backups | Out-Null
# O dump nasce dentro do container e é copiado: redirecionar no PowerShell corrompe binário.
docker exec finace-db pg_dump -U finace -Fc -f /tmp/$file finace
if ($LASTEXITCODE) { throw 'Falha no backup' }
docker cp "finace-db:/tmp/$file" "backups/$file"
if ($LASTEXITCODE) { throw 'Falha ao copiar o backup' }
Write-Host "Backup salvo em backups/$file"
