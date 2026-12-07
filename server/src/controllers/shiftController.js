import { Account } from '../models/Account.js';
import { AccountTransaction } from '../models/AccountTransaction.js';
import { DailyShift } from '../models/DailyShift.js';
import { computeExpectedShiftCash, toLocalDateKey } from '../utils/shiftHelpers.js';

const getShiftCashTransactions = async (openedAt, closedAt = new Date()) => {
  const cashAccounts = await Account.find({ type: 'cash' }).select('_id').lean();
  const cashAccountIds = cashAccounts.map((a) => a._id);
  if (cashAccountIds.length === 0) return [];

  return AccountTransaction.find({
    accountId: { $in: cashAccountIds },
    date: { $gte: openedAt, $lte: closedAt },
  }).lean();
};

const serializeShiftForEmployee = (shift) => ({
  _id: shift._id,
  date: shift.date,
  openedBy: shift.openedBy,
  openedAt: shift.openedAt,
  openingCash: shift.openingCash,
  closedBy: shift.closedBy,
  closedAt: shift.closedAt,
  status: shift.status,
});

export const getCurrentShift = async (req, res, next) => {
  try {
    const shift = await DailyShift.findOne({ status: 'open' })
      .populate('openedBy', 'name username role')
      .lean();

    if (!shift) {
      return res.json({ shift: null });
    }

    if (req.user.role !== 'admin') {
      return res.json({ shift: serializeShiftForEmployee(shift) });
    }

    const cashTransactions = await getShiftCashTransactions(shift.openedAt, new Date());
    const liveCalc = computeExpectedShiftCash({
      openingCash: shift.openingCash,
      cashTransactions,
    });

    return res.json({
      shift: {
        ...shift,
        liveExpectedCash: liveCalc.expectedCash,
        liveBreakdown: liveCalc.breakdown,
      },
    });
  } catch (error) {
    return next(error);
  }
};

export const openShift = async (req, res, next) => {
  try {
    const existingOpen = await DailyShift.findOne({ status: 'open' });
    if (existingOpen) {
      return res.status(409).json({
        message: 'A shift is already open. Please close the current shift before opening a new one.',
      });
    }

    const { openingCash, note = '' } = req.body;
    const numericOpening = Number(openingCash);
    if (!Number.isFinite(numericOpening) || numericOpening < 0) {
      return res.status(400).json({ message: 'Opening cash must be 0 or greater.' });
    }

    const now = new Date();
    const shift = await DailyShift.create({
      date: toLocalDateKey(now),
      openedBy: req.user._id,
      openedAt: now,
      openingCash: numericOpening,
      note: String(note || '').trim(),
      status: 'open',
    });

    const populated = await DailyShift.findById(shift._id)
      .populate('openedBy', 'name username role')
      .lean();

    return res.status(201).json({
      message: 'Shift opened successfully.',
      shift: req.user.role === 'admin' ? populated : serializeShiftForEmployee(populated),
    });
  } catch (error) {
    return next(error);
  }
};

export const closeShift = async (req, res, next) => {
  try {
    const shift = await DailyShift.findOne({ status: 'open' });
    if (!shift) {
      return res.status(404).json({ message: 'No open shift found to close.' });
    }

    const { actualCash, note = '' } = req.body;
    const numericActual = Number(actualCash);
    if (!Number.isFinite(numericActual) || numericActual < 0) {
      return res.status(400).json({ message: 'Actual counted cash must be 0 or greater.' });
    }

    const closedAt = new Date();
    const cashTransactions = await getShiftCashTransactions(shift.openedAt, closedAt);
    const { expectedCash, breakdown } = computeExpectedShiftCash({
      openingCash: shift.openingCash,
      cashTransactions,
    });

    const difference = Number((numericActual - expectedCash).toFixed(2));

    shift.closedBy = req.user._id;
    shift.closedAt = closedAt;
    shift.expectedCash = expectedCash;
    shift.actualCash = numericActual;
    shift.difference = difference;
    shift.breakdown = breakdown;
    if (note && String(note).trim()) {
      shift.note = shift.note ? `${shift.note} | Close: ${String(note).trim()}` : String(note).trim();
    }
    shift.status = 'closed';

    await shift.save();

    const populated = await DailyShift.findById(shift._id)
      .populate('openedBy', 'name username role')
      .populate('closedBy', 'name username role')
      .lean();

    if (req.user.role !== 'admin') {
      return res.json({
        message: 'Shift closed and counted cash submitted for owner review.',
        shift: {
          ...serializeShiftForEmployee(populated),
          actualCash: populated.actualCash,
        },
      });
    }

    return res.json({
      message: 'Shift closed and reconciled.',
      shift: populated,
    });
  } catch (error) {
    return next(error);
  }
};

export const listShifts = async (req, res, next) => {
  try {
    const { status } = req.query;
    const filter = {};
    if (status && ['open', 'closed'].includes(status)) {
      filter.status = status;
    }

    const shifts = await DailyShift.find(filter)
      .populate('openedBy', 'name username')
      .populate('closedBy', 'name username')
      .sort({ openedAt: -1 })
      .limit(90)
      .lean();

    return res.json({ shifts });
  } catch (error) {
    return next(error);
  }
};
