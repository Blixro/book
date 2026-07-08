import { Request, Response, NextFunction } from "express";
import { ZodSchema, ZodTypeAny } from "zod";

type ValidationSource = "body" | "query" | "params";

/**
 * Validate a single request source (body | query | params) against a Zod
 * schema. The parsed (and coerced/defaulted) value replaces the original so
 * downstream handlers receive sanitized, typed data.
 *
 * Validation failures are forwarded to `next()` where the global error handler
 * converts `ZodError`s into a structured 400 response.
 */
export const validate = (
  schema: ZodSchema,
  source: ValidationSource = "body"
) => {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      const data = schema.parse(req[source]);
      req[source] = data;
      next();
    } catch (error) {
      next(error);
    }
  };
};

/**
 * Validate multiple request sources in a single middleware. Supply any
 * combination of `body`, `query`, and `params` schemas; each provided source
 * is parsed and replaced with its validated value.
 *
 * Example:
 *   router.get(
 *     "/:id",
 *     validateRequest({ params: idParamSchema, query: listQuerySchema }),
 *     handler
 *   );
 */
export const validateRequest = (schemas: {
  body?: ZodTypeAny;
  query?: ZodTypeAny;
  params?: ZodTypeAny;
}) => {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      if (schemas.params) {
        req.params = schemas.params.parse(req.params);
      }
      if (schemas.query) {
        req.query = schemas.query.parse(req.query);
      }
      if (schemas.body) {
        req.body = schemas.body.parse(req.body);
      }
      next();
    } catch (error) {
      next(error);
    }
  };
};
