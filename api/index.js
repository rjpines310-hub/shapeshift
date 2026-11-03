// Vercel serverless entry: every /api/* request is rewritten here (see vercel.json) and handled by the Express app.
// The server is compiled to server/dist by `npm run vercel-build` before Vercel bundles this function.
module.exports = require('../server/dist/index.js').default;
