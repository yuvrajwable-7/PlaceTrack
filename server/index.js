const path = require('node:path');
require('dotenv').config({ path: path.join(__dirname, '.env'), quiet: true });

const app = require('./app');
const connectDB = require('./config/db');
const User = require('./models/User');

const port = 5000;

async function start() {
  if (!process.env.MONGODB_URI) {
    console.error('MONGODB_URI is required.');
    process.exitCode = 1;
    return;
  }

  try {
    await connectDB();
    await User.init();
  } catch {
    console.error('MongoDB connection or user index initialization failed.');
    process.exit(1);
  }

  app.listen(port, (error) => {
    if (error) {
      console.error('Could not listen on port %d.', port);
      process.exit(1);
    }
    console.log('PlaceTrack listening on port %d', port);
  });
}

start();
