// Sends email through Brevo's HTTPS API, because free hosts such as Render block SMTP.
const isMailConfigured = () => Boolean(process.env.BREVO_API_KEY && process.env.MAIL_FROM);

async function sendPasswordResetCode(to, code, minutes) {
    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
            'api-key': process.env.BREVO_API_KEY,
            'content-type': 'application/json',
            accept: 'application/json',
        },
        body: JSON.stringify({
            sender: { email: process.env.MAIL_FROM, name: 'SpendSense' },
            to: [{ email: to }],
            subject: 'Your SpendSense password reset code',
            textContent:
                `Your SpendSense password reset code is ${code}.\n\n` +
                `Enter it in the app within ${minutes} minutes.\n\n` +
                `If you didn't ask for this, ignore this email. Your password stays the same.`,
        }),
        signal: AbortSignal.timeout(15000),
    });

    if (!response.ok) {
        const detail = await response.text().catch(() => '');
        throw new Error(`Email provider answered ${response.status}: ${detail.slice(0, 200)}`);
    }
}

module.exports = { isMailConfigured, sendPasswordResetCode };
