declare global {
  namespace Express {
    interface Request {
      userId?: string;
      isDemo?: boolean;
    }
  }
}

export {};
