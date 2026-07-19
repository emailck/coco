const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

function listLocalIpv4Addresses() {
  const interfaces = os.networkInterfaces();
  const results = [];

  for (const [name, entries] of Object.entries(interfaces)) {
    for (const entry of entries || []) {
      if (entry.family !== 'IPv4' || entry.internal) {
        continue;
      }

      results.push({
        name,
        address: entry.address,
      });
    }
  }

  return results;
}

function scoreInterface(name) {
  const lower = name.toLowerCase();

  if (lower.includes('wlan') || lower.includes('wi-fi') || lower.includes('wifi') || lower.includes('ethernet')) {
    return 100;
  }

  if (lower.includes('mihomo') || lower.includes('vmware') || lower.includes('hyper-v') || lower.includes('wsl') || lower.includes('veth')) {
    return 10;
  }

  return 50;
}

const addresses = listLocalIpv4Addresses();

if (addresses.length === 0) {
  console.error('No non-internal IPv4 address detected.');
  process.exit(1);
}

addresses.sort((a, b) => scoreInterface(b.name) - scoreInterface(a.name));

const preferred = addresses[0];
const backendUrl = `http://${preferred.address}:3001`;
const targetPath = path.resolve(__dirname, '..', '..', 'coco-mobile', '.env');

fs.writeFileSync(
  targetPath,
  `EXPO_PUBLIC_COCO_BACKEND_URL=${backendUrl}\nEXPO_PUBLIC_COCO_ALLOW_CLEARTEXT=true\n`,
  'utf8',
);

console.log(`Selected interface: ${preferred.name}`);
console.log(`Wrote ${targetPath}`);
console.log(`EXPO_PUBLIC_COCO_BACKEND_URL=${backendUrl}`);
