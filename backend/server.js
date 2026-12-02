require('dotenv').config();
const app = require('./src/app');

const PORT = process.env.PORT || 5123;

if (require.main === module && !process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`[Driver Directory Backend] Server is running on port ${PORT}`);
  });
}

module.exports = app;
