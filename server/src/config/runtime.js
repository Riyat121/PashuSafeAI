import 'dotenv/config';

if (process.env.NODE_ENV === 'production') {
  process.env.CLIENT_URL ||= process.env.RENDER_EXTERNAL_URL || '';
}
