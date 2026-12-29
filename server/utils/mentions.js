const Conversation = require('../models/Conversation');
const User = require('../models/User');
const Mention = require('../models/Mention');
const { sendGenericPushNotification } = require('./webPush');

const stripHtml = (input = '') =>
  String(input || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const extractMentionUsernames = (text = '') => {
  const plain = stripHtml(text);
  if (!plain || !plain.includes('@')) return [];
  const matches = plain.match(/(?:^|\s)@([a-zA-Z0-9_]{2,32})\b/g) || [];
  const set = new Set();
  for (const m of matches) {
    const clean = m.trim().slice(1).toLowerCase();
    if (clean) set.add(clean);
    if (set.size >= 50) break;
  }
  return Array.from(set);
};

const getUserContactIds = async (userId) => {
  if (!userId) return [];
  const ids = await Conversation.distinct('participants', {
    participants: userId
  });
  const selfStr = String(userId);
  return ids.map(String).filter((id) => id && id !== selfStr);
};

/**
 * Notify ONLY valid mentioned users:
 * - In chat/group: allowedUserIds MUST be conversation.participants (outsiders NEVER notified)
 * - In user stories: allowedUserIds MUST be sender's contact IDs (strangers NEVER notified)
 * - In admin official stories: pass allowAll = true
 */
const notifyMentionedUsers = async ({
  io,
  sender,
  text,
  contextType = 'chat', // 'chat' | 'story' | 'official_story'
  allowedUserIds = null,
  allowAll = false,
  conversationId = null,
  storyId = null,
  url = '/chat'
}) => {
  try {
    const handles = extractMentionUsernames(text);
    if (handles.length === 0) return [];

    const senderId = String(sender?._id || sender || '');
    const includesPulseHandle = handles.includes('pulse') || handles.includes('pulsechat');
    const query = {
      username: { $in: handles }
    };

    // Always allow mentioning PulseChat Official & Admin accounts from ANY chat or story
    if (!allowAll) {
      const allowedList = Array.isArray(allowedUserIds)
        ? allowedUserIds.map(String).filter((id) => id && id !== senderId)
        : [];
      const scopeOr = [
        { isOfficial: true },
        { role: { $in: ['admin', 'super_admin'] } }
      ];
      if (allowedList.length > 0) {
        scopeOr.unshift({ _id: { $in: allowedList } });
      }
      query.$and = [{ $or: scopeOr }];
      if (senderId) query._id = { $ne: senderId };
    } else if (senderId) {
      query._id = { $ne: senderId };
    }

    const recipients = await User.find(query).select('_id username role isOfficial').lean();
    if (recipients.length === 0 && !includesPulseHandle) return [];

    const senderLabel = sender?.nickname || sender?.username || 'Someone';
    const title =
      contextType === 'story' || contextType === 'official_story'
        ? `${senderLabel} mentioned you in a story`
        : `${senderLabel} mentioned you`;
    const body = stripHtml(text).slice(0, 120) || 'Tap to view mention';

    const officialHit =
      includesPulseHandle ||
      recipients.some((r) => r.isOfficial || ['admin', 'super_admin'].includes(r.role));

    // Persist privacy-safe mention record(s) so users & admins can review them later (snippet only)
    const mentionDocs = [];
    for (const r of recipients) {
      mentionDocs.push({
        sender: sender?._id || sender,
        recipient: r._id,
        isOfficialMention: Boolean(r.isOfficial || ['admin', 'super_admin'].includes(r.role)),
        contextType,
        conversationId: conversationId || null,
        storyId: storyId || null,
        preview: body.slice(0, 240)
      });
    }
    if (includesPulseHandle && !recipients.some((r) => r.isOfficial)) {
      mentionDocs.push({
        sender: sender?._id || sender,
        recipient: null,
        isOfficialMention: true,
        contextType,
        conversationId: conversationId || null,
        storyId: storyId || null,
        preview: body.slice(0, 240)
      });
    }
    if (mentionDocs.length > 0 && (sender?._id || sender)) {
      await Mention.insertMany(mentionDocs).catch(() => {});
    }

    if (io && officialHit) {
      io.to('admin:room').emit('mention:notification', {
        type: contextType,
        fromUser: senderLabel,
        target: 'official',
        conversationId: conversationId ? String(conversationId) : null,
        storyId: storyId ? String(storyId) : null,
        preview: body,
        createdAt: new Date().toISOString()
      });
    }

    for (const r of recipients) {
      const rid = String(r._id);
      if (io) {
        io.to(`user:${rid}`).emit('mention:notification', {
          type: contextType,
          fromUser: senderLabel,
          conversationId: conversationId ? String(conversationId) : null,
          storyId: storyId ? String(storyId) : null,
          preview: body,
          createdAt: new Date().toISOString()
        });
      }
      sendGenericPushNotification(rid, {
        type: 'mention',
        title,
        body,
        url,
        tag: `mention-${contextType}-${conversationId || storyId || rid}`
      }).catch(() => {});
    }

    return recipients.map((r) => String(r._id));
  } catch (err) {
    console.warn('[Mention Notify]', err.message);
    return [];
  }
};

module.exports = {
  extractMentionUsernames,
  getUserContactIds,
  notifyMentionedUsers
};
