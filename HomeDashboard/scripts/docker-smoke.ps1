# Run with PowerShell 7 from a clean local Docker Desktop workstation.
param([switch]$Legacy)
$ErrorActionPreference = 'Stop'
Set-Location (Resolve-Path "$PSScriptRoot/..")
$run = 'hemma-test-' + [guid]::NewGuid().ToString('N')
function Invoke-HemmaDocker {
    docker @args
    if ($LASTEXITCODE) { throw "Docker command failed: $($args[0])" }
}
if ($Legacy) {
    $tar = (Resolve-Path ./home-dashboard-image.tar).Path
    Invoke-HemmaDocker run -d --privileged --network none --name $run -e DOCKER_TLS_CERTDIR= -v "${tar}:/img.tar:ro" docker:20.10.3-dind
    try {
        for ($i=0; $i -lt 45; $i++) {
            docker exec $run docker info *> $null
            if (!$LASTEXITCODE) { break }
            Start-Sleep 1
        }
        if ($LASTEXITCODE) { docker logs $run; throw 'Legacy engine failed to start' }
        Invoke-HemmaDocker exec $run docker version --format '{{.Server.Version}}'
        Invoke-HemmaDocker exec $run docker load -i /img.tar
        Invoke-HemmaDocker exec $run docker run -d --name app -p 8094:8080 -v /volume1/docker/home-dashboard/data:/data home-dashboard:latest
        $url='http://127.0.0.1:8094'
        Start-Sleep 3
        Invoke-HemmaDocker exec $run wget -qO- "$url/api/health"
        if (!((Invoke-HemmaDocker exec $run wget -qO- "$url/") -match 'id="app"')) { throw 'Root missing' }
        $write = "fetch('http://127.0.0.1:8080/api/list/check',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'Fixture',revision:0,done:true})}).then(async r=>{if(!r.ok)throw Error(r.status);console.log(await r.json())})"
        Invoke-HemmaDocker exec $run docker exec app node -e $write
        Invoke-HemmaDocker exec $run test -s /volume1/docker/home-dashboard/data/home-dashboard.db
        Invoke-HemmaDocker exec $run docker restart app
        Start-Sleep 3
        $list=Invoke-HemmaDocker exec $run wget -qO- "$url/api/list" | ConvertFrom-Json
        if (!$list.items[0].done) { throw 'Legacy restart mismatch' }
        Write-Host 'Legacy tar health, root, database, write and restart OK'
    } finally { Invoke-HemmaDocker rm -fv $run }
    return
}
if ((Invoke-HemmaDocker ps -aq --filter 'name=^/home-dashboard$') -or (Invoke-HemmaDocker images -q home-dashboard:latest)) {
    throw 'Existing local container or image. Use a clean test engine.'
}
$workspace=(Get-Location).Path
$dir=Join-Path $workspace ".tmp/$run"
New-Item $dir -ItemType Directory -Force | Out-Null
$env:DATA_PATH=$dir
$env:HOST_PORT='127.0.0.1:18094'
$env:APP_PASSWORD=[guid]::NewGuid().ToString()
foreach($key in 'APP_ORIGIN','CHESS_INTERNAL_ORIGIN','CHESS_BROWSER_URL','CHESS_SUMMARY_TOKEN','HUSGYM_INTERNAL_ORIGIN','HUSKASSAN_INTERNAL_ORIGIN'){
    [Environment]::SetEnvironmentVariable($key,$null,'Process')
}
$auth=@{Authorization='Basic '+[Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes('test:'+$env:APP_PASSWORD))}
$url='http://127.0.0.1:18094/api'
$compose=@('compose','--env-file','./.env.example','-p',$run)
try {
    foreach ($phase in 'seed','verify') {
        Invoke-HemmaDocker @compose up -d --build
        for ($i=0; $i -lt 60; $i++) {
            $state=Invoke-HemmaDocker inspect --format '{{.State.Health.Status}}' home-dashboard
            if ($state -eq 'healthy') { break }
            Start-Sleep 1
        }
        if ($state -ne 'healthy') { docker logs home-dashboard; throw 'Unhealthy' }
        Write-Host "$phase $state"
        if ($phase -eq 'seed') {
            Invoke-RestMethod "$url/list/check" -Headers $auth -Method Put -ContentType application/json -Body '{"name":"Fixture","revision":0,"done":true}' | Out-Null
        } else {
            if (!(Invoke-RestMethod "$url/list" -Headers $auth).items[0].done) { throw 'Restart mismatch' }
            if (!(Test-Path -LiteralPath "$dir/home-dashboard.db")) { throw 'No SQLite file' }
            Write-Host 'Compose write and down/up persistence OK'
        }
        Invoke-HemmaDocker @compose down
    }
} finally {
    Invoke-HemmaDocker @compose down
    $absolute=(Resolve-Path -LiteralPath $dir).Path
    if ($absolute -eq (Join-Path $workspace ".tmp\$run") -and $run -match '^hemma-test-[a-f0-9]{32}$') {
        Remove-Item -LiteralPath $absolute -Recurse -Force
    }
}
