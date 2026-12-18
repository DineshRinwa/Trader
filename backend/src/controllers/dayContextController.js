import { dayContextService } from '../services/dayContextService.js';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export const dayContextController = {
  async listAll(req, res, next) {
    try {
      const { date } = req.query;
      if (date && !DATE_RE.test(date)) {
        return res.status(400).json({ success: false, message: 'Valid date (YYYY-MM-DD) is required' });
      }
      const data = await dayContextService.listAll({ date: date || undefined });
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },

  async getCalendarSummary(req, res, next) {
    try {
      const { startDate, endDate } = req.query;
      const summary = await dayContextService.getCalendarSummary({ startDate, endDate });
      res.json({ success: true, data: summary });
    } catch (err) {
      next(err);
    }
  },

  async getByDate(req, res, next) {
    try {
      const { date } = req.params;
      if (!DATE_RE.test(date || '')) {
        return res.status(400).json({ success: false, message: 'Valid date (YYYY-MM-DD) is required' });
      }
      const data = await dayContextService.getByDate(date);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },

  async upsertMacro(req, res, next) {
    try {
      const { date } = req.params;
      if (!DATE_RE.test(date || '')) {
        return res.status(400).json({ success: false, message: 'Valid date (YYYY-MM-DD) is required' });
      }
      const { record, created } = await dayContextService.upsertMacro(date, req.body || {});
      res.status(created ? 201 : 200).json({ success: true, data: record });
    } catch (err) {
      next(err);
    }
  },

  async createNote(req, res, next) {
    try {
      const { date, title, content } = req.body || {};
      if (!DATE_RE.test(date || '')) {
        return res.status(400).json({ success: false, message: 'Valid date (YYYY-MM-DD) is required' });
      }
      if (!String(title || '').trim() || !String(content || '').trim()) {
        return res.status(400).json({ success: false, message: 'Title and note content are required' });
      }
      const created = await dayContextService.createNote(req.body);
      res.status(201).json({ success: true, data: created });
    } catch (err) {
      next(err);
    }
  },

  async updateNote(req, res, next) {
    try {
      const updated = await dayContextService.updateNote(req.params.id, req.body || {});
      if (!updated) {
        return res.status(404).json({ success: false, message: 'Day note not found' });
      }
      res.json({ success: true, data: updated });
    } catch (err) {
      next(err);
    }
  },

  async deleteNote(req, res, next) {
    try {
      const deleted = await dayContextService.deleteNote(req.params.id);
      if (!deleted) {
        return res.status(404).json({ success: false, message: 'Day note not found' });
      }
      res.json({ success: true, data: deleted });
    } catch (err) {
      next(err);
    }
  },
};
