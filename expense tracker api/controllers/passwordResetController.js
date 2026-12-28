const crypto = require('crypto');
const bcrypt = require('bcrypt');

const { User } = require('../models/userModel');
const mailer = require('../services/mailer');

const CODE_MINUTES = 10;
const MAX_ATTEMPTS = 5; // wrong guesses allowed per code
const RESEND_SECONDS = 60;
const MAX_CODES_PER_DAY = 10;
const MIN_PASSWORD_LENGTH = 6;
const MAX_PASSWORD_BYTES = 72; // bcrypt ignores anything after this

const DAY_MS = 24 * 60 * 60 * 1000;
const isText = (value) => typeof value === 'string' && value.trim() !== '';

// Codes are stored hashed, and tied to one user, so a database leak doesn't reveal them.
const hashCode = (userId, code) =>
    crypto.createHmac('sha256', process.env.JWT_SECRET).update(`${userId}:${code}`).digest('hex');

// Emails are saved as typed at sign-up, so fall back to a match that ignores case.
async function findUserByEmail(email) {
    const exact = await User.findOne({ email }).select('+passwordReset');
    if (exact) return exact;
    return User.findOne({ email }).collation({ locale: 'en', strength: 2 }).select('+passwordReset');
}

async function createAndSendCode(email) {
    const user = await findUserByEmail(email);
    if (!user) return;

    const now = Date.now();
    const previous = user.passwordReset || {};
    if (previous.sentAt && now - previous.sentAt.getTime() < RESEND_SECONDS * 1000) return;

    const sameDay = previous.dayStart && now - previous.dayStart.getTime() < DAY_MS;
    const sentToday = sameDay ? previous.sentToday : 0;
    if (sentToday >= MAX_CODES_PER_DAY) return;

    const code = crypto.randomInt(0, 1000000).toString().padStart(6, '0');
    await User.updateOne(
        { _id: user._id },
        {
            $set: {
                passwordReset: {
                    codeHash: hashCode(user._id, code),
                    expiresAt: new Date(now + CODE_MINUTES * 60 * 1000),
                    attempts: 0,
                    sentAt: new Date(now),
                    dayStart: sameDay ? previous.dayStart : new Date(now),
                    sentToday: sentToday + 1,
                },
            },
        },
    );
    await mailer.sendPasswordResetCode(user.email, code, CODE_MINUTES);
}

// Gives the same answer whether or not the account exists, so it can't be used to find accounts.
async function forgotPassword(req, res) {
    const { email } = req.body || {};
    if (!isText(email)) {
        return res.status(400).json({ success: false, message: 'Email is required' });
    }
    if (!mailer.isMailConfigured()) {
        return res.status(503).json({ success: false, message: 'Password reset is not available right now' });
    }

    // Not awaited: waiting would make requests for real accounts noticeably slower.
    createAndSendCode(email.trim()).catch((err) => console.error('Password reset email failed:', err.message));

    return res.status(200).json({
        success: true,
        message: 'If an account exists for this email, a reset code has been sent.',
    });
}

async function resetPassword(req, res) {
    try {
        const { email, code, password } = req.body || {};
        if (!isText(email) || !isText(code) || typeof password !== 'string') {
            return res.status(400).json({ success: false, message: 'Email, code and new password are required' });
        }
        if (password.length < MIN_PASSWORD_LENGTH) {
            return res.status(400).json({
                success: false,
                message: `Password must be at least ${MIN_PASSWORD_LENGTH} characters`,
            });
        }
        if (Buffer.byteLength(password) > MAX_PASSWORD_BYTES) {
            return res.status(400).json({ success: false, message: 'Password is too long' });
        }

        const invalid = () =>
            res.status(400).json({ success: false, message: 'This code is wrong or has expired. Request a new one.' });

        const found = await findUserByEmail(email.trim());
        if (!found) return invalid();

        // Count the guess before checking it, so parallel requests can't get extra tries.
        const user = await User.findOneAndUpdate(
            {
                _id: found._id,
                'passwordReset.expiresAt': { $gt: new Date() },
                'passwordReset.attempts': { $lt: MAX_ATTEMPTS },
            },
            { $inc: { 'passwordReset.attempts': 1 } },
            { returnDocument: 'after' },
        ).select('+passwordReset');
        if (!user || !user.passwordReset.codeHash) return invalid();

        const codeHash = hashCode(user._id, code.trim());
        const matches = crypto.timingSafeEqual(Buffer.from(codeHash), Buffer.from(user.passwordReset.codeHash));
        if (!matches) return invalid();

        // Matching on the hash makes each code work only once.
        const result = await User.updateOne(
            { _id: user._id, 'passwordReset.codeHash': codeHash },
            {
                $set: { password: await bcrypt.hash(password, 10) },
                $unset: { 'passwordReset.codeHash': '', 'passwordReset.expiresAt': '' },
            },
        );
        if (result.modifiedCount !== 1) return invalid();

        return res.status(200).json({ success: true, message: 'Password changed. You can log in now.' });
    } catch (err) {
        console.error(err);
        return res.status(500).json({ success: false, message: 'Failed to reset password' });
    }
}

module.exports = { forgotPassword, resetPassword };
