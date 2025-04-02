const nodemailer = require('nodemailer');
require('dotenv').config();

// Create the transporter
const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

// Verify the transporter configuration at startup
transporter.verify((error, success) => {
  if (error) {
    console.error("❌ Nodemailer transporter verification failed:", error);
  } else {
    console.log("✅ Nodemailer transporter is ready to send emails");
  }
});

const sendOTPEmail = async (email, subjectOrOtp, message) => {
  let subject, text, html;

  // If only email and OTP are provided (original use case)
  if (arguments.length === 2) {
    const otp = subjectOrOtp;
    subject = 'Your SecureVault OTP Code';
    text = `Your OTP code is: ${otp}. It will expire in 5 minutes.\n\nIf you found this email in your spam folder, please mark it as "not spam" to ensure future emails land in your inbox.`;
    html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <h2 style="color: #333;">SecureVault OTP Code</h2>
        <p>Your OTP code is: <strong style="font-size: 18px; color: #007bff;">${otp}</strong></p>
        <p>This code will expire in 5 minutes.</p>
        <p style="color: #666; font-size: 14px;">
          If you found this email in your spam folder, please mark it as "not spam" to ensure future emails land in your inbox.
        </p>
        <p style="color: #666; font-size: 14px;">
          If you did not request this OTP, please ignore this email or contact support.
        </p>
        <p>Thank you,<br>The SecureVault Team</p>
      </div>
    `;
  } else {
    // If subject and message are provided (new use case for lockout email)
    subject = subjectOrOtp;
    text = message;
    html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <h2 style="color: #333;">SecureVault Notification</h2>
        <p>${message}</p>
        <p style="color: #666; font-size: 14px;">
          If you found this email in your spam folder, please mark it as "not spam" to ensure future emails land in your inbox.
        </p>
        <p>Thank you,<br>The SecureVault Team</p>
      </div>
    `;
  }

  const mailOptions = {
    from: `"SecureVault" <${process.env.EMAIL_USER}>`,
    to: email,
    subject: subject,
    text: text,
    html: html,
    replyTo: process.env.EMAIL_USER,
    headers: {
      'X-Priority': '3',
      'X-Mailer': 'SecureVault App',
    },
  };

  try {
    const info = await transporter.sendMail(mailOptions);
    console.log(`Email sent to ${email}: ${subject} - Message ID: ${info.messageId}`);
  } catch (error) {
    console.error('Error sending email:', error);
    console.error('Email details:', mailOptions);
    throw error;
  }
};

// General-purpose email sending function
const sendEmail = async (to, subject, text, htmlContent) => {
  const mailOptions = {
    from: `"SecureVault" <${process.env.EMAIL_USER}>`,
    to,
    subject,
    text,
    html: htmlContent || `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <h2 style="color: #333;">SecureVault Notification</h2>
        <p>${text}</p>
        <p style="color: #666; font-size: 14px;">
          If you found this email in your spam folder, please mark it as "not spam" to ensure future emails land in your inbox.
        </p>
        <p>Thank you,<br>The SecureVault Team</p>
      </div>
    `,
    replyTo: process.env.EMAIL_USER,
    headers: {
      'X-Priority': '3',
      'X-Mailer': 'SecureVault App',
    },
  };

  try {
    const info = await transporter.sendMail(mailOptions);
    console.log(`Email sent to ${to}: ${subject} - Message ID: ${info.messageId}`);
  } catch (error) {
    console.error('Error sending email:', error);
    console.error('Email details:', mailOptions);
    throw error;
  }
};

module.exports = { sendOTPEmail, sendEmail, transporter };