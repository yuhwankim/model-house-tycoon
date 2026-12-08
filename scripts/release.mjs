import { writeFile } from 'node:fs/promises';
const output = new URL('../dist-release/', import.meta.url);
await Promise.all([
  writeFile(new URL('.nojekyll', output), ''),
  writeFile(new URL('index.html', output), `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>모델 키우기 타이쿤</title><meta http-equiv="refresh" content="0;url=./play/"></head>
<body><a href="./play/">모델 키우기 타이쿤 플레이</a></body></html>
`),
]);
