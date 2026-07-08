import nodemailer, { Transporter } from "nodemailer";
import { config } from "../config";
import { AppError } from "../utils/appError";

export class EmailService {
  private static transporter: Transporter;

  /**
   * Initialize email transporter
   */
  private static getTransporter(): Transporter {
    if (!this.transporter) {
      this.transporter = nodemailer.createTransport({
        host: config.smtp.host,
        port: config.smtp.port,
        secure: config.smtp.port === 465,
        auth: {
          user: config.smtp.user,
          pass: config.smtp.pass,
        },
      });
    }
    return this.transporter;
  }

  /**
   * Send email
   */
  private static async sendEmail(
    to: string,
    subject: string,
    html: string,
    text?: string
  ): Promise<void> {
    try {
      const transporter = this.getTransporter();

      await transporter.sendMail({
        from: config.smtp.from,
        to,
        subject,
        html,
        text: text || html.replace(/<[^>]*>/g, ""), // Strip HTML for text version
      });
    } catch (error) {
      console.error("Email sending failed:", error);
      throw new AppError("Failed to send email", 500);
    }
  }

  /**
   * Send email verification email
   */
  static async sendEmailVerification(email: string, token: string, name: string): Promise<void> {
    const verificationUrl = `${config.urls.frontend}/verify-email?token=${token}`;

    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background-color: #4F46E5; color: white; padding: 20px; text-align: center; }
          .content { padding: 20px; background-color: #f9f9f9; }
          .button { 
            display: inline-block; 
            padding: 12px 24px; 
            background-color: #4F46E5; 
            color: white; 
            text-decoration: none; 
            border-radius: 5px; 
            margin: 20px 0;
          }
          .footer { padding: 20px; text-align: center; font-size: 12px; color: #666; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>Verify Your Email</h1>
          </div>
          <div class="content">
            <p>Hi ${name},</p>
            <p>Thank you for registering with ApnaDemand! Please verify your email address to activate your account.</p>
            <p>Click the button below to verify your email:</p>
            <p style="text-align: center;">
              <a href="${verificationUrl}" class="button">Verify Email</a>
            </p>
            <p>Or copy and paste this link into your browser:</p>
            <p style="word-break: break-all; color: #4F46E5;">${verificationUrl}</p>
            <p>This link will expire in 24 hours.</p>
            <p>If you didn't create an account with us, please ignore this email.</p>
          </div>
          <div class="footer">
            <p>&copy; ${new Date().getFullYear()} ApnaDemand. All rights reserved.</p>
          </div>
        </div>
      </body>
      </html>
    `;

    await this.sendEmail(email, "Verify Your Email - ApnaDemand", html);
  }

  /**
   * Send password reset email
   */
  static async sendPasswordResetEmail(email: string, token: string, name: string): Promise<void> {
    const resetUrl = `${config.urls.frontend}/reset-password?token=${token}`;

    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background-color: #EF4444; color: white; padding: 20px; text-align: center; }
          .content { padding: 20px; background-color: #f9f9f9; }
          .button { 
            display: inline-block; 
            padding: 12px 24px; 
            background-color: #EF4444; 
            color: white; 
            text-decoration: none; 
            border-radius: 5px; 
            margin: 20px 0;
          }
          .footer { padding: 20px; text-align: center; font-size: 12px; color: #666; }
          .warning { 
            background-color: #FEF3C7; 
            border-left: 4px solid #F59E0B; 
            padding: 12px; 
            margin: 20px 0;
          }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>Password Reset Request</h1>
          </div>
          <div class="content">
            <p>Hi ${name},</p>
            <p>We received a request to reset your password for your ApnaDemand account.</p>
            <p>Click the button below to reset your password:</p>
            <p style="text-align: center;">
              <a href="${resetUrl}" class="button">Reset Password</a>
            </p>
            <p>Or copy and paste this link into your browser:</p>
            <p style="word-break: break-all; color: #EF4444;">${resetUrl}</p>
            <div class="warning">
              <strong>⚠️ Security Notice:</strong>
              <ul>
                <li>This link will expire in 1 hour</li>
                <li>If you didn't request this reset, please ignore this email</li>
                <li>Your password will not change until you create a new one</li>
              </ul>
            </div>
          </div>
          <div class="footer">
            <p>&copy; ${new Date().getFullYear()} ApnaDemand. All rights reserved.</p>
          </div>
        </div>
      </body>
      </html>
    `;

    await this.sendEmail(email, "Password Reset Request - ApnaDemand", html);
  }

  /**
   * Send welcome email after successful registration
   */
  static async sendWelcomeEmail(email: string, name: string): Promise<void> {
    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background-color: #10B981; color: white; padding: 20px; text-align: center; }
          .content { padding: 20px; background-color: #f9f9f9; }
          .button { 
            display: inline-block; 
            padding: 12px 24px; 
            background-color: #10B981; 
            color: white; 
            text-decoration: none; 
            border-radius: 5px; 
            margin: 20px 0;
          }
          .footer { padding: 20px; text-align: center; font-size: 12px; color: #666; }
          .feature { padding: 10px 0; }
          .feature-icon { color: #10B981; font-weight: bold; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>Welcome to ApnaDemand! 🎉</h1>
          </div>
          <div class="content">
            <p>Hi ${name},</p>
            <p>Welcome to ApnaDemand - Your One-Stop Event Booking Platform!</p>
            <p>We're excited to have you join our community. Here's what you can do:</p>
            <div class="feature">
              <span class="feature-icon">✓</span> Book hotels, banquet halls, and event venues
            </div>
            <div class="feature">
              <span class="feature-icon">✓</span> Find photographers, caterers, and DJs
            </div>
            <div class="feature">
              <span class="feature-icon">✓</span> Request custom quotes and negotiate prices
            </div>
            <div class="feature">
              <span class="feature-icon">✓</span> Schedule site visits before booking
            </div>
            <div class="feature">
              <span class="feature-icon">✓</span> Secure milestone-based payments with escrow
            </div>
            <p style="text-align: center;">
              <a href="${config.urls.frontend}/services" class="button">Start Exploring</a>
            </p>
            <p>If you have any questions, our support team is here to help!</p>
          </div>
          <div class="footer">
            <p>&copy; ${new Date().getFullYear()} ApnaDemand. All rights reserved.</p>
          </div>
        </div>
      </body>
      </html>
    `;

    await this.sendEmail(email, "Welcome to ApnaDemand!", html);
  }

  /**
   * Send vendor approval notification email
   */
  static async sendVendorApprovalEmail(email: string, name: string, businessName: string): Promise<void> {
    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background-color: #10B981; color: white; padding: 20px; text-align: center; }
          .content { padding: 20px; background-color: #f9f9f9; }
          .button {
            display: inline-block;
            padding: 12px 24px;
            background-color: #10B981;
            color: white;
            text-decoration: none;
            border-radius: 5px;
            margin: 20px 0;
          }
          .footer { padding: 20px; text-align: center; font-size: 12px; color: #666; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>Your Vendor Account is Approved! 🎉</h1>
          </div>
          <div class="content">
            <p>Hi ${name},</p>
            <p>Great news! Your vendor application for <strong>${businessName}</strong> has been approved.</p>
            <p>You can now list your services, manage bookings, and start receiving customers on ApnaDemand.</p>
            <p>A secure escrow wallet has been set up for your account to handle payouts safely.</p>
            <p style="text-align: center;">
              <a href="${config.urls.frontend}/vendor/dashboard" class="button">Go to Dashboard</a>
            </p>
          </div>
          <div class="footer">
            <p>&copy; ${new Date().getFullYear()} ApnaDemand. All rights reserved.</p>
          </div>
        </div>
      </body>
      </html>
    `;

    await this.sendEmail(email, "Your Vendor Account is Approved - ApnaDemand", html);
  }

  /**
   * Send vendor rejection notification email
   */
  static async sendVendorRejectionEmail(
    email: string,
    name: string,
    businessName: string,
    reason: string
  ): Promise<void> {
    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background-color: #EF4444; color: white; padding: 20px; text-align: center; }
          .content { padding: 20px; background-color: #f9f9f9; }
          .reason {
            background-color: #FEF3C7;
            border-left: 4px solid #F59E0B;
            padding: 12px;
            margin: 20px 0;
          }
          .footer { padding: 20px; text-align: center; font-size: 12px; color: #666; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>Vendor Application Update</h1>
          </div>
          <div class="content">
            <p>Hi ${name},</p>
            <p>Thank you for your interest in joining ApnaDemand. After reviewing your vendor application for <strong>${businessName}</strong>, we are unable to approve it at this time.</p>
            <div class="reason">
              <strong>Reason:</strong>
              <p>${reason}</p>
            </div>
            <p>You are welcome to address the issues mentioned above and reapply. If you have any questions, please contact our support team.</p>
          </div>
          <div class="footer">
            <p>&copy; ${new Date().getFullYear()} ApnaDemand. All rights reserved.</p>
          </div>
        </div>
      </body>
      </html>
    `;

    await this.sendEmail(email, "Vendor Application Update - ApnaDemand", html);
  }

  /**
   * Send a generic, pre-rendered notification email. Used by the central
   * notification dispatch service (Task 41.x) which renders subject + HTML from
   * its template registry, so this method is a thin transport wrapper.
   */
  static async sendNotificationEmail(
    email: string,
    subject: string,
    html: string
  ): Promise<void> {
    await this.sendEmail(email, subject, html);
  }
}
