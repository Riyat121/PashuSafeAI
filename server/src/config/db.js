import { RENDER_DATABASE } from './startup.js';
import mongoose from 'mongoose';

const connectDB = async () => {
  const mongoUri = process.env.MONGO_URI;

  if (!mongoUri) {
    throw new Error('Missing MONGO_URI.');
  }

  const options = process.env.NODE_ENV === 'production' ? { maxPoolSize: 10 } : {};
  if (process.env.RENDER) options.dbName = RENDER_DATABASE;
  const connection = await mongoose.connect(mongoUri, options);

  return connection;
};

export default connectDB;
