/**
 * Standard Option A file naming helper: "{date}_{timeframe}.png"
 * Examples: "2026-10-30_1h.png", "2026-10-30_4h.png", "2026-10-30_1d.png"
 */
export function formatOptionAFileName(dateString, timeframe) {
  const sanitizedTf = timeframe.toLowerCase().replace(/\s+/g, '');
  return `${dateString}_${sanitizedTf}.png`;
}

/**
 * Parses an Option A filename into date and timeframe components
 */
export function parseOptionAFileName(fileName) {
  const match = fileName.match(/^(\d{4}-\d{2}-\d{2})_([a-z0-9]+)\.png$/i);
  if (!match) return null;
  return {
    date: match[1],
    timeframe: match[2],
  };
}

/**
 * Generates a professional session folder name (Option 2 format):
 * "Session-01 (09-30 AM)", "Session-02 (02-15 PM)"
 */
export function generateSessionFolderName(sessionNumber = 1, date = new Date()) {
  let hours = date.getHours();
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12;
  hours = hours ? hours : 12; // 0 becomes 12
  const hh = String(hours).padStart(2, '0');
  const sNum = String(sessionNumber).padStart(2, '0');
  return `Session-${sNum} (${hh}-${minutes} ${ampm})`;
}

/**
 * Builds the complete professional nested folder hierarchy names:
 * Main Folder -> Year -> Month -> Week -> Day -> Session (Option 2)
 *
 * Hierarchy breakdown:
 * - Year: "2026"
 * - Month: "11-November" (zero-padded prefix keeps chronological sorting)
 * - Week: "Week-46 (Nov 09 - Nov 15)" (ISO week with dates range)
 * - Day: "2026-11-11 (Wednesday)"
 * - Session: "Session-01 (09-30 AM)"
 */
export function getHierarchyFolderNames(dateString, sessionNumber = 1, customDate = new Date()) {
  const [yearStr, monthStr, dayStr] = dateString.split('-').map(Number);
  const dateObj = new Date(yearStr, monthStr - 1, dayStr);

  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];
  const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  const yyyy = String(yearStr);
  const mm = String(monthStr).padStart(2, '0');
  const monthFolder = `${mm}-${monthNames[monthStr - 1]}`;

  // ISO-8601 Week calculation
  const target = new Date(dateObj.valueOf());
  const dayNr = (dateObj.getDay() + 6) % 7; // 0 = Monday, 6 = Sunday
  target.setDate(target.getDate() - dayNr + 3);
  const firstThursday = target.valueOf();
  target.setMonth(0, 1);
  if (target.getDay() !== 4) {
    target.setMonth(0, 1 + ((4 - target.getDay()) + 7) % 7);
  }
  const weekNumber = 1 + Math.ceil((firstThursday - target) / 604800000);
  const ww = String(weekNumber).padStart(2, '0');

  // Week start (Monday) and end (Sunday) labels
  const monday = new Date(dateObj);
  monday.setDate(dateObj.getDate() - dayNr);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);

  const shortMonths = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const monStr = `${shortMonths[monday.getMonth()]} ${String(monday.getDate()).padStart(2, '0')}`;
  const sunStr = `${shortMonths[sunday.getMonth()]} ${String(sunday.getDate()).padStart(2, '0')}`;
  const weekFolder = `Week-${ww} (${monStr} - ${sunStr})`;

  const dayName = dayNames[dateObj.getDay()];
  const dd = String(dayStr).padStart(2, '0');
  const dayFolder = `${yyyy}-${mm}-${dd} (${dayName})`;

  const sessionFolder = generateSessionFolderName(sessionNumber, customDate);

  return {
    year: yyyy,
    monthFolder,
    weekFolder,
    dayFolder,
    sessionFolder,
  };
}

