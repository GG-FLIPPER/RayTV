import { createApiHandler } from '../../server.mjs';

const handleApi = createApiHandler({
  requireBlobStorage: true,
});

export default async function handler(req, res) {
  await handleApi(req, res);
}
