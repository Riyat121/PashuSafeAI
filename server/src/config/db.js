import mongoose from 'mongoose';

const connectDB = async () => {
  const mongoUri = process.env.MONGO_URI;

  if (!mongoUri) {
    throw new Error('MONGO_URI is not configured. Set it in server/.env.');
  }

  const connection = await mongoose.connect(mongoUri, process.env.NODE_ENV === 'production' ? { maxPoolSize:10 } : {});
  console.log('MongoDB connected');

  return connection;
};

export default connectDB;
