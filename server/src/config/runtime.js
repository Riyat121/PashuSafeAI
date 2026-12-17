// Hosted services use injected variables only. Preserve local development files.
if (process.env.NODE_ENV !== 'production' && !process.env.RENDER) {
  const { default: dotenv } = await import('dotenv');
  dotenv.config({ quiet:true, path:process.env.DOTENV_CONFIG_PATH || '.env' });
}
