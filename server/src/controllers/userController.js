import { User } from '../models/User.js';

export const listUsers = async (req, res, next) => {
  try {
    const { role, active, search } = req.query;
    const filter = {};

    if (role && ['admin', 'employee'].includes(role)) {
      filter.role = role;
    }

    if (active === 'true' || active === 'false') {
      filter.isActive = active === 'true';
    }

    if (search && String(search).trim()) {
      const regex = new RegExp(String(search).trim(), 'i');
      filter.$or = [{ name: regex }, { username: regex }, { phone: regex }];
    }

    const users = await User.find(filter).sort({ createdAt: -1 });
    return res.json({
      users: users.map((u) => u.toSafeJSON()),
    });
  } catch (error) {
    return next(error);
  }
};

export const createUser = async (req, res, next) => {
  try {
    const { name, username, password, role = 'employee', phone = '', isActive = true } = req.body;

    if (!name || !username || !password) {
      return res.status(400).json({ message: 'Name, username, and password are required.' });
    }

    if (String(password).length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters.' });
    }

    if (!['admin', 'employee'].includes(role)) {
      return res.status(400).json({ message: 'Invalid role. Must be admin or employee.' });
    }

    const normalizedUsername = String(username).toLowerCase().trim();
    const existing = await User.findOne({ username: normalizedUsername });
    if (existing) {
      return res.status(409).json({ message: 'Username is already taken.' });
    }

    const passwordHash = await User.hashPassword(String(password));
    const user = await User.create({
      name: String(name).trim(),
      username: normalizedUsername,
      passwordHash,
      role,
      phone: String(phone || '').trim(),
      isActive: Boolean(isActive),
    });

    return res.status(201).json({
      message: 'User created successfully.',
      user: user.toSafeJSON(),
    });
  } catch (error) {
    return next(error);
  }
};

export const updateUser = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { name, username, password, role, phone, isActive } = req.body;

    const user = await User.findById(id).select('+passwordHash');
    if (!user) {
      return res.status(404).json({ message: 'User not found.' });
    }

    const isSelf = user._id.equals(req.user._id);
    if (isSelf && isActive === false) {
      return res.status(400).json({ message: 'You cannot deactivate your own account.' });
    }
    if (isSelf && role && role !== 'admin') {
      return res.status(400).json({ message: 'You cannot demote your own admin role.' });
    }

    if (name !== undefined) user.name = String(name).trim();
    if (phone !== undefined) user.phone = String(phone).trim();

    if (username !== undefined) {
      const normalized = String(username).toLowerCase().trim();
      if (normalized !== user.username) {
        const duplicate = await User.findOne({ username: normalized, _id: { $ne: user._id } });
        if (duplicate) {
          return res.status(409).json({ message: 'Username is already taken.' });
        }
        user.username = normalized;
      }
    }

    if (role !== undefined) {
      if (!['admin', 'employee'].includes(role)) {
        return res.status(400).json({ message: 'Invalid role.' });
      }
      user.role = role;
    }

    if (isActive !== undefined) {
      user.isActive = Boolean(isActive);
    }

    if (password && String(password).trim()) {
      if (String(password).length < 6) {
        return res.status(400).json({ message: 'New password must be at least 6 characters.' });
      }
      user.passwordHash = await User.hashPassword(String(password));
    }

    await user.save();

    return res.json({
      message: 'User updated successfully.',
      user: user.toSafeJSON(),
    });
  } catch (error) {
    return next(error);
  }
};

export const deactivateUser = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (String(id) === req.user._id.toString()) {
      return res.status(400).json({ message: 'You cannot deactivate your own account.' });
    }

    const user = await User.findById(id);
    if (!user) {
      return res.status(404).json({ message: 'User not found.' });
    }

    user.isActive = false;
    await user.save();

    return res.json({
      message: 'User deactivated successfully.',
      user: user.toSafeJSON(),
    });
  } catch (error) {
    return next(error);
  }
};
