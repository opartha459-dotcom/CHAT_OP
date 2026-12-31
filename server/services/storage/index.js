const LocalStorageAdapter = require('./LocalStorageAdapter');
const CloudinaryStorageAdapter = require('./CloudinaryStorageAdapter');
const PinataStorageAdapter = require('./PinataStorageAdapter');

class StorageService {
  constructor() {
    this.localAdapter = new LocalStorageAdapter();
    this.cloudinaryAdapter = new CloudinaryStorageAdapter();
    this.pinataAdapter = new PinataStorageAdapter();
    this._cachedConfig = null;
    this._cacheAt = 0;
  }

  invalidateCache() {
    this._cachedConfig = null;
    this._cacheAt = 0;
  }

  async getRuntimeStorageConfig() {
    const now = Date.now();
    if (this._cachedConfig && now - this._cacheAt < 10000) {
      return this._cachedConfig;
    }
    try {
      const SystemConfig = require('../../models/SystemConfig');
      const cfg = await SystemConfig.findOne({ key: 'system_settings' }).select('storageConfig featureFlags').lean();
      const sc = cfg?.storageConfig || {};
      const ff = cfg?.featureFlags || {};
      this._cachedConfig = {
        activeProvider: sc.activeProvider || (process.env.STORAGE_PROVIDER || 'auto').toLowerCase(),
        uploadsEnabled: sc.uploadsEnabled !== false && ff.fileSharingEnabled !== false,
        cloudinaryCloudName: sc.cloudinaryCloudName || '',
        cloudinaryApiKey: sc.cloudinaryApiKey || '',
        cloudinaryApiSecret: sc.cloudinaryApiSecret || '',
        pinataJwt: sc.pinataJwt || '',
        pinataApiKey: sc.pinataApiKey || '',
        pinataSecretKey: sc.pinataSecretKey || '',
        pinataGatewayUrl:
          sc.pinataGatewayUrl ||
          process.env.PINATA_GATEWAY_URL ||
          process.env.PINATA_GATEWAY ||
          'https://gateway.pinata.cloud'
      };
      this._cacheAt = now;

      this.pinataAdapter.configureRuntime(this._cachedConfig);
      const effectiveCloudName = this._cachedConfig.cloudinaryCloudName || process.env.CLOUDINARY_CLOUD_NAME || '';
      const effectiveApiKey = this._cachedConfig.cloudinaryApiKey || process.env.CLOUDINARY_API_KEY || '';
      const effectiveApiSecret = this._cachedConfig.cloudinaryApiSecret || process.env.CLOUDINARY_API_SECRET || '';
      if (effectiveCloudName && effectiveApiKey && effectiveApiSecret) {
        const cloudinary = require('cloudinary').v2;
        cloudinary.config({
          cloud_name: effectiveCloudName,
          api_key: effectiveApiKey,
          api_secret: effectiveApiSecret
        });
        this.cloudinaryAdapter.isConfigured = true;
      } else if (process.env.CLOUDINARY_URL) {
        this.cloudinaryAdapter.isConfigured = true;
      } else {
        this.cloudinaryAdapter.isConfigured = false;
      }
      return this._cachedConfig;
    } catch {
      return {
        activeProvider: (process.env.STORAGE_PROVIDER || 'auto').toLowerCase(),
        uploadsEnabled: true
      };
    }
  }

  async getAdapter() {
    const cfg = await this.getRuntimeStorageConfig();
    const provider = (cfg.activeProvider || 'auto').toLowerCase();
    if (provider === 'local') return this.localAdapter;
    if (provider === 'pinata') {
      if (!this.pinataAdapter.isConfigured) {
        throw new Error('Pinata is selected as active storage provider, but Pinata credentials are not configured.');
      }
      return this.pinataAdapter;
    }
    if (provider === 'cloudinary') {
      if (!this.cloudinaryAdapter.isConfigured) {
        throw new Error('Cloudinary is selected as active storage provider, but Cloudinary credentials are not configured.');
      }
      return this.cloudinaryAdapter;
    }
    if (this.cloudinaryAdapter.isConfigured) return this.cloudinaryAdapter;
    if (this.pinataAdapter.isConfigured) return this.pinataAdapter;
    return this.localAdapter;
  }

  async upload(file, { bypassUploadToggle = false } = {}) {
    const cfg = await this.getRuntimeStorageConfig();
    if (!bypassUploadToggle && cfg.uploadsEnabled === false) {
      throw new Error('File uploads are currently disabled by the administrator.');
    }

    const adapter = await this.getAdapter();
    try {
      return await adapter.upload(file);
    } catch (err) {
      console.error('[StorageService] Upload failed:', err.message);
      throw new Error(`File upload failed: ${err.message}`);
    }
  }

  async testProvider(provider) {
    await this.getRuntimeStorageConfig();
    if (provider === 'pinata') return await this.pinataAdapter.testConnection();
    if (provider === 'cloudinary') {
      if (!this.cloudinaryAdapter.isConfigured) {
        return { ok: false, message: 'Cloudinary credentials are not configured.' };
      }
      try {
        const cloudinary = require('cloudinary').v2;
        const ping = await cloudinary.api.ping();
        return { ok: ping?.status === 'ok', message: 'Cloudinary connection verified.' };
      } catch (err) {
        return { ok: false, message: err.message || 'Cloudinary ping failed.' };
      }
    }
    return { ok: true, message: 'Local disk storage is available.' };
  }

  async delete(fileUrl) {
    if (fileUrl && fileUrl.includes('cloudinary.com')) {
      return await this.cloudinaryAdapter.delete(fileUrl);
    }
    if (fileUrl && fileUrl.includes('/ipfs/')) {
      return await this.pinataAdapter.delete(fileUrl);
    }
    return await this.localAdapter.delete(fileUrl);
  }
}

module.exports = new StorageService();
