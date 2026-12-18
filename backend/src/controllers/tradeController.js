import { tradeService } from '../services/tradeService.js';

export const tradeController = {
  async getAll(req, res, next) {
    try {
      const { patternId, startDate, endDate } = req.query;
      const list = await tradeService.getAll({ patternId, startDate, endDate });
      res.json({ success: true, data: list });
    } catch (err) {
      next(err);
    }
  },

  async create(req, res, next) {
    try {
      const created = await tradeService.create(req.body);
      res.status(201).json({ success: true, data: created });
    } catch (err) {
      next(err);
    }
  },

  async update(req, res, next) {
    return res.status(403).json({
      success: false,
      message: 'Trades are immutable permanent records and cannot be edited.',
    });
  },

  async delete(req, res, next) {
    return res.status(403).json({
      success: false,
      message: 'Trades are immutable permanent records and cannot be deleted.',
    });
  },
};

