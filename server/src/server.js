import './config/runtime.js';
import {cleanupEvidence} from './services/evidence.service.js';
import { validateDeployment } from './middleware/deployment.js';
import { createServer } from 'node:http';
import { attachSockets } from './config/socket.js';
import app from './app.js';
import connectDB from './config/db.js';

const port = Number(process.env.PORT) || 5000;

const startServer = async () => {
  validateDeployment(process.env);
  // Do not accept requests until the database connection is ready.
  await connectDB();
  const sweep=()=>cleanupEvidence().catch(()=>console.warn('Evidence cleanup will retry.'));
  if (process.env.NODE_ENV !== 'production') {
    sweep();
    setInterval(sweep,300000).unref();
  }

  const http = createServer(app);
  attachSockets(http);
  http.listen(port, process.env.NODE_ENV === "production" ? "0.0.0.0" : undefined, () => {
    console.log(`PashuSafe AI server is listening on port ${port}`);
  });
};

startServer().catch(() => {
  console.error('Startup failed. Check the service origins, secrets and database configuration.');
  process.exit(1);
});
