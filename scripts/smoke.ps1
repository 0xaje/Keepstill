# Developer self-check: opens the window without the camera, saves out/smoke.png, then quits.
$env:KEEPSTILL_SMOKE = '1'
npx electron .
Remove-Item Env:KEEPSTILL_SMOKE
