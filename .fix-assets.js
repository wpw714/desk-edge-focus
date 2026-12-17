const fs = require('fs');
const token = fs.readFileSync('C:/Users/18299/Desktop/wwpw21/.git-github-api.tmp', 'utf8').trim();
const headers = {
  Authorization: token,
  Accept: 'application/vnd.github+json',
  'Content-Type': 'application/json',
  'User-Agent': 'desk-edge-focus-release-tool',
};
const api = 'https://api.github.com/repos/wpw714/desk-edge-focus/releases/485982390';
const expected = new Map([
  [79646509, '桌边小园-专注伴侣-Setup-2.0.0-ia32.exe'],
  [84395083, '桌边小园-专注伴侣-Setup-2.0.0-x64.exe'],
  [163385298, '桌边小园-专注伴侣-Setup-2.0.0.exe'],
]);

async function main() {
  const release = await fetch(api, { headers }).then((r) => r.json());
  if (!Array.isArray(release.assets)) throw new Error('assets not found: ' + JSON.stringify(release).slice(0, 200));
  for (const asset of release.assets) {
    const name = expected.get(asset.size);
    if (!name) {
      console.log('skip unknown asset', asset.id, asset.size, asset.name);
      continue;
    }
    if (asset.name === name) {
      console.log('already correct', name);
      continue;
    }
    const res = await fetch('https://api.github.com/repos/wpw714/desk-edge-focus/releases/assets/' + asset.id, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ name }),
    });
    const out = await res.json();
    console.log(res.ok ? 'renamed' : 'failed', asset.size, '->', out.name || out.message);
  }
}
main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
