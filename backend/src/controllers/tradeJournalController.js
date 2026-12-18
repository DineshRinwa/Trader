import { tradeJournalService } from '../services/tradeJournalService.js';

export const tradeJournalController = {
  async getAll(req, res, next) {
    try {
      const { status, symbol, patternId } = req.query;
      const list = await tradeJournalService.getAll({ status, symbol, patternId });
      res.json({ success: true, data: list });
    } catch (err) {
      next(err);
    }
  },

  async getById(req, res, next) {
    try {
      const item = await tradeJournalService.getById(req.params.id);
      if (!item) {
        return res.status(404).json({ success: false, message: 'Trade journal not found' });
      }
      res.json({ success: true, data: item });
    } catch (err) {
      next(err);
    }
  },

  async getByOrderKey(req, res, next) {
    try {
      const orderKey = decodeURIComponent(req.params.orderKey || '');
      if (!orderKey) {
        return res.status(400).json({ success: false, message: 'orderKey is required' });
      }
      const item = await tradeJournalService.getByOrderKey(orderKey);
      res.json({ success: true, data: item });
    } catch (err) {
      next(err);
    }
  },

  async upsertByOrderKey(req, res, next) {
    try {
      const orderKey = decodeURIComponent(req.params.orderKey || '');
      if (!orderKey) {
        return res.status(400).json({ success: false, message: 'orderKey is required' });
      }
      const { record, created } = await tradeJournalService.upsertByOrderKey(orderKey, req.body);
      res.status(created ? 201 : 200).json({ success: true, data: record });
    } catch (err) {
      next(err);
    }
  },

  async create(req, res, next) {
    try {
      if (!req.body?.symbol) {
        return res.status(400).json({ success: false, message: 'symbol is required' });
      }
      const created = await tradeJournalService.create(req.body);
      res.status(201).json({ success: true, data: created });
    } catch (err) {
      next(err);
    }
  },

  async updateById(req, res, next) {
    try {
      const updated = await tradeJournalService.updateById(req.params.id, req.body);
      if (!updated) {
        return res.status(404).json({ success: false, message: 'Trade journal not found' });
      }
      res.json({ success: true, data: updated });
    } catch (err) {
      next(err);
    }
  },

  async remove(req, res) {
    return res.status(403).json({
      success: false,
      message: 'Trade journals are permanent records and cannot be deleted.',
    });
  },
};
