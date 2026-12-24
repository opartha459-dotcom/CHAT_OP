const multer = require('multer');
const path = require('path');
const fs = require('fs');
const os = require('os');

// Determine upload directory: local ../uploads or OS tempdir (e.g. /tmp for serverless/Lambda)
let uploadDir = path.join(__dirname, '../uploads');

function getSafeUploadDir() {
  try {
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    return uploadDir;
  } catch (err) {
    // In serverless / read-only environments (like Vercel / Lambda /var/task), fall back to /tmp
    const tmpUploadDir = path.join(os.tmpdir(), 'pulsechat_uploads');
    try {
      if (!fs.existsSync(tmpUploadDir)) {
        fs.mkdirSync(tmpUploadDir, { recursive: true });
      }
      return tmpUploadDir;
    } catch (tmpErr) {
      console.warn('[Upload] Falling back to os.tmpdir():', tmpErr.message);
      return os.tmpdir();
    }
  }
}

uploadDir = getSafeUploadDir();

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    const sanitizedName = file.originalname.replace(/[^a-zA-Z0-9.-]/g, '_');
    cb(null, `${uniqueSuffix}-${sanitizedName}`);
  }
});

const BLOCKED_EXTENSIONS = new Set([
  '.js', '.mjs', '.cjs', '.ts', '.tsx', '.jsx',
  '.html', '.htm', '.xhtml', '.svg', '.svgz', '.xml', '.xslt',
  '.php', '.php3', '.php4', '.php5', '.phtml', '.phar',
  '.py', '.pyc', '.pyo', '.rb', '.pl', '.pm', '.cgi',
  '.sh', '.bash', '.zsh', '.ksh', '.fish',
  '.bat', '.cmd', '.ps1', '.psm1', '.psd1',
  '.vbs', '.vbe', '.wsf', '.wsh', '.hta',
  '.exe', '.dll', '.sys', '.drv', '.msi', '.msp', '.mst',
  '.com', '.scr', '.pif', '.cpl', '.lnk', '.reg',
  '.jar', '.war', '.ear', '.class', '.apk', '.ipa', '.dex',
  '.jsp', '.jspx', '.asp', '.aspx', '.ashx', '.asmx', '.cfm',
  '.iso', '.dmg', '.app', '.deb', '.rpm', '.run', '.bin', '.elf',
  '.htaccess', '.htpasswd', '.env', '.ini', '.conf'
]);

const ALLOWED_EXTENSIONS = new Set([
  // Safe raster images (no SVG to prevent script injection)
  '.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp', '.avif',
  // Safe video
  '.mp4', '.webm', '.mov', '.m4v', '.ogv',
  // Safe audio
  '.mp3', '.wav', '.ogg', '.m4a', '.aac', '.flac',
  // Safe documents & archives
  '.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx',
  '.csv', '.txt', '.rtf', '.zip'
]);

const ALLOWED_MIMES = new Set([
  'image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/bmp', 'image/avif',
  'video/mp4', 'video/webm', 'video/quicktime', 'video/x-m4v', 'video/ogg',
  'audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/x-wav', 'audio/ogg', 'audio/webm',
  'audio/mp4', 'audio/x-m4a', 'audio/aac', 'audio/flac',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/csv', 'text/plain', 'application/rtf',
  'application/zip', 'application/x-zip-compressed'
]);

const BLOCKED_MIMES = new Set([
  'image/svg+xml',
  'text/html',
  'application/xhtml+xml',
  'text/javascript',
  'application/javascript',
  'application/x-javascript',
  'application/x-httpd-php',
  'application/x-php',
  'application/x-sh',
  'application/x-csh',
  'application/x-python-code',
  'text/x-python',
  'application/x-msdownload',
  'application/x-msdos-program',
  'application/x-executable',
  'application/x-dosexec',
  'application/x-bat',
  'application/x-msi',
  'application/java-archive',
  'application/vnd.android.package-archive',
  'text/xml',
  'application/xml'
]);

const fileFilter = (req, file, cb) => {
  const originalName = String(file.originalname || '').trim().toLowerCase();
  const mime = String(file.mimetype || '').trim().toLowerCase();
  const ext = path.extname(originalName);

  // Reject missing/unknown dangerous extensions or blocked MIME types immediately
  if (!ext || BLOCKED_EXTENSIONS.has(ext) || BLOCKED_MIMES.has(mime)) {
    return cb(new Error('Security block: executable, script, HTML, or SVG files are not allowed.'), false);
  }

  // Reject double-extension spoofing (e.g. "shell.php.jpg" or "script.js.png")
  const nameParts = originalName.split('.');
  if (nameParts.length > 2) {
    for (let i = 1; i < nameParts.length - 1; i++) {
      if (BLOCKED_EXTENSIONS.has(`.${nameParts[i]}`)) {
        return cb(new Error('Security block: suspicious double-extension filename rejected.'), false);
      }
    }
  }

  if (!ALLOWED_EXTENSIONS.has(ext)) {
    return cb(new Error(`Unsupported file extension: ${ext}`), false);
  }

  if (mime && !ALLOWED_MIMES.has(mime)) {
    return cb(new Error(`Unsupported file type: ${mime}`), false);
  }

  return cb(null, true);
};

const upload = multer({
  storage,
  limits: {
    fileSize: 50 * 1024 * 1024 // 50MB max limit
  },
  fileFilter
});

upload.uploadDir = uploadDir;
module.exports = upload;
