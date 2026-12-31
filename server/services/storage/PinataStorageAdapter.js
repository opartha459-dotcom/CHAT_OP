const fs = require('fs');
const path = require('path');

class PinataStorageAdapter {
  constructor() {
    this.runtimeConfig = null;
  }

  configureRuntime(cfg = {}) {
    this.runtimeConfig = cfg;
  }

  _cleanVal(v = '') {
    const s = String(v || '').trim();
    if (!s || s.startsWith('your_pinata_')) return '';
    return s;
  }

  _cleanGateway(raw = '') {
    const fallback = 'https://gateway.pinata.cloud';
    const candidate = String(raw || '').trim().replace(/\/+$/, '');
    if (!candidate) return fallback;
    try {
      const parsed = new URL(candidate.startsWith('http') ? candidate : `https://${candidate}`);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return fallback;
      return parsed.origin + parsed.pathname.replace(/\/+$/, '');
    } catch {
      return fallback;
    }
  }

  getCredentials() {
    const jwt = this._cleanVal(this.runtimeConfig?.pinataJwt || process.env.PINATA_JWT);
    const apiKey = this._cleanVal(this.runtimeConfig?.pinataApiKey || process.env.PINATA_API_KEY);
    const secretKey = this._cleanVal(
      this.runtimeConfig?.pinataSecretKey ||
        process.env.PINATA_SECRET_KEY ||
        process.env.PINATA_SECRET_API_KEY
    );
    const gateway = this._cleanGateway(
      this.runtimeConfig?.pinataGatewayUrl ||
        process.env.PINATA_GATEWAY_URL ||
        process.env.PINATA_GATEWAY
    );
    return { jwt, apiKey, secretKey, gateway };
  }

  get isConfigured() {
    const { jwt, apiKey, secretKey } = this.getCredentials();
    return Boolean(jwt || (apiKey && secretKey));
  }

  getAuthHeaders() {
    const { jwt, apiKey, secretKey } = this.getCredentials();
    if (jwt) return { Authorization: `Bearer ${jwt}` };
    return {
      pinata_api_key: apiKey,
      pinata_secret_api_key: secretKey
    };
  }

  _deleteTempFile(filePath) {
    if (filePath && fs.existsSync(filePath)) {
      fs.unlink(filePath, () => {});
    }
  }

  async testConnection() {
    if (!this.isConfigured) {
      return { ok: false, message: 'Pinata credentials (PINATA_JWT or API Key + Secret) are not configured.' };
    }
    const res = await fetch('https://api.pinata.cloud/data/testAuthentication', {
      method: 'GET',
      headers: this.getAuthHeaders()
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { ok: false, message: data.error?.details || data.message || `Pinata auth failed (${res.status})` };
    }
    return { ok: true, message: data.message || 'Pinata connection verified.' };
  }

  async upload(file) {
    if (!this.isConfigured) {
      throw new Error('Pinata credentials are not configured.');
    }

    const { gateway } = this.getCredentials();
    const fileBuffer = await fs.promises.readFile(file.path);
    const form = new FormData();
    const blob = new Blob([fileBuffer], { type: file.mimetype || 'application/octet-stream' });
    form.append('file', blob, file.originalname || path.basename(file.path));
    form.append('pinataMetadata', JSON.stringify({ name: file.originalname || 'pulsechat-upload' }));

    try {
      const res = await fetch('https://api.pinata.cloud/pinning/pinFileToIPFS', {
        method: 'POST',
        headers: this.getAuthHeaders(),
        body: form
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.IpfsHash) {
        throw new Error(data.error?.details || data.error || `Pinata upload failed (${res.status})`);
      }

      return {
        url: `${gateway}/ipfs/${data.IpfsHash}`,
        cid: data.IpfsHash,
        fileName: file.originalname,
        fileSize: file.size,
        fileMimeType: file.mimetype,
        provider: 'pinata'
      };
    } finally {
      this._deleteTempFile(file.path);
    }
  }

  async delete(fileUrl) {
    try {
      if (!this.isConfigured || !fileUrl || !fileUrl.includes('/ipfs/')) return;
      const cid = fileUrl.split('/ipfs/')[1]?.split(/[?#]/)[0];
      if (!cid) return;
      await fetch(`https://api.pinata.cloud/pinning/unpin/${encodeURIComponent(cid)}`, {
        method: 'DELETE',
        headers: this.getAuthHeaders()
      }).catch(() => {});
    } catch {}
  }
}

module.exports = PinataStorageAdapter;
