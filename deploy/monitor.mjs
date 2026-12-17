import { metrics } from './client.mjs';
for (const role of ['edge','cloud']) console.log(await metrics(role));
