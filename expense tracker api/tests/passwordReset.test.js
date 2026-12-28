// Runs the real routes against a small in-memory stand-in for the User model.
process.env.JWT_SECRET = 'test-secret';
process.env.BREVO_API_KEY = 'test-key';
process.env.MAIL_FROM = 'test@example.com';

const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcrypt');
const express = require('express');

const { User } = require('../models/userModel');
const mailer = require('../services/mailer');

let user;
let sent;
let server;
let base;

const query = (value) => {
    const q = { select: () => q, collation: () => q, then: (ok, fail) => Promise.resolve(value).then(ok, fail) };
    return q;
};

User.findOne = ({ email }) => ({
    select: () => query(email === user.email ? structuredClone(user) : null),
    collation: () => query(email.toLowerCase() === user.email.toLowerCase() ? structuredClone(user) : null),
});
User.findOneAndUpdate = (filter) => {
    const reset = user.passwordReset;
    const ok = reset?.expiresAt > filter['passwordReset.expiresAt'].$gt
        && reset.attempts < filter['passwordReset.attempts'].$lt;
    if (ok) reset.attempts += 1;
    return query(ok ? structuredClone(user) : null);
};
User.updateOne = async (filter, update) => {
    const hash = filter['passwordReset.codeHash'];
    if (hash && user.passwordReset?.codeHash !== hash) return { modifiedCount: 0 };
    Object.assign(user, update.$set);
    for (const path of Object.keys(update.$unset || {})) delete user.passwordReset[path.split('.')[1]];
    return { modifiedCount: 1 };
};
mailer.sendPasswordResetCode = async (to, code) => sent.push({ to, code });

const post = async (path, body) => {
    const res = await fetch(base + path, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
    });
    return { status: res.status, body: await res.json() };
};
const settle = () => new Promise((resolve) => setTimeout(resolve, 30));
const requestCode = async (email = user.email) => {
    const res = await post('/auth/forgot-password', { email });
    await settle();
    return res;
};
const wrong = (code) => (code === '000000' ? '111111' : '000000');

before(async () => {
    const app = express();
    app.use(express.json());
    app.use('/auth', require('../routes/auth/user'));
    await new Promise((resolve) => { server = app.listen(0, resolve); });
    base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());
beforeEach(async () => {
    sent = [];
    process.env.BREVO_API_KEY = 'test-key';
    user = { _id: 'user-1', email: 'Asha@example.com', password: await bcrypt.hash('old-password', 4) };
});

test('a correct code changes the password, and works only once', async () => {
    await requestCode();
    assert.equal(sent[0].to, user.email);
    assert.match(sent[0].code, /^\d{6}$/);
    const body = { email: user.email, code: sent[0].code, password: 'new-password' };

    assert.equal((await post('/auth/reset-password', body)).status, 200);
    assert.ok(await bcrypt.compare('new-password', user.password));
    assert.equal((await post('/auth/reset-password', { ...body, password: 'third-password' })).status, 400);
    assert.ok(await bcrypt.compare('new-password', user.password));
});

test('email matching ignores case', async () => {
    await requestCode('asha@EXAMPLE.com');
    assert.equal(sent.length, 1);
});

test('an unknown email gets the same answer and no email', async () => {
    const known = await requestCode();
    const unknown = await requestCode('nobody@example.com');
    assert.deepEqual(unknown, known);
    assert.equal(sent.length, 1);
});

test('the code is stored hashed', async () => {
    await requestCode();
    assert.ok(!JSON.stringify(user).includes(sent[0].code));
});

test('five wrong guesses lock the code, even when sent in parallel', async () => {
    await requestCode();
    const { code } = sent[0];
    const guess = { email: user.email, code: wrong(code), password: 'new-password' };
    await Promise.all(Array.from({ length: 8 }, () => post('/auth/reset-password', guess)));
    assert.equal(user.passwordReset.attempts, 5);
    assert.equal((await post('/auth/reset-password', { ...guess, code })).status, 400);
    assert.ok(await bcrypt.compare('old-password', user.password));
});

test('an expired code is rejected', async () => {
    await requestCode();
    user.passwordReset.expiresAt = new Date(Date.now() - 1000);
    const res = await post('/auth/reset-password', { email: user.email, code: sent[0].code, password: 'new-password' });
    assert.equal(res.status, 400);
});

test('a second request within a minute, or an eleventh in a day, sends nothing', async () => {
    await requestCode();
    await requestCode();
    assert.equal(sent.length, 1);
    for (let i = 0; i < 12; i += 1) {
        user.passwordReset.sentAt = new Date(Date.now() - 61000);
        await requestCode();
    }
    assert.equal(sent.length, 10);
});

test('bad input is rejected', async () => {
    assert.equal((await post('/auth/forgot-password', { email: { $ne: null } })).status, 400);
    assert.equal((await post('/auth/reset-password', { email: user.email, code: '123456', password: 'short' })).status, 400);
    assert.equal((await post('/auth/reset-password', { email: user.email, code: { $ne: '' }, password: 'long-enough' })).status, 400);
});

test('without email settings, the API says reset is unavailable', async () => {
    delete process.env.BREVO_API_KEY;
    assert.equal((await requestCode()).status, 503);
});
