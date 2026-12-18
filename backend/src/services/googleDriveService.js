import { Readable } from 'stream';
import { getDriveClient } from '../config/googleDrive.js';
import { ENV } from '../config/env.js';
import {
  formatOptionAFileName,
  getHierarchyFolderNames,
  generateSessionFolderName,
} from '../utils/naming.js';

/**
 * In-memory cache for Google Drive folder IDs to minimize redundant Drive API calls.
 * Key: `${parentId || 'root'}:${folderName}` => Value: folderId
 */
const folderCache = new Map();

/**
 * Searches for an existing folder by name under a given parent.
 */
async function findSubfolder(drive, folderName, parentId) {
  const cacheKey = `${parentId || 'root'}:${folderName}`;
  if (folderCache.has(cacheKey)) {
    return folderCache.get(cacheKey);
  }

  const escapedName = folderName.replace(/'/g, "\\'");
  const q = parentId
    ? `'${parentId}' in parents and name = '${escapedName}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`
    : `name = '${escapedName}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;

  const res = await drive.files.list({
    q,
    fields: 'files(id, name)',
    spaces: 'drive',
  });

  const folderId = res.data.files?.[0]?.id || null;
  if (folderId) {
    folderCache.set(cacheKey, folderId);
  }
  return folderId;
}

/**
 * Gets an existing subfolder or creates a new one if it does not exist yet.
 */
async function getOrCreateSubfolder(drive, folderName, parentId) {
  const existingId = await findSubfolder(drive, folderName, parentId);
  if (existingId) return existingId;

  const createRes = await drive.files.create({
    requestBody: {
      name: folderName,
      mimeType: 'application/vnd.google-apps.folder',
      parents: parentId ? [parentId] : [],
    },
    fields: 'id, name',
  });

  const createdId = createRes.data.id;
  const cacheKey = `${parentId || 'root'}:${folderName}`;
  folderCache.set(cacheKey, createdId);
  return createdId;
}

/**
 * Resolves or creates the nested hierarchy down to the Day folder:
 * Root -> Year (YYYY) -> Month (MM-MonthName) -> Week (Week-WW) -> Day (YYYY-MM-DD)
 */
async function getOrCreateHierarchyFolders(drive, rootFolderId, dateString) {
  const hierarchy = getHierarchyFolderNames(dateString);

  // 1. Year folder (e.g. "2026")
  const yearId = await getOrCreateSubfolder(drive, hierarchy.year, rootFolderId);

  // 2. Month folder (e.g. "11-November")
  const monthId = await getOrCreateSubfolder(drive, hierarchy.monthFolder, yearId);

  // 3. Week folder (e.g. "Week-46 (Nov 09 - Nov 15)")
  const weekId = await getOrCreateSubfolder(drive, hierarchy.weekFolder, monthId);

  // 4. Day folder (e.g. "2026-11-11 (Wednesday)")
  const dayId = await getOrCreateSubfolder(drive, hierarchy.dayFolder, weekId);

  return {
    yearId,
    monthId,
    weekId,
    dayId,
    hierarchyNames: hierarchy,
  };
}

/**
 * Resolves existing Day folder without creating new folders if not present.
 */
async function findHierarchyFolders(drive, rootFolderId, dateString) {
  const hierarchy = getHierarchyFolderNames(dateString);

  const yearId = await findSubfolder(drive, hierarchy.year, rootFolderId);
  if (!yearId) return null;

  const monthId = await findSubfolder(drive, hierarchy.monthFolder, yearId);
  if (!monthId) return null;

  const weekId = await findSubfolder(drive, hierarchy.weekFolder, monthId);
  if (!weekId) return null;

  const dayId = await findSubfolder(drive, hierarchy.dayFolder, weekId);
  if (!dayId) return null;

  return {
    yearId,
    monthId,
    weekId,
    dayId,
    hierarchyNames: hierarchy,
  };
}

/**
 * Resolves or creates the active Session folder inside the Day folder (Option 2):
 * "Session-01 (09-30 AM)", "Session-02 (02-15 PM)", etc.
 */
async function resolveSessionFolder(drive, dayId, { sessionName, isNewSession }) {
  // Query all existing session folders inside this Day folder
  const res = await drive.files.list({
    q: `'${dayId}' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed = false`,
    fields: 'files(id, name, createdTime)',
    orderBy: 'createdTime asc',
    spaces: 'drive',
  });

  const existingSessions = res.data.files || [];

  // Case 1: Specific session name explicitly requested
  if (sessionName) {
    const matched = existingSessions.find((s) => s.name === sessionName);
    if (matched) {
      return { sessionId: matched.id, sessionName: matched.name, allSessions: existingSessions };
    }
    const newId = await getOrCreateSubfolder(drive, sessionName, dayId);
    const updatedSessions = [...existingSessions, { id: newId, name: sessionName }];
    return { sessionId: newId, sessionName, allSessions: updatedSessions };
  }

  // Case 2: Explicit request to start a new session for this day
  if (isNewSession) {
    const nextNum = existingSessions.length + 1;
    const newSessionName = generateSessionFolderName(nextNum);
    const newId = await getOrCreateSubfolder(drive, newSessionName, dayId);
    const updatedSessions = [...existingSessions, { id: newId, name: newSessionName }];
    return { sessionId: newId, sessionName: newSessionName, allSessions: updatedSessions };
  }

  // Case 3: Re-use the latest existing session folder if one already exists today
  if (existingSessions.length > 0) {
    const latest = existingSessions[existingSessions.length - 1];
    return { sessionId: latest.id, sessionName: latest.name, allSessions: existingSessions };
  }

  // Case 4: No session exists yet for today — create Session-01
  const defaultSessionName = generateSessionFolderName(1);
  const defaultId = await getOrCreateSubfolder(drive, defaultSessionName, dayId);
  const initialSessions = [{ id: defaultId, name: defaultSessionName }];
  return { sessionId: defaultId, sessionName: defaultSessionName, allSessions: initialSessions };
}

/**
 * Free Google Drive service for private multi-timeframe chart storage.
 * Follows nested professional hierarchy:
 * Main Folder -> Year -> Month -> Week -> Day -> Session -> {date}_{timeframe}.png
 */
export const googleDriveService = {
  /**
   * Uploads or replaces a chart image inside the hierarchical folder structure:
   * Main -> Year -> Month -> Week -> Day -> Session -> "{date}_{timeframe}.png"
   */
  async uploadChart({
    fileBuffer,
    mimeType,
    dateString,
    timeframe,
    tokens,
    folderId,
    sessionName,
    subFolder,
    isNewSession,
  }) {
    const drive = getDriveClient(tokens);
    const rootFolderId = folderId || ENV.GOOGLE.FOLDER_ID;
    const fileName = formatOptionAFileName(dateString, timeframe);

    // 1. Resolve or create Year -> Month -> Week -> Day hierarchy
    const { dayId, hierarchyNames } = await getOrCreateHierarchyFolders(
      drive,
      rootFolderId,
      dateString
    );

    // 2. Resolve or create Session / Trade folder inside the Day folder
    const { sessionId, sessionName: activeSessionName } = await resolveSessionFolder(drive, dayId, {
      sessionName,
      isNewSession: Boolean(isNewSession),
    });

    // 3. Optionally resolve stage subfolder (e.g. PRE_TRADE, POST_TRADE_SL, POST_TRADE_TP)
    const targetFolderId = subFolder
      ? await getOrCreateSubfolder(drive, subFolder, sessionId)
      : sessionId;

    // 3. Check if a chart for this date & timeframe already exists in this session folder
    const searchRes = await drive.files.list({
      q: `'${targetFolderId}' in parents and name = '${fileName}' and trashed = false`,
      fields: 'files(id, name)',
      spaces: 'drive',
    });

    const existingFile = searchRes.data.files?.[0];

    const stream = new Readable();
    stream.push(fileBuffer);
    stream.push(null);

    const media = {
      mimeType: mimeType || 'image/png',
      body: stream,
    };

    const folderPath = `${hierarchyNames.year} / ${hierarchyNames.monthFolder} / ${hierarchyNames.weekFolder} / ${hierarchyNames.dayFolder} / ${activeSessionName}`;

    if (existingFile) {
      // Update existing file in-place within the session folder
      const updateRes = await drive.files.update({
        fileId: existingFile.id,
        media,
        fields: 'id, name, webViewLink, thumbnailLink',
      });
      return {
        fileId: updateRes.data.id,
        fileName: updateRes.data.name,
        isUpdated: true,
        folderPath,
        sessionId: targetFolderId,
        sessionName: activeSessionName,
      };
    } else {
      // Create new file inside the session folder
      const createRes = await drive.files.create({
        requestBody: {
          name: fileName,
          parents: [targetFolderId],
        },
        media,
        fields: 'id, name, webViewLink, thumbnailLink',
      });
      return {
        fileId: createRes.data.id,
        fileName: createRes.data.name,
        isUpdated: false,
        folderPath,
        sessionId: targetFolderId,
        sessionName: activeSessionName,
      };
    }
  },

  /**
   * Lists all chart images for a specific trading day across the hierarchical folders.
   * Also searches fallback root folder to support backward compatibility.
   */
  async listChartsForDate({ dateString, tokens, folderId, sessionName }) {
    const drive = getDriveClient(tokens);
    const rootFolderId = folderId || ENV.GOOGLE.FOLDER_ID;

    const dayFolders = await findHierarchyFolders(drive, rootFolderId, dateString);
    let files = [];
    let sessions = [];

    if (dayFolders?.dayId) {
      // Get all session folders for this day
      const sessionsRes = await drive.files.list({
        q: `'${dayFolders.dayId}' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed = false`,
        fields: 'files(id, name, createdTime)',
        orderBy: 'createdTime asc',
        spaces: 'drive',
      });

      sessions = sessionsRes.data.files || [];

      // Determine which session folder(s) to fetch files from
      let targetSessionIds = [];
      if (sessionName) {
        const found = sessions.find((s) => s.name === sessionName);
        if (found) targetSessionIds.push(found.id);
      } else if (sessions.length > 0) {
        // Fetch files from the latest session folder by default, or all session folders
        targetSessionIds = sessions.map((s) => s.id);
      }

      for (const sId of targetSessionIds) {
        const fileRes = await drive.files.list({
          q: `'${sId}' in parents and name contains '${dateString}_' and trashed = false`,
          fields: 'files(id, name, thumbnailLink, createdTime)',
          spaces: 'drive',
        });
        const sessionObj = sessions.find((s) => s.id === sId);
        const enrichedFiles = (fileRes.data.files || []).map((f) => ({
          ...f,
          sessionId: sId,
          sessionName: sessionObj?.name,
        }));
        files.push(...enrichedFiles);
      }

      // Also check if any files were saved directly in the Day folder
      const directDayFilesRes = await drive.files.list({
        q: `'${dayFolders.dayId}' in parents and name contains '${dateString}_' and mimeType != 'application/vnd.google-apps.folder' and trashed = false`,
        fields: 'files(id, name, thumbnailLink, createdTime)',
        spaces: 'drive',
      });
      if (directDayFilesRes.data.files?.length) {
        files.push(...directDayFilesRes.data.files);
      }
    }

    // Fallback: If no files were found in the hierarchy, check root folder (legacy files)
    if (files.length === 0 && rootFolderId) {
      const rootRes = await drive.files.list({
        q: `'${rootFolderId}' in parents and name contains '${dateString}_' and trashed = false`,
        fields: 'files(id, name, thumbnailLink, createdTime)',
        spaces: 'drive',
      });
      files.push(...(rootRes.data.files || []));
    }

    // Attach sessions array metadata onto the files array for full backward compatibility
    files.sessions = sessions;
    return files;
  },

  /**
   * Securely streams private image binary from Google Drive without making it public
   */
  async streamImage({ fileId, tokens }) {
    const drive = getDriveClient(tokens);

    // Get metadata for MIME type
    const meta = await drive.files.get({
      fileId,
      fields: 'id, name, mimeType',
    });

    // Get binary stream
    const res = await drive.files.get(
      { fileId, alt: 'media' },
      { responseType: 'stream' }
    );

    return {
      stream: res.data,
      mimeType: meta.data.mimeType || 'image/png',
      fileName: meta.data.name,
    };
  },

  /**
   * Deletes a chart image from Drive
   */
  async deleteChart({ fileId, tokens }) {
    const drive = getDriveClient(tokens);
    await drive.files.delete({ fileId });
    return { success: true };
  },
};


