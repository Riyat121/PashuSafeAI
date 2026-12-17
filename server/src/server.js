import {cleanupEvidence} from './services/evidence.service.js';
import 'dotenv/config';
import { createServer } from 'node:http';
import { attachSockets } from './config/socket.js';
import app from './app.js';
import connectDB from './config/db.js';

const port = Number(process.env.PORT) || 5000;

const startServer = async () => {
  // Do not accept requests until the database connection is ready.
  await connectDB();
  const sweep=()=>cleanupEvidence().catch(()=>console.warn('Evidence cleanup will retry.'));
  sweep();
  setInterval(sweep,300000).unref();

  const http = createServer(app);
  attachSockets(http);
  http.listen(port, () => {
    console.log(`PashuSafe AI server is listening on port ${port}`);
  });
};

startServer().catch((error) => {
  console.error('Failed to start the server:', error);
  process.exit(1);
});
