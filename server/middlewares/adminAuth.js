const { ALL_PERMISSION_KEYS, sanitizePermissions } = require('../config/permissions');

/**
 * Resolve effective RBAC capabilities for an authenticated user.
 * Super Admin (role === 'admin') always has full system-level access.
 * For regular/custom-role users, directPermissions are merged with role permissions.
 */
const resolveUserAccess = (user) => {
  if (!user) {
    return {
      isSuperAdmin: false,
      customRole: null,
      effectivePermissions: [],
      directPermissions: []
    };
  }

  if (user.role === 'admin') {
    return {
      isSuperAdmin: true,
      customRole: null,
      effectivePermissions: [...ALL_PERMISSION_KEYS],
      directPermissions: []
    };
  }

  const roleDoc = user.customRole && typeof user.customRole === 'object' ? user.customRole : null;
  const rolePermissions = roleDoc ? sanitizePermissions(roleDoc.permissions) : [];
  const directPermissions = sanitizePermissions(user.directPermissions || []);

  // Merge: role permissions + direct per-user overrides (deduplicated)
  const effectivePermissions = [...new Set([...rolePermissions, ...directPermissions])];

  return {
    isSuperAdmin: false,
    customRole: roleDoc
      ? {
          _id: roleDoc._id,
          name: roleDoc.name,
          slug: roleDoc.slug,
          description: roleDoc.description || '',
          permissions: rolePermissions,
          pageAccess: roleDoc.pageAccess || {
            chats: true,
            stories: true,
            calls: true,
            communities: true,
            settings: true
          },
          restrictedMessages: roleDoc.restrictedMessages || {}
        }
      : null,
    effectivePermissions,
    directPermissions
  };
};

/**
 * Allows Super Admin or any user with at least 1 effective permission.
 */
const requireAdmin = (req, res, next) => {
  const access = resolveUserAccess(req.user);
  if (!access.isSuperAdmin && access.effectivePermissions.length === 0) {
    return res.status(403).json({
      success: false,
      message: 'Access denied. Administrative privileges required.'
    });
  }
  req.rbac = access;
  next();
};

/**
 * Strictly requires Super Admin (role === 'admin').
 * Custom roles can NEVER bypass this — unless they also hold roles.manage.
 * Pass allowRolesManage=true to open the route to roles.manage holders too.
 */
const requireSuperAdmin = (req, res, next) => {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({
      success: false,
      message: 'Access denied. Super Admin privileges required.'
    });
  }
  req.rbac = resolveUserAccess(req.user);
  next();
};

/**
 * requireSuperAdmin OR requirePermission('roles.manage').
 * Used for role CRUD routes that Super Admin can delegate.
 */
const requireSuperAdminOrRolesManager = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ success: false, message: 'Authentication required.' });
  }
  const access = resolveUserAccess(req.user);
  if (access.isSuperAdmin || access.effectivePermissions.includes('roles.manage')) {
    req.rbac = access;
    return next();
  }
  return res.status(403).json({
    success: false,
    message: 'Access denied. Super Admin or Roles Manager privileges required.'
  });
};

/**
 * Enforces a specific granular permission.
 */
const requirePermission = (permissionKey) => (req, res, next) => {
  const access = req.rbac || resolveUserAccess(req.user);
  if (access.isSuperAdmin || access.effectivePermissions.includes(permissionKey)) {
    req.rbac = access;
    return next();
  }
  return res.status(403).json({
    success: false,
    message: `Access denied. Missing required permission: ${permissionKey}`
  });
};

/**
 * Enforces that the user has at least one of the listed permissions.
 */
const requireAnyPermission = (permissionKeys = []) => (req, res, next) => {
  const access = req.rbac || resolveUserAccess(req.user);
  if (
    access.isSuperAdmin ||
    permissionKeys.some((k) => access.effectivePermissions.includes(k))
  ) {
    req.rbac = access;
    return next();
  }
  return res.status(403).json({
    success: false,
    message: 'Access denied. Insufficient permissions.'
  });
};

module.exports = {
  resolveUserAccess,
  requireAdmin,
  requireAdminAccess: requireAdmin,
  requireSuperAdmin,
  requireSuperAdminOrRolesManager,
  requirePermission,
  requireAnyPermission
};
