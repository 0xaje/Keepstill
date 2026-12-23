# Developer self-check: clicks through the screens before the camera and saves screenshots to out/.
$env:KEEPSTILL_SMOKE = 'screens'
npx electron .
Remove-Item Env:KEEPSTILL_SMOKE
