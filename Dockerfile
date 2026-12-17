FROM node:22-alpine@sha256:83d923b3c7447fd998cbada9d918d67f64efc7375a104f4ce681f0e8cd496400 AS edge
WORKDIR /lab
COPY src/http.mjs src/schema.mjs src/inference.mjs ./src/
COPY deploy/gateway.mjs ./deploy/
USER node
CMD ["node", "deploy/gateway.mjs"]

FROM edge AS cloud
COPY models/full.json models/six.json ./models/
