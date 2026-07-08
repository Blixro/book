import { Request, Response, NextFunction } from 'express';
import { rateLimiter, createRateLimiter, authRateLimiter, paymentRateLimiter, searchRateLimiter } from './rateLimiter';
import { redisService } from '../services/redis.service';

// Mock the redis service
jest.mock('../services/redis.service', () => ({
  redisService: {
    isReady: jest.fn(),
    checkRateLimit: jest.fn(),
  },
}));

// Mock the logger
jest.mock('../utils/logger', () => ({
  logger: {
    warn: jest.fn(),
    error: jest.fn(),
  },
}));

describe('Rate Limiter Middleware', () => {
  let mockReq: Partial<Request>;
  let mockRes: Partial<Response>;
  let mockNext: NextFunction;
  let jsonMock: jest.Mock;
  let statusMock: jest.Mock;
  let setHeaderMock: jest.Mock;

  beforeEach(() => {
    jsonMock = jest.fn();
    statusMock = jest.fn().mockReturnValue({ json: jsonMock });
    setHeaderMock = jest.fn();

    mockReq = {
      ip: '192.168.1.100',
    };

    mockRes = {
      status: statusMock,
      setHeader: setHeaderMock,
    } as Partial<Response>;

    mockNext = jest.fn();

    // Reset all mocks
    jest.clearAllMocks();
  });

  describe('rateLimiter', () => {
    it('should allow request when under rate limit', async () => {
      (redisService.isReady as jest.Mock).mockReturnValue(true);
      (redisService.checkRateLimit as jest.Mock).mockResolvedValue({
        exceeded: false,
        count: 50,
        remaining: 50,
        resetAt: Date.now() + 60000,
      });

      await rateLimiter(mockReq as Request, mockRes as Response, mockNext);

      expect(redisService.checkRateLimit).toHaveBeenCalledWith('192.168.1.100', 100, 60);
      expect(setHeaderMock).toHaveBeenCalledWith('X-RateLimit-Limit', '100');
      expect(setHeaderMock).toHaveBeenCalledWith('X-RateLimit-Remaining', '50');
      expect(setHeaderMock).toHaveBeenCalledWith('X-RateLimit-Reset', expect.any(String));
      expect(mockNext).toHaveBeenCalled();
      expect(statusMock).not.toHaveBeenCalled();
    });

    it('should block request when rate limit exceeded', async () => {
      const resetAt = Date.now() + 30000;
      (redisService.isReady as jest.Mock).mockReturnValue(true);
      (redisService.checkRateLimit as jest.Mock).mockResolvedValue({
        exceeded: true,
        count: 101,
        remaining: 0,
        resetAt: resetAt,
      });

      await rateLimiter(mockReq as Request, mockRes as Response, mockNext);

      expect(redisService.checkRateLimit).toHaveBeenCalled();
      expect(setHeaderMock).toHaveBeenCalled();
      expect(statusMock).toHaveBeenCalledWith(429);
      expect(jsonMock).toHaveBeenCalledWith({
        success: false,
        message: 'Too many requests. Please try again later.',
        retryAfter: expect.any(Number),
      });
      expect(mockNext).not.toHaveBeenCalled();
    });

    it('should allow request when Redis is not available', async () => {
      (redisService.isReady as jest.Mock).mockReturnValue(false);

      await rateLimiter(mockReq as Request, mockRes as Response, mockNext);

      expect(redisService.checkRateLimit).not.toHaveBeenCalled();
      expect(mockNext).toHaveBeenCalled();
      expect(statusMock).not.toHaveBeenCalled();
    });

    it('should handle errors gracefully and allow request', async () => {
      (redisService.isReady as jest.Mock).mockReturnValue(true);
      (redisService.checkRateLimit as jest.Mock).mockRejectedValue(new Error('Redis error'));

      await rateLimiter(mockReq as Request, mockRes as Response, mockNext);

      expect(mockNext).toHaveBeenCalled();
      expect(statusMock).not.toHaveBeenCalled();
    });

    it('should use socket address as fallback when IP is not available', async () => {
      (mockReq as { ip?: string }).ip = undefined;
      mockReq.socket = { remoteAddress: '10.0.0.1' } as any;

      (redisService.isReady as jest.Mock).mockReturnValue(true);
      (redisService.checkRateLimit as jest.Mock).mockResolvedValue({
        exceeded: false,
        count: 1,
        remaining: 99,
        resetAt: Date.now() + 60000,
      });

      await rateLimiter(mockReq as Request, mockRes as Response, mockNext);

      expect(redisService.checkRateLimit).toHaveBeenCalledWith('10.0.0.1', 100, 60);
      expect(mockNext).toHaveBeenCalled();
    });
  });

  describe('createRateLimiter', () => {
    it('should create a custom rate limiter with specified limits', async () => {
      const customLimiter = createRateLimiter(50, 30, 'custom');

      (redisService.isReady as jest.Mock).mockReturnValue(true);
      (redisService.checkRateLimit as jest.Mock).mockResolvedValue({
        exceeded: false,
        count: 10,
        remaining: 40,
        resetAt: Date.now() + 30000,
      });

      await customLimiter(mockReq as Request, mockRes as Response, mockNext);

      expect(redisService.checkRateLimit).toHaveBeenCalledWith('custom:192.168.1.100', 50, 30);
      expect(setHeaderMock).toHaveBeenCalledWith('X-RateLimit-Limit', '50');
      expect(setHeaderMock).toHaveBeenCalledWith('X-RateLimit-Remaining', '40');
      expect(mockNext).toHaveBeenCalled();
    });

    it('should block requests when custom limit is exceeded', async () => {
      const customLimiter = createRateLimiter(10, 60, 'api');

      (redisService.isReady as jest.Mock).mockReturnValue(true);
      (redisService.checkRateLimit as jest.Mock).mockResolvedValue({
        exceeded: true,
        count: 11,
        remaining: 0,
        resetAt: Date.now() + 60000,
      });

      await customLimiter(mockReq as Request, mockRes as Response, mockNext);

      expect(statusMock).toHaveBeenCalledWith(429);
      expect(mockNext).not.toHaveBeenCalled();
    });
  });

  describe('Predefined Rate Limiters', () => {
    it('authRateLimiter should use auth prefix', async () => {
      (redisService.isReady as jest.Mock).mockReturnValue(true);
      (redisService.checkRateLimit as jest.Mock).mockResolvedValue({
        exceeded: false,
        count: 1,
        remaining: 4,
        resetAt: Date.now() + 900000,
      });

      await authRateLimiter(mockReq as Request, mockRes as Response, mockNext);

      expect(redisService.checkRateLimit).toHaveBeenCalledWith('auth:192.168.1.100', 5, 900);
      expect(mockNext).toHaveBeenCalled();
    });

    it('paymentRateLimiter should use payment prefix', async () => {
      (redisService.isReady as jest.Mock).mockReturnValue(true);
      (redisService.checkRateLimit as jest.Mock).mockResolvedValue({
        exceeded: false,
        count: 5,
        remaining: 5,
        resetAt: Date.now() + 60000,
      });

      await paymentRateLimiter(mockReq as Request, mockRes as Response, mockNext);

      expect(redisService.checkRateLimit).toHaveBeenCalledWith('payment:192.168.1.100', 10, 60);
      expect(mockNext).toHaveBeenCalled();
    });

    it('searchRateLimiter should use search prefix', async () => {
      (redisService.isReady as jest.Mock).mockReturnValue(true);
      (redisService.checkRateLimit as jest.Mock).mockResolvedValue({
        exceeded: false,
        count: 15,
        remaining: 15,
        resetAt: Date.now() + 60000,
      });

      await searchRateLimiter(mockReq as Request, mockRes as Response, mockNext);

      expect(redisService.checkRateLimit).toHaveBeenCalledWith('search:192.168.1.100', 30, 60);
      expect(mockNext).toHaveBeenCalled();
    });
  });
});
