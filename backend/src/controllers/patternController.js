import { patternService } from '../services/patternService.js';

export const patternController = {
  async getAll(req, res, next) {
    try {
      const includeArchived = req.query.includeArchived !== 'false';
      const list = await patternService.getAll({ includeArchived });
      res.json({ success: true, data: list });
    } catch (err) {
      next(err);
    }
  },

  async getById(req, res, next) {
    try {
      const item = await patternService.getById(req.params.id);
      if (!item) {
        return res.status(404).json({ success: false, error: { message: 'Pattern not found' } });
      }
      res.json({ success: true, data: item });
    } catch (err) {
      next(err);
    }
  },

  async create(req, res, next) {
    try {
      const created = await patternService.create(req.body);
      res.status(201).json({ success: true, data: created });
    } catch (err) {
      next(err);
    }
  },

  async update(req, res, next) {
    try {
      const updated = await patternService.update(req.params.id, req.body);
      res.json({ success: true, data: updated });
    } catch (err) {
      next(err);
    }
  },

  async archive(req, res, next) {
    try {
      const { isArchived = true } = req.body;
      const updated = await patternService.setArchived(req.params.id, isArchived);
      res.json({ success: true, data: updated });
    } catch (err) {
      next(err);
    }
  },

  async delete(req, res, next) {
    try {
      await patternService.delete(req.params.id);
      res.json({ success: true, message: 'Pattern deleted successfully' });
    } catch (err) {
      next(err);
    }
  },
};

