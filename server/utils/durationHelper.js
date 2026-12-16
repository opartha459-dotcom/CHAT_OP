/**
 * Resolves { dateFrom, dateTo } for old data requests from a preset or custom dates.
 */
function resolveDurationRange({ durationPreset = '1_year', dateFrom = null, dateTo = null } = {}) {
  const now = new Date();
  if (durationPreset === 'all') {
    return { durationPreset: 'all', dateFrom: null, dateTo: null };
  }
  if (durationPreset === 'custom') {
    const parsedFrom = dateFrom ? new Date(dateFrom) : null;
    const parsedTo = dateTo ? new Date(dateTo) : now;
    return {
      durationPreset: 'custom',
      dateFrom: parsedFrom && !Number.isNaN(parsedFrom.getTime()) ? parsedFrom : null,
      dateTo: parsedTo && !Number.isNaN(parsedTo.getTime()) ? parsedTo : now
    };
  }
  const start = new Date(now);
  switch (durationPreset) {
    case '1_month':
      start.setMonth(start.getMonth() - 1);
      break;
    case '3_months':
      start.setMonth(start.getMonth() - 3);
      break;
    case '6_months':
      start.setMonth(start.getMonth() - 6);
      break;
    case '2_years':
      start.setFullYear(start.getFullYear() - 2);
      break;
    case '1_year':
    default:
      start.setFullYear(start.getFullYear() - 1);
      break;
  }
  return { durationPreset, dateFrom: start, dateTo: now };
}

function buildDateFilter(field, dateFrom, dateTo) {
  if (!dateFrom && !dateTo) return {};
  const cond = {};
  if (dateFrom) cond.$gte = new Date(dateFrom);
  if (dateTo) cond.$lte = new Date(dateTo);
  return { [field]: cond };
}

module.exports = { resolveDurationRange, buildDateFilter };
