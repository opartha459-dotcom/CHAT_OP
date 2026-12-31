const path = require('path');
const dotenv = require('dotenv');

dotenv.config({
  path: path.resolve(__dirname, '..', '.env')
});

const NODE_ENV = process.env.NODE_ENV || 'development';
const isProduction = NODE_ENV === 'production';
const isDevelopment = !isProduction;
const PORT = Number(process.env.PORT) || 5000;

const DEVELOPMENT_ORIGINS = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  'https://sendmechat.vercel.app'
];

function getProductionOrigin() {
  if (!isProduction) return null;
  const clientUrl = process.env.CLIENT_URL?.trim();
  if (!clientUrl) {
    throw new Error('CLIENT_URL is missing in production!');
  }
  const parsedUrl = new URL(clientUrl);
  if (parsedUrl.protocol !== 'https:') {
    throw new Error('Production frontend must use HTTPS.');
  }
  return parsedUrl.origin;
}

const env = {
  NODE_ENV,
  isProduction,
  isDevelopment,
  PORT,
  CLIENT_URL: process.env.CLIENT_URL?.trim() || '',
  ALLOWED_ORIGINS: isProduction ? [getProductionOrigin()].filter(Boolean) : DEVELOPMENT_ORIGINS,
  MONGODB_URI: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/pulsechat',
  JWT_SECRET: process.env.JWT_SECRET || '',
  JWT_REFRESH_SECRET: process.env.JWT_REFRESH_SECRET || '',
  CLOUDINARY: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME || '',
    apiKey: process.env.CLOUDINARY_API_KEY || '',
    apiSecret: process.env.CLOUDINARY_API_SECRET || ''
  },
  PINATA: {
    jwt: process.env.PINATA_JWT || '',
    apiKey: process.env.PINATA_API_KEY || '',
    secretKey: process.env.PINATA_SECRET_KEY || process.env.PINATA_SECRET_API_KEY || '',
    gatewayUrl: process.env.PINATA_GATEWAY_URL || process.env.PINATA_GATEWAY || 'https://gateway.pinata.cloud'
  }
};

module.exports = env;
