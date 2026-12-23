# Developer self-check: turns the camera on for about 12 seconds, counts live signals, times Stop, then quits.
$env:KEEPSTILL_SMOKE = 'sensing'
npx electron .
Remove-Item Env:KEEPSTILL_SMOKE
