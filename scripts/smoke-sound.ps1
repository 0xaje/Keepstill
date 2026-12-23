# Developer self-check: clicks through the sound before the camera and saves screenshots to out/.
$env:KEEPSTILL_SMOKE = 'sound'
npx electron .
Remove-Item Env:KEEPSTILL_SMOKE
