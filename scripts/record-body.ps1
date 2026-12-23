# Test switch: run Keepstill and save numbers only (chest values, quality codes, hold times) to
# recordings\. No video, no face points, no key. The folder is git-ignored.
$env:KEEPSTILL_RECORD = '1'
npm run build
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
npx electron .
