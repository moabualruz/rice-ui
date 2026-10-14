import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';

const createReadStream = fs.createReadStream;
let nextStream = 0;
fs.createReadStream = (...args) => {
  const stream = createReadStream(...args);
  const id = ++nextStream;
  let descriptor;
  stream.once('open', (fd) => {
    descriptor = fd;
    process.send?.({ event: 'open', id, descriptor });
  });
  stream.once('close', () => process.send?.({ event: 'close', id, descriptor }));
  return stream;
};
syncBuiltinESMExports();
