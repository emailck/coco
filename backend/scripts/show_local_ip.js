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

const addresses = listLocalIpv4Addresses();

if (addresses.length === 0) {
  console.log('No non-internal IPv4 address detected.');
  process.exit(0);
}

for (const item of addresses) {
  console.log(`${item.name}: http://${item.address}:3001`);
}
