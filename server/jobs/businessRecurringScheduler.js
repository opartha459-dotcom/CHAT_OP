const BusinessRecurringRule = require('../models/BusinessRecurringRule');
const { executeRecurringRule } = require('../controllers/businessAutomationController');

let intervalId = null;
let isRunning = false;

const processDueRecurringRules = async (app) => {
  if (isRunning) return;
  isRunning = true;
  try {
    const now = new Date();
    const dueRules = await BusinessRecurringRule.find({
      isActive: true,
      nextRunAt: { $lte: now }
    })
      .select('_id')
      .limit(25)
      .lean();

    const io = app?.get ? app.get('io') : null;
    for (const r of dueRules) {
      try {
        await executeRecurringRule(r._id, null, io);
      } catch (err) {
        console.error(`[BusinessAutomation] Rule ${r._id} failed:`, err.message);
      }
    }
  } catch (err) {
    console.error('[BusinessAutomation] Scheduler tick error:', err.message);
  } finally {
    isRunning = false;
  }
};

const initBusinessRecurringScheduler = (app) => {
  if (intervalId) return;
  // Check every 60 seconds for due recurring invoice rules
  intervalId = setInterval(() => {
    processDueRecurringRules(app);
  }, 60 * 1000);
  // Run initial check shortly after startup
  setTimeout(() => processDueRecurringRules(app), 5000);
};

module.exports = { initBusinessRecurringScheduler, processDueRecurringRules };
