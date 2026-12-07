import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.js';

const signToken = (user) =>
  jwt.sign(
    {
      sub: user._id.toString(),
      role: user.role,
    },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn }
  );

export const login = async (req, res, next) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({ message: 'Username and password are required.' });
    }

    const user = await User.findOne({ username: String(username).toLowerCase().trim() }).select(
      '+passwordHash'
    );

    if (!user) {
      return res.status(401).json({ message: 'Invalid username or password.' });
    }

    if (!user.isActive) {
      return res.status(403).json({
        message: 'Your account is deactivated. Please contact the shop owner.',
      });
    }

    const isMatch = await user.comparePassword(String(password));
    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid username or password.' });
    }

    const token = signToken(user);

    return res.json({
      token,
      user: user.toSafeJSON(),
    });
  } catch (error) {
    return next(error);
  }
};

export const getMe = async (req, res) => {
  return res.json({
    user: req.user.toSafeJSON(),
  });
};
