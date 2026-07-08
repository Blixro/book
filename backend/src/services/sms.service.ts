import { config } from "../config";
import { AppError } from "../utils/appError";

/**
 * SMS Service for sending OTP and notifications
 * Supports multiple SMS providers (Twilio, MSG91, etc.)
 */
export class SMSService {
  /**
   * Send SMS using configured provider
   */
  private static async sendSMS(phone: string, message: string): Promise<void> {
    try {
      // In development, just log the SMS
      if (config.nodeEnv === "development") {
        console.log(`📱 SMS to ${phone}: ${message}`);
        return;
      }

      // In production, integrate with actual SMS gateway
      switch (config.sms.provider) {
        case "twilio":
          await this.sendViaTwilio(phone, message);
          break;
        case "msg91":
          await this.sendViaMSG91(phone, message);
          break;
        default:
          console.log(`📱 SMS to ${phone}: ${message}`);
      }
    } catch (error) {
      console.error("SMS sending failed:", error);
      throw new AppError("Failed to send SMS", 500);
    }
  }

  /**
   * Send SMS via Twilio
   */
  private static async sendViaTwilio(phone: string, message: string): Promise<void> {
    // TODO: Implement Twilio integration
    // const twilio = require('twilio');
    // const client = twilio(config.sms.apiKey, config.sms.apiSecret);
    // await client.messages.create({
    //   body: message,
    //   from: config.sms.senderId,
    //   to: phone
    // });
    console.log(`[Twilio] SMS to ${phone}: ${message}`);
  }

  /**
   * Send SMS via MSG91
   */
  private static async sendViaMSG91(phone: string, message: string): Promise<void> {
    // TODO: Implement MSG91 integration
    // const axios = require('axios');
    // await axios.post('https://api.msg91.com/api/v5/flow/', {
    //   authkey: config.sms.apiKey,
    //   mobiles: phone,
    //   message: message,
    //   sender: config.sms.senderId
    // });
    console.log(`[MSG91] SMS to ${phone}: ${message}`);
  }

  /**
   * Send OTP via SMS
   */
  static async sendOTP(phone: string, otp: string): Promise<void> {
    const message = `Your ApnaDemand verification code is: ${otp}. Valid for 10 minutes. Do not share this code with anyone.`;
    await this.sendSMS(phone, message);
  }

  /**
   * Send booking confirmation SMS
   */
  static async sendBookingConfirmation(
    phone: string,
    bookingNumber: string,
    eventDate: string
  ): Promise<void> {
    const message = `Booking Confirmed! Your booking #${bookingNumber} for ${eventDate} is confirmed. Check details at ${config.urls.frontend}/bookings`;
    await this.sendSMS(phone, message);
  }

  /**
   * Send payment reminder SMS
   */
  static async sendPaymentReminder(
    phone: string,
    amount: number,
    dueDate: string
  ): Promise<void> {
    const message = `Payment Reminder: ₹${amount} is due on ${dueDate} for your ApnaDemand booking. Pay now at ${config.urls.frontend}/payments`;
    await this.sendSMS(phone, message);
  }

  /**
   * Send generic notification SMS
   */
  static async sendNotification(phone: string, message: string): Promise<void> {
    await this.sendSMS(phone, message);
  }
}
