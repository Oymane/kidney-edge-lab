import { lab } from './client.mjs';
import { serveCollect } from '../src/collect.mjs';
const { url, server } = await serveCollect(lab, Number(process.env.PORT ?? 8383));
console.log('ODK Collect project URL (private to this run): ' + url);
console.log(`For USB/emulator use: adb reverse tcp:${server.address().port} tcp:${server.address().port}`);
