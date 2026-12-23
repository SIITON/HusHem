# PowerShell 7, temporary database and synthetic credentials only.
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path "$PSScriptRoot/..").Path
$dir = Join-Path ([IO.Path]::GetTempPath()) ("hemma-smoke-" + [guid]::NewGuid())
New-Item -ItemType Directory -Path $dir | Out-Null
$info = [Diagnostics.ProcessStartInfo]::new((Get-Command node).Source, '--disable-warning=ExperimentalWarning server/src/index.js')
$info.WorkingDirectory = $root
$info.UseShellExecute = $false
$info.CreateNoWindow = $true
$info.RedirectStandardOutput = $true
$info.Environment.Clear()
$info.Environment['SystemRoot'] = $env:SystemRoot
$info.Environment['DATA_DIR'] = $dir
$info.Environment['APP_PASSWORD'] = [guid]::NewGuid().ToString()
$info.Environment['PORT'] = '0'
$server = [Diagnostics.Process]::Start($info)
try {
    $line = $server.StandardOutput.ReadLine()
    if ($line -notmatch '^Hemma (\d+)$') { throw 'No listening port' }
    $url = 'http://127.0.0.1:' + $Matches[1] + '/api'
    $auth = @{ Authorization = 'Basic ' + [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes('test:' + $info.Environment['APP_PASSWORD'])) }
    function Invoke-HemmaCheck($method, $path, $expected, $payload = $null, $headers = $auth) {
        $params = @{Uri="$url/$path"; Method=$method; Headers=$headers; SkipHttpErrorCheck=$true; StatusCodeVariable='status'}
        if ($null -ne $payload) {
            $params.ContentType = 'application/json'
            $params.Body = ($payload | ConvertTo-Json -Compress -Depth 30)
        }
        $result = Invoke-RestMethod @params
        if ($status -ne $expected) { throw "$method $path expected $expected got $status" }
        Write-Host "$method $path $status"
        return $result
    }
    if (!(Invoke-HemmaCheck GET health 200 $null @{}).ok) { throw 'Health failed' }
    Invoke-HemmaCheck GET overview 401 $null @{} | Out-Null
    Invoke-HemmaCheck GET overview 200 | Out-Null
    Invoke-HemmaCheck GET unknown 404 | Out-Null
    Invoke-HemmaCheck PUT list/check 400 @{revision=0;name=''} | Out-Null
    Invoke-HemmaCheck PATCH settings 200 @{revision=1;name='Fixture'} | Out-Null
    Invoke-HemmaCheck PATCH settings 409 @{revision=1;name='Conflict'} | Out-Null
    $item = Invoke-HemmaCheck PUT list/check 200 @{revision=0;name='Fixture'}
    Invoke-HemmaCheck PUT list/check 200 @{revision=$item.revision;done=$true} | Out-Null
    Invoke-HemmaCheck PUT list/check 409 @{revision=$item.revision;done=$false} | Out-Null
    $backup = Invoke-HemmaCheck GET export 200
    Invoke-HemmaCheck PUT list/second 200 @{revision=0;name='After export'} | Out-Null
    Invoke-HemmaCheck POST import 400 @{version=999} | Out-Null
    Invoke-HemmaCheck POST import 200 $backup | Out-Null
    $list = Invoke-HemmaCheck GET list 200
    if ($list.items.Count -ne 1 -or !$list.items[0].done) { throw 'Restore mismatch' }
    if (!(Get-ChildItem -LiteralPath "$dir/backups" -Filter '*before-restore*')) { throw 'Missing backup' }
} finally {
    if (!$server.HasExited) { $server.Kill(); $server.WaitForExit() }
    $server.Dispose()
    if ((Split-Path $dir -Parent) -eq [IO.Path]::GetTempPath().TrimEnd('\','/') -and (Split-Path $dir -Leaf) -like 'hemma-smoke-*') {
        Remove-Item -LiteralPath $dir -Recurse -Force
    }
}
