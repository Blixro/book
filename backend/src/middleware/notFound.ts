import { Request, Response } from "express";
import { NotFoundError } from "../utils/appError";

export const notFoundHandler = (req: Request, _res: Response): void => {
  throw new NotFoundError(`Route ${req.method} ${req.originalUrl} not found`);
};
