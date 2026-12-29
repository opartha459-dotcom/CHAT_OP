import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useSocket } from './SocketContext';

const DEFAULT_FLAGS = {
  chatEnabled: true,
  statusesEnabled: true,
  callsEnabled: true,
  fileSharingEnabled: true,
  userRegistrationEnabled: true,
  notificationsEnabled: true,
  voiceMessagesEnabled: true,
  pollsEnabled: true,
  announcementsEnabled: true,
  e2eeEnabled: true,
  customAvatarUpload: true,
  allowOldDataRequests: true,
  imageUploadEnabled: true,
  maxVideoDurationSeconds: 60,
  mediaQuotaPeriod: 'unlimited',
  mediaQuotaCustomDays: 7,
  maxPhotoUploadsPerPeriod: 0,
  maxVideoUploadsPerPeriod: 0,
  friendMatchEnabled: true,
  locationMatchingEnabled: true,
  exploreAppsEnabled: true,
  developerModeEnabled: true,
  businessManagementEnabled: true,
  businessCreationEnabled: true,
  businessApprovalRequired: false,
  businessVerificationRequired: true,
  maxBusinessesPerUser: 5,
  businessCustomersEnabled: true,
  businessProductsEnabled: true,
  businessInventoryEnabled: true,
  businessBillingEnabled: true,
  businessGstEnabled: true,
  businessUpiQrEnabled: true,
  businessPdfEnabled: true,
  businessExcelExportEnabled: true,
  businessAnnouncementsEnabled: true,
  businessStoriesEnabled: true,
  businessStaffEnabled: true,
  businessAnalyticsEnabled: true,
  businessAccentColor: '#f97316',
  staffAccentColor: '#3b82f6',
  customerAccentColor: '#10b981',
  defaultMatchingRadius: 50,
  maximumMatchingRadius: 500
};

const DEFAULT_MENTION_CAPSULES = {
  official: { bgColor: '#7c3aed', textColor: '#ffffff', borderColor: '#c084fc', shape: 'pill', animation: 'glow' },
  user: { bgColor: '#1e293b', textColor: '#38bdf8', borderColor: '#0ea5e9', shape: 'pill', animation: 'none' }
};

export const getMentionCapsuleClasses = (shape = 'pill', animation = 'none') => {
  const shapeCls =
    shape === 'square'
      ? 'rounded-sm'
      : shape === 'rounded'
        ? 'rounded-lg'
        : shape === 'tag'
          ? 'rounded-l-full rounded-r-sm'
          : 'rounded-full';
  const animCls =
    animation === 'pulse'
      ? 'animate-pulse'
      : animation === 'bounce'
        ? 'animate-bounce'
        : animation === 'glow'
          ? 'shadow-[0_0_10px_rgba(168,85,247,0.55)]'
          : '';
  return `inline-flex items-center px-1.5 py-0.2 mx-0.5 text-[11px] font-bold border align-baseline transition ${shapeCls} ${animCls}`;
};

const FeatureFlagsContext = createContext({
  featureFlags: DEFAULT_FLAGS,
  mentionCapsuleConfig: DEFAULT_MENTION_CAPSULES,
  isFeatureEnabled: () => true,
  refreshFeatureFlags: () => {}
});

export const FeatureFlagsProvider = ({ children }) => {
  const { socket } = useSocket();
  const [featureFlags, setFeatureFlags] = useState(DEFAULT_FLAGS);
  const [mentionCapsuleConfig, setMentionCapsuleConfig] = useState(DEFAULT_MENTION_CAPSULES);

  const fetchFlags = useCallback(async () => {
    try {
      const res = await fetch('/api/system/features');
      const data = await res.json();
      if (data.success && data.featureFlags) {
        setFeatureFlags((prev) => ({
          ...prev,
          ...data.featureFlags
        }));
      }
      if (data.success && data.mentionCapsuleConfig) {
        setMentionCapsuleConfig((prev) => ({
          ...prev,
          ...data.mentionCapsuleConfig
        }));
      }
    } catch (err) {
      // Keep optimistic defaults on network error
    }
  }, []);

  useEffect(() => {
    fetchFlags();
  }, [fetchFlags]);

  useEffect(() => {
    if (!socket) return;

    const handleFeaturesUpdated = (updatedFlags) => {
      if (updatedFlags && typeof updatedFlags === 'object') {
        setFeatureFlags((prev) => ({
          ...prev,
          ...updatedFlags
        }));
      }
    };

    const handleMentionStyleUpdated = (updatedCap) => {
      if (updatedCap && typeof updatedCap === 'object') {
        setMentionCapsuleConfig((prev) => ({ ...prev, ...updatedCap }));
      }
    };

    socket.on('system:features_updated', handleFeaturesUpdated);
    socket.on('system:mention_style_updated', handleMentionStyleUpdated);

    return () => {
      socket.off('system:features_updated', handleFeaturesUpdated);
      socket.off('system:mention_style_updated', handleMentionStyleUpdated);
    };
  }, [socket]);

  const isFeatureEnabled = useCallback(
    (featureKey) => {
      if (!featureKey) return true;
      if (featureFlags[featureKey] !== undefined) {
        return featureFlags[featureKey] !== false;
      }
      // Check alias mappings
      const aliasMap = {
        chat: 'chatEnabled',
        status: 'statusesEnabled',
        statuses: 'statusesEnabled',
        calls: 'callsEnabled',
        fileSharing: 'fileSharingEnabled',
        files: 'fileSharingEnabled',
        registration: 'userRegistrationEnabled',
        notifications: 'notificationsEnabled',
        voice: 'voiceMessagesEnabled',
        polls: 'pollsEnabled',
        announcements: 'announcementsEnabled',
        e2ee: 'e2eeEnabled',
        customAvatarUpload: 'customAvatarUpload',
        allowOldDataRequests: 'allowOldDataRequests',
        oldDataRequests: 'allowOldDataRequests'
      };
      const key = aliasMap[featureKey] || featureKey;
      return featureFlags[key] !== false;
    },
    [featureFlags]
  );

  return (
    <FeatureFlagsContext.Provider
      value={{
        featureFlags,
        mentionCapsuleConfig,
        isFeatureEnabled,
        refreshFeatureFlags: fetchFlags
      }}
    >
      {children}
    </FeatureFlagsContext.Provider>
  );
};

export const useFeatureFlags = () => useContext(FeatureFlagsContext);
