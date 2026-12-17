import { createServer } from 'node:http';
import { once } from 'node:events';
import { configureStartup, categoryFor } from './config/startup.js';

let stage;
function enter(next) {
  stage = next;
  console.log('[startup] stage=' + stage);
}

async function startServer() {
  enter('configuration');
  await import('./config/runtime.js');
  const port = configureStartup(process.env);
  const production = process.env.NODE_ENV === 'production';

  // Load modules that capture origins only after validating and normalizing them.
  enter('application');
  const { default:app } = await import('./app.js');
  const { default:connectDB } = await import('./config/db.js');
  const { cleanupEvidence } = await import('./services/evidence.service.js');

  enter('mongodb');
  await connectDB();
  if (!production) {
    enter('evidence');
    const sweep = () => cleanupEvidence().catch(() => console.warn('Evidence cleanup will retry.'));
    sweep();
    setInterval(sweep, 300000).unref();
  }

  enter('http');
  const http = createServer(app);
  enter('socket_io');
  const { attachSockets } = await import('./config/socket.js');
  attachSockets(http);

  enter('listen');
  http.listen(port, production ? '0.0.0.0' : undefined);
  await once(http, 'listening');
  enter('ready');
}

startServer().catch(error => {
  const category = categoryFor(stage, error);
  process.stderr.write('[startup] failed stage=' + stage + ' category=' + category + '\n',
    () => process.exit(1));
});
