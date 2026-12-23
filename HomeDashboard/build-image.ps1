$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$out = Join-Path $PSScriptRoot 'home-dashboard-image.tar'
if (Test-Path -LiteralPath $out) {
    $previous = Join-Path $PSScriptRoot ("home-dashboard-previous-" + (Get-Date -Format yyyyMMdd-HHmmssfff) + ".tar")
    Move-Item -LiteralPath $out -Destination $previous
    Write-Host "Previous tar retained at $previous"
}
docker buildx build --platform linux/amd64 --provenance=false --sbom=false --tag home-dashboard:latest --output "type=docker,dest=home-dashboard-image.tar" .
if ($LASTEXITCODE -ne 0 -or !(Test-Path -LiteralPath $out)) { throw 'Build failed' }
Write-Host "Created $out ($([math]::Round((Get-Item $out).Length / 1MB, 1)) MB)"
