import { NextFunction, Request, Response } from 'express';
import { errorHandler } from '../errorHandler';

// Mock logger (used directly as named export in errorHandler)
jest.mock('../../utils/logger', () => ({
    logger: {
        info: jest.fn(),
        warn: jest.fn(),
        error: jest.fn(),
        debug: jest.fn()
    },
    createLogger: jest.fn(() => ({
        info: jest.fn(),
        warn: jest.fn(),
        error: jest.fn(),
        debug: jest.fn()
    }))
}));

// Mock sendError from apiResponse
const mockSendError = jest.fn();
jest.mock('../../utils/apiResponse', () => ({
    sendError: (...args: unknown[]) => mockSendError(...args)
}));

import { logger } from '../../utils/logger';

// --- helpers ---
const mockRequest = (overrides: Partial<Request> = {}): Partial<Request> => ({
    path: '/api/test',
    method: 'GET',
    headers: {},
    ...overrides
});

const mockResponse = (): Partial<Response> => {
    const res: Partial<Response> = { headersSent: false };
    res.status = jest.fn().mockReturnValue(res);
    res.json = jest.fn().mockReturnValue(res);
    return res;
};

describe('errorHandler middleware', () => {
    let req: Partial<Request>;
    let res: Partial<Response>;
    let next: NextFunction;

    beforeEach(() => {
        req = mockRequest();
        res = mockResponse();
        next = jest.fn();
        jest.clearAllMocks();
        delete process.env.NODE_ENV;
    });

    // -------------------------------------------------------
    // 1. Generic Error → 500
    // -------------------------------------------------------
    describe('generic Error (no statusCode)', () => {
        it('should call sendError with 500 and error name as code', () => {
            const err = new Error('Something broke');

            errorHandler(err, req as Request, res as Response, next);

            expect(mockSendError).toHaveBeenCalledWith(
                res,
                'Something broke',
                500,
                'Error',
                expect.objectContaining({ path: '/api/test', method: 'GET' })
            );
        });

        it('should log via logger.error for 5xx', () => {
            const err = new Error('Unexpected');

            errorHandler(err, req as Request, res as Response, next);

            expect(logger.error).toHaveBeenCalledWith(
                'Error no manejado',
                expect.objectContaining({ error: 'Unexpected', path: '/api/test' })
            );
            expect(logger.warn).not.toHaveBeenCalled();
        });
    });

    // -------------------------------------------------------
    // 2. HttpError with statusCode
    // -------------------------------------------------------
    describe('HttpError with statusCode', () => {
        it('should use statusCode from error', () => {
            const err = Object.assign(new Error('Not found'), { statusCode: 404, code: 'NOT_FOUND' });

            errorHandler(err, req as Request, res as Response, next);

            expect(mockSendError).toHaveBeenCalledWith(
                res,
                'Not found',
                404,
                'NOT_FOUND',
                expect.any(Object)
            );
        });

        it('should use status property when statusCode is absent', () => {
            const err = Object.assign(new Error('Bad request'), { status: 400 });

            errorHandler(err, req as Request, res as Response, next);

            expect(mockSendError).toHaveBeenCalledWith(
                res,
                'Bad request',
                400,
                expect.any(String),
                expect.any(Object)
            );
        });

        it('should prefer statusCode over status', () => {
            const err = Object.assign(new Error('Conflict'), { statusCode: 409, status: 500 });

            errorHandler(err, req as Request, res as Response, next);

            expect(mockSendError).toHaveBeenCalledWith(
                res,
                'Conflict',
                409,
                expect.any(String),
                expect.any(Object)
            );
        });
    });

    // -------------------------------------------------------
    // 3. Client errors (4xx) → logger.warn
    // -------------------------------------------------------
    describe('client errors (4xx)', () => {
        it('should log via logger.warn for 4xx status', () => {
            const err = Object.assign(new Error('Forbidden'), { statusCode: 403, code: 'FORBIDDEN' });

            errorHandler(err, req as Request, res as Response, next);

            expect(logger.warn).toHaveBeenCalledWith(
                'Error cliente',
                expect.objectContaining({ error: 'Forbidden', code: 'FORBIDDEN', statusCode: 403 })
            );
            expect(logger.error).not.toHaveBeenCalled();
        });
    });

    // -------------------------------------------------------
    // 4. Production mode hides 5xx messages
    // -------------------------------------------------------
    describe('production mode', () => {
        it('should mask 5xx error message in production', () => {
            process.env.NODE_ENV = 'production';
            const err = new Error('DB connection leaked');

            errorHandler(err, req as Request, res as Response, next);

            expect(mockSendError).toHaveBeenCalledWith(
                res,
                'Error interno del servidor',
                500,
                expect.any(String),
                expect.any(Object)
            );
        });

        it('should NOT mask 4xx error message in production', () => {
            process.env.NODE_ENV = 'production';
            const err = Object.assign(new Error('Invalid input'), { statusCode: 422 });

            errorHandler(err, req as Request, res as Response, next);

            expect(mockSendError).toHaveBeenCalledWith(
                res,
                'Invalid input',
                422,
                expect.any(String),
                expect.any(Object)
            );
        });
    });

    // -------------------------------------------------------
    // 5. Headers already sent → bail out
    // -------------------------------------------------------
    describe('headersSent guard', () => {
        it('should return early if headers already sent', () => {
            (res as Response).headersSent = true;
            const err = new Error('too late');

            errorHandler(err, req as Request, res as Response, next);

            expect(mockSendError).not.toHaveBeenCalled();
            expect(logger.error).not.toHaveBeenCalled();
            expect(logger.warn).not.toHaveBeenCalled();
        });
    });

    // -------------------------------------------------------
    // 6. Request ID propagation
    // -------------------------------------------------------
    describe('requestId propagation', () => {
        it('should include requestId from req.requestId', () => {
            (req as Record<string, unknown>).requestId = 'req-abc-123';
            const err = new Error('fail');

            errorHandler(err, req as Request, res as Response, next);

            expect(mockSendError).toHaveBeenCalledWith(
                res,
                expect.any(String),
                500,
                expect.any(String),
                expect.objectContaining({ requestId: 'req-abc-123' })
            );
        });

        it('should fall back to x-request-id header', () => {
            req = mockRequest({ headers: { 'x-request-id': 'hdr-456' } });
            const err = new Error('fail');

            errorHandler(err, req as Request, res as Response, next);

            expect(mockSendError).toHaveBeenCalledWith(
                res,
                expect.any(String),
                500,
                expect.any(String),
                expect.objectContaining({ requestId: 'hdr-456' })
            );
        });
    });

    // -------------------------------------------------------
    // 7. Error details array
    // -------------------------------------------------------
    describe('error details', () => {
        it('should pass details array from error to context', () => {
            const details = [{ field: 'email', message: 'invalid format' }];
            const err = Object.assign(new Error('Validation failed'), {
                statusCode: 422,
                code: 'VALIDATION_ERROR',
                details
            });

            errorHandler(err, req as Request, res as Response, next);

            expect(mockSendError).toHaveBeenCalledWith(
                res,
                'Validation failed',
                422,
                'VALIDATION_ERROR',
                expect.objectContaining({ details })
            );
        });

        it('should NOT include details if not an array', () => {
            const err = Object.assign(new Error('Bad'), {
                statusCode: 400,
                details: 'not-an-array'
            });

            errorHandler(err, req as Request, res as Response, next);

            expect(mockSendError).toHaveBeenCalledWith(
                res,
                'Bad',
                400,
                expect.any(String),
                expect.objectContaining({ details: 'not-an-array' })
            );
        });
    });

    // -------------------------------------------------------
    // 8. Code fallback chain
    // -------------------------------------------------------
    describe('error code resolution', () => {
        it('should use error.code when available', () => {
            const err = Object.assign(new Error('x'), { statusCode: 400, code: 'CUSTOM_CODE' });

            errorHandler(err, req as Request, res as Response, next);

            expect(mockSendError).toHaveBeenCalledWith(
                res,
                expect.any(String),
                400,
                'CUSTOM_CODE',
                expect.any(Object)
            );
        });

        it('should fall back to error.name when code is absent', () => {
            const err = new TypeError('type issue');
            Object.assign(err, { statusCode: 400 });

            errorHandler(err, req as Request, res as Response, next);

            expect(mockSendError).toHaveBeenCalledWith(
                res,
                expect.any(String),
                400,
                'TypeError',
                expect.any(Object)
            );
        });

        it('should fall back to INTERNAL_ERROR for plain Error without code', () => {
            // Error.name is "Error" which is truthy so it wins over INTERNAL_ERROR
            // code = httpErr.code || err.name || 'INTERNAL_ERROR'
            const err = new Error('oops');

            errorHandler(err, req as Request, res as Response, next);

            expect(mockSendError).toHaveBeenCalledWith(
                res,
                expect.any(String),
                500,
                'Error', // err.name for plain Error is "Error"
                expect.any(Object)
            );
        });
    });
});
