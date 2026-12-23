# Network check (spec section 16: "Check real network traffic and publish what was seen").
# Run it while Keepstill is open, then do one rehearsal. It looks once a second at which internet
# addresses Keepstill's processes are connected to, and at the end lists each one with its name.
# It saves no traffic contents, only addresses, ports and how often each was seen.
#
# Usage, from the Keepstill folder:  .\scripts\network-check.ps1 -Seconds 180

param([int]$Seconds = 180)

$seen = @{}
Write-Host "Watching Keepstill's connections for $Seconds seconds. Do a rehearsal now."
for ($i = 0; $i -lt $Seconds; $i++) {
  $ids = @(Get-Process electron -ErrorAction SilentlyContinue | ForEach-Object { $_.Id })
  if ($ids.Count -gt 0) {
    Get-NetTCPConnection -State Established -ErrorAction SilentlyContinue |
      Where-Object { $ids -contains $_.OwningProcess -and $_.RemoteAddress -notmatch '^(127\.|::1|0\.0\.0\.0)' } |
      ForEach-Object {
        $k = "$($_.RemoteAddress):$($_.RemotePort)"
        if ($seen.ContainsKey($k)) { $seen[$k]++ } else { $seen[$k] = 1 }
      }
  }
  Start-Sleep -Seconds 1
}

Write-Host ""
if ($seen.Count -eq 0) { Write-Host "No internet connections from Keepstill were seen."; exit 0 }
Write-Host "Address and port, seconds seen, name:"
foreach ($k in ($seen.Keys | Sort-Object)) {
  $addr = $k.Substring(0, $k.LastIndexOf(':'))
  $name = try { (Resolve-DnsName -Name $addr -Type PTR -ErrorAction Stop | Select-Object -First 1).NameHost } catch { '(no name)' }
  # The name the app asked for, from Windows' own DNS cache (reverse names are often only the cloud host).
  $asked = (Get-DnsClientCache -ErrorAction SilentlyContinue | Where-Object { $_.Data -eq $addr } | Select-Object -ExpandProperty Entry -Unique) -join ', '
  if (-not $asked) { $asked = '-' }
  Write-Host ("  {0}  {1} s  reverse: {2}  asked for: {3}" -f $k, $seen[$k], $name, $asked)
}
